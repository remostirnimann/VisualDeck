// Neutral VisualDeck actions and the VS Code commands behind them.
import * as vscode from "vscode";
import type { BuildState } from "./build-tracker.ts";
import type { DebugMode } from "./debug-tracker.ts";

interface Context {
	debug: DebugMode;
	build: BuildState;
	editor: boolean;
	folder: boolean;
}

interface Action {
	command: string;
	when?: (c: Context) => boolean;
}

const debugging = (c: Context) => c.debug !== "design";
const stopped = (c: Context) => c.debug === "break";
const editor = (c: Context) => c.editor;

export const ACTIONS: Record<string, Action> = {
	start: { command: "workbench.action.debug.start", when: (c) => !debugging(c) },
	continue: { command: "workbench.action.debug.continue", when: stopped },
	pause: { command: "workbench.action.debug.pause", when: (c) => c.debug === "run" },
	"start-without-debugging": { command: "workbench.action.debug.run", when: (c) => !debugging(c) },
	"step-into": { command: "workbench.action.debug.stepInto", when: stopped },
	"step-over": { command: "workbench.action.debug.stepOver", when: stopped },
	"step-out": { command: "workbench.action.debug.stepOut", when: stopped },
	stop: { command: "workbench.action.debug.stop", when: debugging },
	restart: { command: "workbench.action.debug.restart", when: debugging },
	"toggle-breakpoint": { command: "editor.debug.action.toggleBreakpoint", when: editor },
	build: { command: "workbench.action.tasks.build", when: (c) => c.folder && c.build !== "building" },
	format: { command: "editor.action.formatDocument", when: editor },
	"toggle-comment": { command: "editor.action.commentLine", when: editor },
	comment: { command: "editor.action.addCommentLine", when: editor },
	uncomment: { command: "editor.action.removeCommentLine", when: editor },
	"save-all": { command: "workbench.action.files.saveAll" },
	"navigate-forward": { command: "workbench.action.navigateForward" },
	"navigate-back": { command: "workbench.action.navigateBack" },
	"go-to-definition": { command: "editor.action.revealDefinition", when: editor },
	"next-error": { command: "editor.action.marker.nextInFiles", when: editor },
	"previous-error": { command: "editor.action.marker.prevInFiles", when: editor },
	"next-tab": { command: "workbench.action.nextEditor" },
	"previous-tab": { command: "workbench.action.previousEditor" },
	"zoom-in": { command: "editor.action.fontZoomIn" },
	"zoom-out": { command: "editor.action.fontZoomOut" },
	"zoom-reset": { command: "editor.action.fontZoomReset" },
	// Handled by the extension itself.
	"cancel-build": { command: "", when: (c) => c.build === "building" },
	"show-location": { command: "", when: stopped },
};

export const available = (c: Context): string[] =>
	Object.entries(ACTIONS)
		.filter(([, a]) => !a.when || a.when(c))
		.map(([id]) => id);

/** Runs a command, but does not wait for slow ones: "start" only returns after the build before it. */
export async function execute(command: string, args: unknown[], focusEditor: boolean): Promise<void> {
	if (focusEditor) await vscode.commands.executeCommand("workbench.action.focusActiveEditorGroup");
	await Promise.race([vscode.commands.executeCommand(command, ...args), new Promise((r) => setTimeout(r, 2000))]);
}

/** Arguments from a key: JSON (an array gives several arguments) or plain text. */
export function parseArgs(text: string | undefined): unknown[] {
	if (!text?.trim()) return [];
	try {
		const value = JSON.parse(text);
		return Array.isArray(value) ? value : [value];
	} catch {
		return [text];
	}
}
