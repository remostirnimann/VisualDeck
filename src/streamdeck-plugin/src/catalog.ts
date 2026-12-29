// Single source of truth for all actions: used by the plugin at runtime and by
// scripts/build-assets.ts to generate manifest.json and the static images.
import type { IconName } from "./icons.ts";

export const PLUGIN_UUID = "com.visualdeck.vs";

export type DebugMode = "offline" | "design" | "run" | "break";
export type BuildState = "idle" | "building" | "succeeded" | "failed";

export interface VsSnapshot {
	connected: boolean;
	debug: DebugMode;
	build: BuildState;
	solution?: string;
	configuration?: string;
	startup?: string;
	instances: number;
	/** Process id of the VS instance that receives commands. */
	pid?: number;
	repo?: string;
	branch?: string;
	/** All connected VS instances (stable order). */
	list: InstanceInfo[];
	/** Debug details of the active instance while it is in break mode. */
	debugInfo?: DebugInfo;
}

export interface InstanceInfo {
	pid: number;
	solution?: string;
	repo?: string;
	branch?: string;
	/** Working folder name; includes the parent folder if several instances share the name. */
	folder?: string;
	debug: DebugMode;
	build: BuildState;
	/** This instance receives the commands. */
	active: boolean;
}

export interface DebugVar {
	name: string;
	value: string;
	type?: string;
	/** Appears in the current or previous source line (approximation of the VS "Autos" window). */
	auto: boolean;
}

export interface DebugInfo {
	reason: "breakpoint" | "step" | "exception" | "unhandled" | "pause" | "break";
	function?: string;
	fullFunction?: string;
	file?: string;
	line: number;
	thread?: string;
	process?: string;
	exception?: { type?: string; message?: string };
	vars: DebugVar[];
}

export interface KeyView {
	label: string;
	icon: IconName;
	enabled: boolean;
	command?: string;
	focusEditor?: boolean;
	badge?: string;
}

export interface KeyDef {
	id: string;
	name: string;
	tooltip: string;
	icon: IconName;
	accent: string;
	view(s: VsSnapshot): KeyView;
}

export const COLORS = {
	green: "#4ec26a",
	blue: "#4aa3ff",
	red: "#f0544f",
	orange: "#f5a524",
	purple: "#b180f0",
	grey: "#c8c8c8",
} as const;

export const MODE_COLOR: Record<DebugMode, string> = {
	offline: "#555555",
	design: "#3b3b46",
	run: COLORS.green,
	break: COLORS.orange,
};

export const BUILD_COLOR: Record<BuildState, string | undefined> = {
	idle: undefined,
	building: COLORS.orange,
	succeeded: COLORS.green,
	failed: COLORS.red,
};

const debugging = (s: VsSnapshot) => s.debug === "run" || s.debug === "break";

function simple(
	id: string,
	name: string,
	tooltip: string,
	icon: IconName,
	accent: string,
	command: string,
	opts: { when?: (s: VsSnapshot) => boolean; focusEditor?: boolean; label?: string } = {},
): KeyDef {
	return {
		id,
		name,
		tooltip,
		icon,
		accent,
		view: (s) => ({
			label: opts.label ?? name,
			icon,
			command,
			focusEditor: opts.focusEditor,
			enabled: opts.when ? opts.when(s) : true,
		}),
	};
}

