// Instance switcher and debug overview actions.
import streamDeck, {
	type DialAction,
	type DialDownEvent,
	type DialRotateEvent,
	type KeyAction,
	type KeyDownEvent,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import type { DebugInfo, VsSnapshot } from "./catalog.ts";
import { renderDebugCanvas, renderInstanceCanvas, renderInstanceKey, renderLocationKey, renderVarKey } from "./panels.ts";
import { hub, run, StatefulAction } from "./runtime.ts";
import { svgDataUrl } from "./icons.ts";

/**
 * Keys that fill themselves in order: the n-th visible key of this action on a device
 * (sorted by row, then column) shows the n-th item. Put several of them into a folder.
 */
abstract class SlotKey extends StatefulAction {
	protected slotOf(action: KeyAction | DialAction): number {
		const same = [...this.actions].filter((a): a is KeyAction => a.isKey() && a.device.id === action.device.id);
		same.sort(
			(a, b) => (a.coordinates?.row ?? 0) - (b.coordinates?.row ?? 0) || (a.coordinates?.column ?? 0) - (b.coordinates?.column ?? 0),
		);
		return Math.max(0, same.findIndex((a) => a.id === action.id));
	}

	// Adding or removing a slot shifts the numbering of the others.
	override async onWillAppear(ev: WillAppearEvent): Promise<void> {
		await super.onWillAppear(ev);
		setTimeout(() => this.renderAll(), 50);
	}

	override onWillDisappear(ev: WillDisappearEvent): void {
		super.onWillDisappear(ev);
		setTimeout(() => this.renderAll(), 50);
	}
}

// ---------------------------------------------------------------- instances

class InstanceKey extends SlotKey {
	constructor() {
		super("instance");
	}

	protected override async render(action: KeyAction | DialAction, s: VsSnapshot): Promise<void> {
		if (!action.isKey()) return;
		const slot = this.slotOf(action);
		await this.setImage(action, renderInstanceKey(s.list[slot], slot));
	}

	override async onKeyDown(ev: KeyDownEvent): Promise<void> {
		const inst = hub.snapshot.list[this.slotOf(ev.action)];
		if (!inst) return void ev.action.showAlert();
		if (await run(ev.action, hub.activate(inst.pid), `activate pid ${inst.pid}`)) await ev.action.showOk();
	}
}

/** Stream Deck+ dial: rotate through instances, press or tap to bring the selected one to the front. */
class InstancesDial extends StatefulAction {
	private readonly selected = new Map<string, number>();
	private readonly idleTimers = new Map<string, NodeJS.Timeout>();

	constructor() {
		super("instances-dial");
	}

	private indexFor(action: DialAction, s: VsSnapshot): number {
		const sel = this.selected.get(action.id);
		if (sel !== undefined && sel < s.list.length) return sel;
		return Math.max(0, s.list.findIndex((i) => i.active));
	}

	protected override async render(action: KeyAction | DialAction, s: VsSnapshot): Promise<void> {
		if (!action.isDial()) return;
		await this.setFeedback(action, { canvas: svgDataUrl(renderInstanceCanvas(s.list, this.indexFor(action, s))) });
	}

	override async onDialRotate(ev: DialRotateEvent): Promise<void> {
		const s = hub.snapshot;
		if (s.list.length === 0) return;
		const n = s.list.length;
		this.selected.set(ev.action.id, (((this.indexFor(ev.action, s) + ev.payload.ticks) % n) + n) % n);
		// Snap back to the current target after a few seconds without rotation.
		clearTimeout(this.idleTimers.get(ev.action.id));
		this.idleTimers.set(
			ev.action.id,
			setTimeout(() => {
				this.selected.delete(ev.action.id);
				void this.render(ev.action, hub.snapshot);
			}, 8000),
		);
		await this.render(ev.action, s);
	}

	private async activateSelected(action: DialAction): Promise<void> {
		const s = hub.snapshot;
		const inst = s.list[this.indexFor(action, s)];
		if (!inst) return void action.showAlert();
		this.selected.delete(action.id);
		await run(action, hub.activate(inst.pid), `activate pid ${inst.pid}`);
	}

	override async onDialDown(ev: DialDownEvent): Promise<void> {
		await this.activateSelected(ev.action);
	}

	override async onTouchTap(ev: TouchTapEvent): Promise<void> {
		await this.activateSelected(ev.action);
	}
}

// ---------------------------------------------------------------- debug

/** Remembers values from the previous break in the same method, to highlight changes (like VS does). */
class ChangeTracker {
	private lastKey = "";
	private lastFunction?: string;
	private previous = new Map<string, string>();
	changed = new Set<string>();

	update(info: DebugInfo | undefined): void {
		if (!info) return;
		const key = JSON.stringify(info);
		if (key === this.lastKey) return;
		this.lastKey = key;
		const sameMethod = info.fullFunction === this.lastFunction;
		this.changed = new Set(sameMethod ? info.vars.filter((v) => this.previous.has(v.name) && this.previous.get(v.name) !== v.value).map((v) => v.name) : []);
		this.previous = new Map(info.vars.map((v) => [v.name, v.value]));
		this.lastFunction = info.fullFunction;
	}
}

const changes = new ChangeTracker();
hub.on("state", (s) => changes.update(s.debugInfo));

class DebugLocationKey extends StatefulAction {
	constructor() {
		super("debug-location");
	}

	protected override async render(action: KeyAction | DialAction, s: VsSnapshot): Promise<void> {
		if (!action.isKey()) return;
		await this.setImage(action, renderLocationKey(s));
	}

	/** Brings VS to the front and shows the current statement. */
	override async onKeyDown(ev: KeyDownEvent): Promise<void> {
		await run(ev.action, hub.activate(), "activate");
		if (hub.snapshot.debug === "break") await run(ev.action, hub.exec("Debug.ShowNextStatement"), "Debug.ShowNextStatement");
	}
}

class DebugVarKey extends SlotKey {
	constructor() {
		super("debug-var");
	}

	protected override async render(action: KeyAction | DialAction, s: VsSnapshot): Promise<void> {
		if (!action.isKey()) return;
		const slot = this.slotOf(action);
		const debugging = s.connected && s.debug !== "design";
		const v = debugging ? s.debugInfo?.vars[slot] : undefined;
		await this.setImage(action, renderVarKey(v, slot, !!v && changes.changed.has(v.name), s.debug === "run"));
	}

	/** Copies the value to the clipboard. */
	override async onKeyDown(ev: KeyDownEvent): Promise<void> {
		const v = hub.snapshot.debugInfo?.vars[this.slotOf(ev.action)];
		if (!v) return void ev.action.showAlert();
		if (await run(ev.action, hub.copy(v.value), "copy")) await ev.action.showOk();
	}
}

/** Stream Deck+ dial: location first, then rotate through the variables; press copies the value. */
class DebugDial extends StatefulAction {
	private readonly index = new Map<string, number>();
	private lastFunction?: string;

	constructor() {
		super("debug-dial");
	}

	private indexFor(action: DialAction, s: VsSnapshot): number {
		const max = s.debugInfo?.vars.length ?? 0;
		return Math.min(this.index.get(action.id) ?? 0, max);
	}

	protected override async render(action: KeyAction | DialAction, s: VsSnapshot): Promise<void> {
		if (!action.isDial()) return;
		// Back to the overview when the debugger stops in a different method.
		if (s.debugInfo?.fullFunction !== this.lastFunction) {
			this.lastFunction = s.debugInfo?.fullFunction;
			this.index.clear();
		}
		await this.setFeedback(action, { canvas: svgDataUrl(renderDebugCanvas(s, this.indexFor(action, s), changes.changed)) });
	}

	override async onDialRotate(ev: DialRotateEvent): Promise<void> {
		const s = hub.snapshot;
		const max = s.debugInfo?.vars.length ?? 0;
		this.index.set(ev.action.id, Math.max(0, Math.min(max, this.indexFor(ev.action, s) + ev.payload.ticks)));
		await this.render(ev.action, s);
	}

	override async onDialDown(ev: DialDownEvent): Promise<void> {
		const s = hub.snapshot;
		const i = this.indexFor(ev.action, s);
		if (i === 0) {
			await run(ev.action, hub.activate(), "activate");
			if (s.debug === "break") await run(ev.action, hub.exec("Debug.ShowNextStatement"), "Debug.ShowNextStatement");
			return;
		}
		const v = s.debugInfo?.vars[i - 1];
		if (v) await run(ev.action, hub.copy(v.value), "copy");
	}

	override async onTouchTap(ev: TouchTapEvent): Promise<void> {
		this.index.set(ev.action.id, 0);
		await this.render(ev.action, hub.snapshot);
	}
}

export function registerPanelActions(): void {
	streamDeck.actions.registerAction(new InstanceKey());
	streamDeck.actions.registerAction(new InstancesDial());
	streamDeck.actions.registerAction(new DebugLocationKey());
	streamDeck.actions.registerAction(new DebugVarKey());
	streamDeck.actions.registerAction(new DebugDial());
}
