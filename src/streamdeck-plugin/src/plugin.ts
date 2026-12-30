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
	type ActionId,
	buildLabel,
	COLORS,
	DIAL_PRESETS,
	isEnabled,
	KEYS,
	MODE_COLOR,
	modeLabel,
	type KeyDef,
	VISUAL_STUDIO,
	type VsSnapshot,
} from "./catalog.ts";
import { GLYPHS, type IconName, renderIcon, renderKey, svgDataUrl } from "./icons.ts";
import { currentLanguage, detectLanguage, setLanguage } from "./i18n.ts";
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
			enabled: isEnabled(v, s),
			badge: v.badge,
			offline: !s.connected,
			bar: s.connected && s.debug !== "design" ? MODE_COLOR[s.debug] : undefined,
		});
		await this.setImage(action, svg);
	}

	protected override async press(ev: KeyDownEvent): Promise<void> {
		const v = this.def.view(hub.snapshot);
		await run(ev.action, hub.run(v.action, v.focusEditor), v.action);
	}
}

/**
 * Command names differ per IDE: the plain field is for Visual Studio, "<field>.<app>" for the others
 * (e.g. "command.vscode").
 */
const forApp = (settings: Settings, field: string, app = VISUAL_STUDIO): string =>
	String(settings[app === VISUAL_STUDIO ? field : `${field}.${app}`] ?? "").trim();

type CustomSettings = Settings & { label?: string; icon?: IconName; focusEditor?: boolean };

/** A key that runs any command of the active IDE by name. */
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
		const command = forApp(cfg, "command", s.app);
		const label = cfg.label || command.split(".").pop() || "Command";
		await this.setImage(action, renderKey({ icon, label, accent: COLORS.blue, offline: !s.connected, enabled: !!command }));
	}

	protected override async press(ev: KeyDownEvent<CustomSettings>): Promise<void> {
		const cfg = ev.payload.settings;
		const { app } = hub.snapshot;
		const command = forApp(cfg, "command", app);
		if (!command) return void ev.action.showAlert();
		await run(ev.action, hub.exec(command, forApp(cfg, "args", app), !!cfg.focusEditor), command);
	}
}

/** Shows the connected solution and debug state; pressing it brings the IDE to the front, holding it opens the instance overview. */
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

type DialSettings = Settings & { preset?: string; focusEditor?: boolean };
type DialCommand = { action: ActionId } | { command: string } | undefined;

interface ResolvedDial {
	name: string;
	icon: IconName;
	cw: DialCommand;
	ccw: DialCommand;
	push: DialCommand;
	touch: DialCommand;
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
			const own = (field: string): DialCommand => {
				const command = forApp(cfg, field, hub.snapshot.app);
				return command ? { command } : undefined;
			};
			return { name: "Custom", icon: "dial", cw: own("cw"), ccw: own("ccw"), push: own("push"), touch: own("touch"), focusEditor: !!cfg.focusEditor };
		}
		const p = DIAL_PRESETS.find((x) => x.id === cfg.preset) ?? DIAL_PRESETS[0];
		const action = (id?: ActionId): DialCommand => id && { action: id };
		return { name: p.name, icon: p.icon, cw: action(p.cw), ccw: action(p.ccw), push: action(p.push), touch: action(p.touch), focusEditor: !!p.focusEditor };
	}

	protected override async render(action: VsAction<DialSettings>, s: VsSnapshot, settings?: DialSettings) {
		if (settings) this.settings.set(action.id, settings);
		if (!action.isDial()) return;
		const d = this.resolve(this.settings.get(action.id) ?? {});
		let value: string = modeLabel(s.debug);
		if (s.connected && (d.icon === "errors" || s.build === "building" || s.build === "failed")) value = buildLabel(s.build) || value;
		const color = !s.connected ? "#8a8a8a" : s.debug === "design" ? "#ffffff" : MODE_COLOR[s.debug];
		await this.setFeedback(action, { title: d.name, value, icon: svgDataUrl(renderIcon(d.icon, color)) });
	}

	/** Runs dial commands one after another so fast rotations don't overlap. */
	private enqueue(action: DialAction<DialSettings>, command: DialCommand, focusEditor: boolean): Promise<unknown> {
		if (!command) return Promise.resolve();
		const prev = this.queues.get(action.id) ?? Promise.resolve();
		const next = prev.then(() =>
			"action" in command
				? run(action, hub.run(command.action, focusEditor), command.action)
				: run(action, hub.exec(command.command, "", focusEditor), command.command),
		);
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

setLanguage(await detectLanguage(streamDeck.info.application.language));
// The settings pages only know the language of Stream Deck.
streamDeck.ui.onDidAppear(() => void streamDeck.ui.sendToPropertyInspector({ language: currentLanguage() }));

for (const def of KEYS) streamDeck.actions.registerAction(new CatalogKey(def));
streamDeck.actions.registerAction(new CustomCommandKey());
streamDeck.actions.registerAction(new StatusKey());
streamDeck.actions.registerAction(new VsDial());
registerPanelActions();

// Quit together with Stream Deck. The hub's server would otherwise keep the process alive and block the port
// for the next start. The SDK does not report a closed connection, so watch the socket: the connection to
// Stream Deck is the only outgoing one of this process (the IDEs connect to the hub).
subscribe("net.client.socket", (message) => {
	(message as { socket: Socket }).socket.once("close", () => {
		log.info("Connection to Stream Deck closed, exiting");
		process.exit(0);
	});
});

hub.start();
void streamDeck.connect();
