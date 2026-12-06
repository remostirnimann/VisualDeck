import streamDeck, {
	type DialAction,
	type DidReceiveSettingsEvent,
	type KeyAction,
	SingletonAction,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import { PLUGIN_UUID, type VsSnapshot } from "./catalog.ts";
import { svgDataUrl } from "./icons.ts";
import { type ExecResult, VsHub } from "./vs-hub.ts";

export const log = streamDeck.logger;
export const hub = new VsHub(log);

export async function run(action: KeyAction | DialAction, result: Promise<ExecResult>, label: string): Promise<boolean> {
	const r = await result;
	if (!r.ok) {
		log.warn(`${label} failed: ${r.error ?? "unknown error"}`);
		await action.showAlert();
	}
	return r.ok;
}

/**
 * Base class: re-renders all visible instances whenever the VS state changes.
 * Images are only sent to Stream Deck when they actually changed.
 */
export abstract class StatefulAction<T extends Record<string, any> = Record<string, any>> extends SingletonAction<T> {
	override readonly manifestId: string;
	private readonly sent = new Map<string, string>();

	constructor(id: string) {
		super();
		this.manifestId = `${PLUGIN_UUID}.${id}`;
		hub.on("state", () => this.renderAll());
	}

	protected abstract render(action: KeyAction<T> | DialAction<T>, s: VsSnapshot, settings?: T): Promise<void>;

	protected renderAll(): void {
		const s = hub.snapshot;
		for (const a of this.actions) void this.render(a, s);
	}

	protected async setImage(action: KeyAction<T> | DialAction<T>, svg: string): Promise<void> {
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
		await this.render(ev.action, hub.snapshot, ev.payload.settings);
	}

	override onWillDisappear(ev: WillDisappearEvent<T>): void {
		this.sent.delete(ev.action.id);
	}

	override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<T>): Promise<void> {
		this.sent.delete(ev.action.id);
		await this.render(ev.action, hub.snapshot, ev.payload.settings);
	}
}
