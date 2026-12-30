// Single source of truth for all actions: used by the plugin at runtime and by
// scripts/build-assets.ts to generate manifest.json and the static images.
import { t, type TextId } from "./i18n.ts";
import type { IconName } from "./icons.ts";

export const PLUGIN_UUID = "com.visualdeck.vs";

/** Client id of the Visual Studio extension. It does not send one, so this is also the default. */
export const VISUAL_STUDIO = "visualstudio";

/**
 * Neutral actions and the Visual Studio commands behind them. Other IDE extensions receive the neutral name
 * and map it themselves (see docs/protocol.md); Visual Studio is addressed with its own command names.
 */
export const VS_COMMANDS = {
	start: "Debug.Start",
	continue: "Debug.Start",
	pause: "Debug.BreakAll",
	"start-without-debugging": "Debug.StartWithoutDebugging",
	"step-into": "Debug.StepInto",
	"step-over": "Debug.StepOver",
	"step-out": "Debug.StepOut",
	stop: "Debug.StopDebugging",
	restart: "Debug.Restart",
	"hot-reload": "Debug.ApplyCodeChanges",
	"toggle-breakpoint": "Debug.ToggleBreakpoint",
	"show-location": "Debug.ShowNextStatement",
	build: "Build.BuildSolution",
	rebuild: "Build.RebuildSolution",
	"cancel-build": "Build.Cancel",
	format: "Edit.FormatDocument",
	"toggle-comment": "Edit.ToggleLineComment",
	comment: "Edit.CommentSelection",
	uncomment: "Edit.UncommentSelection",
	"save-all": "File.SaveAll",
	"navigate-forward": "View.NavigateForward",
	"navigate-back": "View.NavigateBackward",
	"go-to-definition": "Edit.GoToDefinition",
	"next-error": "View.NextError",
	"previous-error": "View.PreviousError",
	"next-tab": "Window.NextDocumentWindow",
	"previous-tab": "Window.PreviousDocumentWindow",
	"zoom-in": "View.ZoomIn",
	"zoom-out": "View.ZoomOut",
	"zoom-reset": "View.ZoomReset",
} as const;

export type ActionId = keyof typeof VS_COMMANDS;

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
	/** Instance that receives commands. */
	id?: string;
	/** Its IDE, e.g. "visualstudio" or "vscode". */
	app?: string;
	/** Actions the IDE can run right now; undefined if it does not report them (Visual Studio). */
	actions?: string[];
	repo?: string;
	branch?: string;
	/** All connected instances (stable order). */
	list: InstanceInfo[];
	/** Debug details of the active instance while it is in break mode. */
	debugInfo?: DebugInfo;
}

export interface InstanceInfo {
	id: string;
	app: string;
	/** Display name of the IDE. */
	appName: string;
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
	action: ActionId;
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

/** Whether a key can be used: the IDE knows best, otherwise the rule of the key applies. */
export const isEnabled = (v: KeyView, s: VsSnapshot): boolean => (s.connected && s.actions ? s.actions.includes(v.action) : v.enabled);

const debugging = (s: VsSnapshot) => s.debug === "run" || s.debug === "break";

function simple(
	id: string,
	name: string,
	tooltip: string,
	icon: IconName,
	accent: string,
	action: ActionId,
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
			action,
			focusEditor: opts.focusEditor,
			enabled: opts.when ? opts.when(s) : true,
		}),
	};
}

