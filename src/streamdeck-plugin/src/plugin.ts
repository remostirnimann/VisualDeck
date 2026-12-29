import { subscribe } from "node:diagnostics_channel";
import type { Socket } from "node:net";
import streamDeck, {
	type DialAction,
	type DialDownEvent,
	type DialRotateEvent,
	type KeyDownEvent,
	type KeyUpEvent,
	type TouchTapEvent,
} from "@elgato/streamdeck";
import {
	BUILD_LABEL,
	COLORS,
	DIAL_PRESETS,
	KEYS,
	MODE_COLOR,
	MODE_LABEL,
	type KeyDef,
	type VsSnapshot,
} from "./catalog.ts";
import { GLYPHS, type IconName, renderIcon, renderKey, svgDataUrl } from "./icons.ts";
import { hub, log, run, type Settings, StatefulAction, type VsAction } from "./runtime.ts";
import { registerPanelActions } from "./panel-actions.ts";
import { renderStatusKey } from "./panels.ts";

/** Predefined keys from the catalog (Run, Step Over, Format, …). */
class CatalogKey extends StatefulAction {
	constructor(private readonly def: KeyDef) {
		super(def.id);
	}

	protected override async render(action: VsAction, s: VsSnapshot): Promise<void> {
		if (!action.isKey()) return;
		const v = this.def.view(s);
		const svg = renderKey({
			icon: v.icon,
			label: v.label,
			accent: this.def.accent,
			enabled: v.enabled,
			badge: v.badge,
			offline: !s.connected,
			bar: s.connected && s.debug !== "design" ? MODE_COLOR[s.debug] : undefined,
		});
		await this.setImage(action, svg);
	}

	protected override async press(ev: KeyDownEvent): Promise<void> {
		const v = this.def.view(hub.snapshot);
		if (!v.command) return;
		await run(ev.action, hub.exec(v.command, "", v.focusEditor), v.command);
	}
}

type CustomSettings = { command?: string; args?: string; label?: string; icon?: IconName; focusEditor?: boolean };

/** A key that runs any Visual Studio command by name. */
class CustomCommandKey extends StatefulAction<CustomSettings> {
	private readonly settings = new Map<string, CustomSettings>();

	constructor() {
		super("command");
	}

	protected override async render(action: VsAction<CustomSettings>, s: VsSnapshot, settings?: CustomSettings) {
		if (!action.isKey()) return;
		if (settings) this.settings.set(action.id, settings);
		const cfg = this.settings.get(action.id) ?? {};
		const icon = cfg.icon && cfg.icon in GLYPHS ? cfg.icon : "terminal";
		const label = cfg.label || cfg.command?.split(".").pop() || "Command";
		await this.setImage(action, renderKey({ icon, label, accent: COLORS.blue, offline: !s.connected, enabled: !!cfg.command }));
	}

	protected override async press(ev: KeyDownEvent<CustomSettings>): Promise<void> {
		const { command, args, focusEditor } = ev.payload.settings;
		if (!command) return void ev.action.showAlert();
		await run(ev.action, hub.exec(command.trim(), args ?? "", !!focusEditor), command);
	}
}

/** Shows the connected solution and debug state; pressing it brings VS to the front, holding it opens the instance overview. */
class StatusKey extends StatefulAction {
	constructor() {
		super("status");
	}

	protected override async render(action: VsAction, s: VsSnapshot): Promise<void> {
		if (!action.isKey()) return;
		const svg = renderStatusKey(s);
		await this.setImage(action, svg);
	}

	protected override async press(ev: KeyDownEvent | KeyUpEvent): Promise<void> {
		await run(ev.action, hub.activate(), "activate");
	}

	protected override async longPress(action: VsAction): Promise<void> {
		await this.toggleOverview(action, "instances");
	}
}

type DialSettings = { preset?: string; cw?: string; ccw?: string; push?: string; touch?: string; focusEditor?: boolean };