export const KEYS: KeyDef[] = [
	{
		id: "run",
		name: "Run / Continue",
		tooltip: "Startet das Debugging, setzt fort wenn angehalten, pausiert wenn es läuft.",
		icon: "play",
		accent: COLORS.green,
		view: (s) =>
			s.debug === "run"
				? { label: "Pause", icon: "pause", command: "Debug.BreakAll", enabled: true }
				: { label: s.debug === "break" ? "Continue" : "Run", icon: "play", command: "Debug.Start", enabled: true },
	},
	simple("run-nodebug", "Run (no debug)", "Startet ohne Debugger (Ctrl+F5).", "playOutline", COLORS.green, "Debug.StartWithoutDebugging", {
		when: (s) => s.debug === "design",
		label: "No Debug",
	}),
	simple("step-into", "Step Into", "Einzelschritt in die Methode (F11).", "stepInto", COLORS.blue, "Debug.StepInto", {
		when: (s) => s.debug !== "run",
	}),
	simple("step-over", "Step Over", "Prozedurschritt (F10).", "stepOver", COLORS.blue, "Debug.StepOver", {
		when: (s) => s.debug !== "run",
	}),
	simple("step-out", "Step Out", "Rücksprung aus der Methode (Shift+F11).", "stepOut", COLORS.blue, "Debug.StepOut", {
		when: (s) => s.debug === "break",
	}),
	simple("stop", "Stop", "Debugging beenden (Shift+F5).", "stop", COLORS.red, "Debug.StopDebugging", { when: debugging }),
	{
		id: "restart",
		name: "Restart",
		tooltip: "Debugging neu starten (Ctrl+Shift+F5); startet, falls nichts läuft.",
		icon: "restart",
		accent: COLORS.green,
		view: (s) => ({ label: "Restart", icon: "restart", command: debugging(s) ? "Debug.Restart" : "Debug.Start", enabled: true }),
	},
	simple("hot-reload", "Hot Reload", "Codeänderungen übernehmen (Alt+F10).", "restart", COLORS.orange, "Debug.ApplyCodeChanges", {
		when: debugging,
	}),
	simple("breakpoint", "Breakpoint", "Haltepunkt auf der aktuellen Zeile umschalten (F9).", "breakpoint", COLORS.red, "Debug.ToggleBreakpoint", {
		focusEditor: true,
	}),
	{
		id: "build",
		name: "Build",
		tooltip: "Projektmappe erstellen; bricht ab, solange ein Build läuft.",
		icon: "build",
		accent: COLORS.purple,
		view: (s) =>
			s.build === "building"
				? { label: "Cancel", icon: "cancel", command: "Build.Cancel", enabled: true, badge: BUILD_COLOR.building }
				: { label: "Build", icon: "build", command: "Build.BuildSolution", enabled: s.debug === "design", badge: BUILD_COLOR[s.build] },
	},
	simple("rebuild", "Rebuild", "Projektmappe neu erstellen.", "rebuild", COLORS.purple, "Build.RebuildSolution", {
		when: (s) => s.debug === "design" && s.build !== "building",
	}),
	simple("format", "Format", "Dokument formatieren (Ctrl+K, Ctrl+D).", "format", COLORS.grey, "Edit.FormatDocument", { focusEditor: true }),
	simple("toggle-comment", "Comment", "Zeilenkommentar umschalten (Ctrl+K, Ctrl+/).", "comment", COLORS.grey, "Edit.ToggleLineComment", {
		focusEditor: true,
	}),
	simple("comment", "Comment Out", "Auswahl auskommentieren (Ctrl+K, Ctrl+C).", "commentAdd", COLORS.grey, "Edit.CommentSelection", {
		focusEditor: true,
		label: "Comment +",
	}),
	simple("uncomment", "Uncomment", "Kommentar entfernen (Ctrl+K, Ctrl+U).", "commentRemove", COLORS.grey, "Edit.UncommentSelection", {
		focusEditor: true,
	}),
	simple("save-all", "Save All", "Alle Dateien speichern (Ctrl+Shift+S).", "save", COLORS.grey, "File.SaveAll"),
];

export interface DialPreset {
	id: string;
	name: string;
	icon: IconName;
	cw: string;
	ccw: string;
	push: string;
	touch?: string;
	focusEditor?: boolean;
	/** Short trigger descriptions shown by Stream Deck. */
	describe: { rotate: string; push: string; touch?: string };
}

export const DIAL_PRESETS: DialPreset[] = [
	{
		id: "debug",
		name: "Debug",
		icon: "stepOver",
		cw: "Debug.StepOver",
		ccw: "Debug.StepOut",
		push: "Debug.StepInto",
		touch: "Debug.Start",
		describe: { rotate: "Step Over / Step Out", push: "Step Into", touch: "Continue" },
	},
	{
		id: "navigate",
		name: "Navigate",
		icon: "navigate",
		cw: "View.NavigateForward",
		ccw: "View.NavigateBackward",
		push: "Edit.GoToDefinition",
		focusEditor: true,
		describe: { rotate: "Vorwärts / Zurück", push: "Go To Definition" },
	},
	{
		id: "errors",
		name: "Errors",
		icon: "errors",
		cw: "View.NextError",
		ccw: "View.PreviousError",
		push: "Build.BuildSolution",
		describe: { rotate: "Nächster / vorheriger Fehler", push: "Build" },
	},
	{
		id: "tabs",
		name: "Tabs",
		icon: "tabs",
		cw: "Window.NextDocumentWindow",
		ccw: "Window.PreviousDocumentWindow",
		push: "File.SaveAll",
		describe: { rotate: "Nächster / vorheriger Tab", push: "Save All" },
	},
	{
		id: "zoom",
		name: "Zoom",
		icon: "zoom",
		cw: "View.ZoomIn",
		ccw: "View.ZoomOut",
		push: "View.ZoomReset",
		focusEditor: true,
		describe: { rotate: "Zoom + / −", push: "Zoom zurücksetzen" },
	},
];

export const MODE_LABEL: Record<DebugMode, string> = {
	offline: "VS offline",
	design: "Bereit",
	run: "Läuft",
	break: "Angehalten",
};

export const BUILD_LABEL: Record<BuildState, string> = {
	idle: "",
	building: "Build läuft",
	succeeded: "Build OK",
	failed: "Build Fehler",
};
