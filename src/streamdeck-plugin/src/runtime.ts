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

/** Settings of an action; the SDK requires JSON-compatible objects. */
export type Settings = Record<string, any>;
/** Key or dial action (VisualDeck has no Stream Deck Neo infobar actions). */
export type VsAction<T extends Settings = Settings> = KeyAction<T> | DialAction<T>;

export const log = streamDeck.logger;
export const hub = new VsHub(log);

export async function run(action: VsAction, result: Promise<ExecResult>, label: string): Promise<boolean> {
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
export abstract class StatefulAction<T extends Settings = Settings> extends SingletonAction<T> {
	override readonly manifestId: string;
	private readonly sent = new Map<string, string>();

	constructor(id: string) {
		super();
		this.manifestId = `${PLUGIN_UUID}.${id}`;
		hub.on("state", () => this.renderAll());
	}

	protected abstract render(action: VsAction<T>, s: VsSnapshot, settings?: T): Promise<void>;

	protected renderAll(): void {
		const s = hub.snapshot;
		for (const a of this.actions) if (a.isKey() || a.isDial()) void this.render(a, s);
	}

	protected async setImage(action: VsAction<T>, svg: string): Promise<void> {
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
	}

	override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<T>): Promise<void> {
		this.sent.delete(ev.action.id);
		if (ev.action.isKey() || ev.action.isDial()) await this.render(ev.action, hub.snapshot, ev.payload.settings);
	}
}
