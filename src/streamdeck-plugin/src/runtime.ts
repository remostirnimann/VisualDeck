import streamDeck, {
	type DialAction,
	type DialDownEvent,
	type DialUpEvent,
	type DidReceiveSettingsEvent,
	type KeyAction,
	type KeyDownEvent,
	type KeyUpEvent,
	SingletonAction,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import { PLUGIN_UUID, type VsSnapshot } from "./catalog.ts";
import { ChangeTracker } from "./change-tracker.ts";
import { svgDataUrl } from "./icons.ts";
import { LONG_PRESS_MS, Overview, type OverviewKind } from "./overview.ts";
import { type ExecResult, VsHub } from "./vs-hub.ts";

/** Settings of an action; the SDK requires JSON-compatible objects. */
export type Settings = Record<string, any>;
/** Key or dial action (VisualDeck has no Stream Deck Neo infobar actions). */
export type VsAction<T extends Settings = Settings> = KeyAction<T> | DialAction<T>;

export const log = streamDeck.logger;
export const hub = new VsHub(log);
export const changes = new ChangeTracker();
hub.on("state", (s) => changes.update(s.debugInfo));
export const overview = new Overview(hub, changes);

export async function run(action: VsAction, result: Promise<ExecResult>, label: string): Promise<boolean> {
	const r = await result;
	if (!r.ok) {
		log.warn(`${label} failed: ${r.error ?? "unknown error"}`);
		await action.showAlert();
	}
	return r.ok;
}

/** Brings VS to the front and shows the current statement. */
export async function showLocation(action: VsAction): Promise<void> {
	await run(action, hub.activate(), "activate");
	if (hub.snapshot.debug === "break") await run(action, hub.exec("Debug.ShowNextStatement"), "Debug.ShowNextStatement");
}

/**
 * Base class: re-renders all visible instances whenever the VS state changes.
 * Images are only sent to Stream Deck when they actually changed.
 *
 * Subclasses implement press(). Those that also implement longPress() get press() on release instead of
 * immediately, because only then it is known to be a short one.
 */
export abstract class StatefulAction<T extends Settings = Settings> extends SingletonAction<T> {
	override readonly manifestId: string;
	private readonly sent = new Map<string, string>();
	private readonly holding = new Map<string, NodeJS.Timeout>();

	constructor(id: string) {
		super();
		this.manifestId = `${PLUGIN_UUID}.${id}`;
		hub.on("state", () => this.renderAll());
		overview.on("change", () => this.renderAll());
	}

	protected abstract render(action: VsAction<T>, s: VsSnapshot, settings?: T): Promise<void>;

	protected press?(ev: KeyDownEvent<T> | KeyUpEvent<T> | DialDownEvent<T> | DialUpEvent<T>): Promise<void>;
	protected longPress?(action: VsAction<T>): Promise<void>;

	override async onKeyDown(ev: KeyDownEvent<T>): Promise<void> {
		if (overview.isOpen(ev.action.device.id) && ev.action.coordinates) return this.pressOverview(ev.action);
		// Multi actions run without anyone holding a key.
		await this.down(ev, !ev.payload.isInMultiAction);
	}

	override async onKeyUp(ev: KeyUpEvent<T>): Promise<void> {
		await this.up(ev);
	}

	override async onDialDown(ev: DialDownEvent<T>): Promise<void> {
		await this.down(ev, true);
	}

	override async onDialUp(ev: DialUpEvent<T>): Promise<void> {
		await this.up(ev);
	}

	private async pressOverview(action: KeyAction<T>): Promise<void> {
		const cell = overview.cell(action);
		if (cell.type === "blank") return;
		if (cell.type === "var") {
			// Stays open, so that several values can be looked at or copied.
			const v = hub.snapshot.debugInfo?.vars[cell.slot];
			if (v && (await run(action, hub.copy(v.value), "copy"))) await action.showOk();
			return;
		}
		overview.close(action.device.id);
		if (cell.type === "instance") await run(action, hub.activate(cell.pid), `activate pid ${cell.pid}`);
		if (cell.type === "location") await showLocation(action);
	}

	private async down(ev: KeyDownEvent<T> | DialDownEvent<T>, canHold: boolean): Promise<void> {
		if (!this.longPress || !canHold) return void (await this.press?.(ev));
		const { action } = ev;
		this.release(action.id);
		this.holding.set(
			action.id,
			setTimeout(() => {
				this.holding.delete(action.id);
				void this.longPress?.(action);
			}, LONG_PRESS_MS),
		);
	}

	private async up(ev: KeyUpEvent<T> | DialUpEvent<T>): Promise<void> {
		if (this.release(ev.action.id)) await this.press?.(ev);
	}

	/** Ends a pending press; false if there is none (left, or already handled as a long press). */
	private release(id: string): boolean {
		clearTimeout(this.holding.get(id));
		return this.holding.delete(id);
	}

	protected async toggleOverview(action: VsAction<T>, kind: OverviewKind): Promise<void> {
		if (!overview.toggle(action.device.id, kind)) await action.showAlert();
	}

	protected renderAll(): void {
		const s = hub.snapshot;
		for (const a of this.actions) if (a.isKey() || a.isDial()) void this.render(a, s);
	}

	protected async setImage(action: VsAction<T>, svg: string): Promise<void> {
		if (action.isKey() && action.coordinates && overview.isOpen(action.device.id)) svg = overview.render(action);
		if (this.sent.get(action.id) === svg) return;
		this.sent.set(action.id, svg);
		await action.setImage(svgDataUrl(svg));
	}

	protected async setFeedback(action: DialAction<T>, payload: Record<string, string>): Promise<void> {
		const key = JSON.stringify(payload);
		if (this.sent.get(action.id) === key) return;
		this.sent.set(action.id, key);
		await action.setFeedback(payload);
	}

	override async onWillAppear(ev: WillAppearEvent<T>): Promise<void> {
		this.sent.delete(ev.action.id);
		if (ev.action.isKey() || ev.action.isDial()) await this.render(ev.action, hub.snapshot, ev.payload.settings);
	}

	override onWillDisappear(ev: WillDisappearEvent<T>): void {
		this.sent.delete(ev.action.id);
		this.release(ev.action.id);
		// Another page or folder: show its own keys.
		overview.close(ev.action.device.id);
	}

	override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<T>): Promise<void> {
		this.sent.delete(ev.action.id);
		if (ev.action.isKey() || ev.action.isDial()) await this.render(ev.action, hub.snapshot, ev.payload.settings);
	}
}