export const KEYS: KeyDef[] = [
	{
		id: "run",
		name: "Run / Continue",
		tooltip: "Starts debugging, continues when stopped, pauses while running.",
		icon: "play",
		accent: COLORS.green,
		view: (s) =>
			s.debug === "run"
				? { label: "Pause", icon: "pause", action: "pause", enabled: true }
				: s.debug === "break"
					? { label: "Continue", icon: "play", action: "continue", enabled: true }
					: { label: "Run", icon: "play", action: "start", enabled: true },
	},
	simple("run-nodebug", "Run (no debug)", "Starts without the debugger (Ctrl+F5).", "playOutline", COLORS.green, "start-without-debugging", {
		when: (s) => s.debug === "design",
		label: "No Debug",
	}),
	simple("step-into", "Step Into", "Steps into the method (F11).", "stepInto", COLORS.blue, "step-into", {
		when: (s) => s.debug !== "run",
	}),
	simple("step-over", "Step Over", "Steps over the statement (F10).", "stepOver", COLORS.blue, "step-over", {
		when: (s) => s.debug !== "run",
	}),
	simple("step-out", "Step Out", "Steps out of the method (Shift+F11).", "stepOut", COLORS.blue, "step-out", {
		when: (s) => s.debug === "break",
	}),
	simple("stop", "Stop", "Stops debugging (Shift+F5).", "stop", COLORS.red, "stop", { when: debugging }),
	{
		id: "restart",
		name: "Restart",
		tooltip: "Restarts debugging (Ctrl+Shift+F5), or starts it if nothing is running.",
		icon: "restart",
		accent: COLORS.green,
		view: (s) => ({ label: "Restart", icon: "restart", action: debugging(s) ? "restart" : "start", enabled: true }),
	},
	simple("hot-reload", "Hot Reload", "Applies code changes (Alt+F10).", "restart", COLORS.orange, "hot-reload", {
		when: debugging,
	}),
	simple("breakpoint", "Breakpoint", "Toggles a breakpoint on the current line (F9).", "breakpoint", COLORS.red, "toggle-breakpoint", {
		focusEditor: true,
	}),
	{
		id: "build",
		name: "Build",
		tooltip: "Builds the solution; cancels while a build is running.",
		icon: "build",
		accent: COLORS.purple,
		view: (s) =>
			s.build === "building"
				? { label: "Cancel", icon: "cancel", action: "cancel-build", enabled: true, badge: BUILD_COLOR.building }
				: { label: "Build", icon: "build", action: "build", enabled: s.debug === "design", badge: BUILD_COLOR[s.build] },
	},
	simple("rebuild", "Rebuild", "Rebuilds the solution.", "rebuild", COLORS.purple, "rebuild", {
		when: (s) => s.debug === "design" && s.build !== "building",
	}),
	simple("format", "Format", "Formats the document (Ctrl+K, Ctrl+D).", "format", COLORS.grey, "format", { focusEditor: true }),
	simple("toggle-comment", "Comment", "Toggles the line comment (Ctrl+K, Ctrl+/).", "comment", COLORS.grey, "toggle-comment", {
		focusEditor: true,
	}),
	simple("comment", "Comment Out", "Comments out the selection (Ctrl+K, Ctrl+C).", "commentAdd", COLORS.grey, "comment", {
		focusEditor: true,
		label: "Comment +",
	}),
	simple("uncomment", "Uncomment", "Uncomments the selection (Ctrl+K, Ctrl+U).", "commentRemove", COLORS.grey, "uncomment", {
		focusEditor: true,
	}),
	simple("save-all", "Save All", "Saves all files (Ctrl+Shift+S).", "save", COLORS.grey, "save-all"),
];

export interface DialPreset {
	id: string;
	name: string;
	icon: IconName;
	cw: ActionId;
	ccw: ActionId;
	push: ActionId;
	touch?: ActionId;
	focusEditor?: boolean;
	/** Short trigger descriptions shown by Stream Deck. */
	describe: { rotate: string; push: string; touch?: string };
}

export const DIAL_PRESETS: DialPreset[] = [
	{
		id: "debug",
		name: "Debug",
		icon: "stepOver",
		cw: "step-over",
		ccw: "step-out",
		push: "step-into",
		touch: "continue",
		describe: { rotate: "Step Over / Step Out", push: "Step Into", touch: "Continue" },
	},
	{
		id: "navigate",
		name: "Navigate",
		icon: "navigate",
		cw: "navigate-forward",
		ccw: "navigate-back",
		push: "go-to-definition",
		focusEditor: true,
		describe: { rotate: "Forward / Back", push: "Go To Definition" },
	},
	{
		id: "errors",
		name: "Errors",
		icon: "errors",
		cw: "next-error",
		ccw: "previous-error",
		push: "build",
		describe: { rotate: "Next / previous error", push: "Build" },
	},
	{
		id: "tabs",
		name: "Tabs",
		icon: "tabs",
		cw: "next-tab",
		ccw: "previous-tab",
		push: "save-all",
		describe: { rotate: "Next / previous tab", push: "Save All" },
	},
	{
		id: "zoom",
		name: "Zoom",
		icon: "zoom",
		cw: "zoom-in",
		ccw: "zoom-out",
		push: "zoom-reset",
		focusEditor: true,
		describe: { rotate: "Zoom + / −", push: "Reset zoom" },
	},
];

const MODE_TEXT: Record<DebugMode, TextId> = { offline: "offline", design: "ready", run: "running", break: "stopped" };
export const modeLabel = (mode: DebugMode): string => t(MODE_TEXT[mode]);

const BUILD_TEXT: Record<BuildState, TextId | undefined> = { idle: undefined, building: "building", succeeded: "buildOk", failed: "buildFailed" };
export const buildLabel = (state: BuildState): string => {
	const id = BUILD_TEXT[state];
	return id ? t(id) : "";
};