interface ResolvedDial {
	name: string;
	icon: IconName;
	cw?: string;
	ccw?: string;
	push?: string;
	touch?: string;
	focusEditor: boolean;
}

/** Encoder action for the Stream Deck+ dials with presets (Debug, Navigate, Errors, Tabs, Zoom, Custom). */
class VsDial extends StatefulAction<DialSettings> {
	private readonly settings = new Map<string, DialSettings>();
	private readonly queues = new Map<string, Promise<unknown>>();

	constructor() {
		super("dial");
	}

	private resolve(cfg: DialSettings): ResolvedDial {
		if (cfg.preset === "custom") {
			return { name: "Custom", icon: "dial", cw: cfg.cw, ccw: cfg.ccw, push: cfg.push, touch: cfg.touch, focusEditor: !!cfg.focusEditor };
		}
		const p = DIAL_PRESETS.find((x) => x.id === cfg.preset) ?? DIAL_PRESETS[0];
		return { ...p, focusEditor: !!p.focusEditor };
	}

	protected override async render(action: VsAction<DialSettings>, s: VsSnapshot, settings?: DialSettings) {
		if (settings) this.settings.set(action.id, settings);
		if (!action.isDial()) return;
		const d = this.resolve(this.settings.get(action.id) ?? {});
		let value: string = MODE_LABEL[s.debug];
		if (s.connected && (d.icon === "errors" || s.build === "building" || s.build === "failed")) value = BUILD_LABEL[s.build] || value;
		const color = !s.connected ? "#8a8a8a" : s.debug === "design" ? "#ffffff" : MODE_COLOR[s.debug];
		await this.setFeedback(action, { title: d.name, value, icon: svgDataUrl(renderIcon(d.icon, color)) });
	}

	/** Runs dial commands one after another so fast rotations don't overlap. */
	private enqueue(action: DialAction<DialSettings>, command: string | undefined, focusEditor: boolean): Promise<unknown> {
		if (!command) return Promise.resolve();
		const prev = this.queues.get(action.id) ?? Promise.resolve();
		const next = prev.then(() => run(action, hub.exec(command, "", focusEditor), command));
		this.queues.set(action.id, next.catch(() => undefined));
		return next;
	}

	override async onDialRotate(ev: DialRotateEvent<DialSettings>): Promise<void> {
		const d = this.resolve(ev.payload.settings);
		const cmd = ev.payload.ticks > 0 ? d.cw : d.ccw;
		const n = Math.min(Math.abs(ev.payload.ticks), 5);
		for (let i = 0; i < n; i++) void this.enqueue(ev.action, cmd, d.focusEditor);
	}

	protected override async press(ev: DialDownEvent<DialSettings>): Promise<void> {
		const d = this.resolve(ev.payload.settings);
		await this.enqueue(ev.action, d.push, d.focusEditor);
	}

	override async onTouchTap(ev: TouchTapEvent<DialSettings>): Promise<void> {
		const d = this.resolve(ev.payload.settings);
		await this.enqueue(ev.action, d.touch ?? d.push, d.focusEditor);
	}
}

for (const def of KEYS) streamDeck.actions.registerAction(new CatalogKey(def));
streamDeck.actions.registerAction(new CustomCommandKey());
streamDeck.actions.registerAction(new StatusKey());
streamDeck.actions.registerAction(new VsDial());
registerPanelActions();

// Quit together with Stream Deck. The hub's server would otherwise keep the process alive and block the port
// for the next start. The SDK does not report a closed connection, so watch the socket: the connection to
// Stream Deck is the only outgoing one of this process (Visual Studio connects to the hub).
subscribe("net.client.socket", (message) => {
	(message as { socket: Socket }).socket.once("close", () => {
		log.info("Connection to Stream Deck closed, exiting");
		process.exit(0);
	});
});

hub.start();
void streamDeck.connect();
