// Connects a VS Code window to the VisualDeck Stream Deck plugin. Protocol: docs/protocol.md
import * as vscode from "vscode";
import { ACTIONS, available, execute, parseArgs } from "./actions.ts";
import { BuildTracker } from "./build-tracker.ts";
import { DeckConnection } from "./connection.ts";
import { DebugTracker } from "./debug-tracker.ts";
import { findGit, type GitInfo } from "./git.ts";

const REFRESH_MS = 15_000;

const REMOTES: Record<string, string> = { wsl: "WSL", "ssh-remote": "SSH", "dev-container": "Container", "attached-container": "Container" };

/** "VS Code", or e.g. "VS Code WSL" for a remote window. */
function appName(): string {
	const { appName, remoteName } = vscode.env;
	const name = appName === "Visual Studio Code" ? "VS Code" : appName;
	return remoteName ? `${name} ${REMOTES[remoteName] ?? remoteName}` : name;
}

class Bridge implements vscode.Disposable {
	private readonly disposables: vscode.Disposable[] = [];
	private readonly connection = new DeckConnection(
		() => this.onConnected(),
		(msg) => void this.onMessage(msg),
	);
	private readonly debug = new DebugTracker(
		() => this.stateChanged(),
		(info) => this.connection.send(info ? { type: "debugInfo", ...info } : { type: "debugInfo", cleared: true }),
	);
	private readonly build = new BuildTracker(() => this.stateChanged());
	private git?: GitInfo;
	private lastFocus = 0;
	private lastState = "";
	private stateTimer?: NodeJS.Timeout;

	constructor() {
		if (vscode.window.state.focused) this.lastFocus = Date.now();
		const refresh = setInterval(() => void this.refreshGit(), REFRESH_MS); // Branches change outside VS Code, too.
		this.disposables.push(
			...this.debug.register(),
			...this.build.register(),
			vscode.window.onDidChangeWindowState((s) => {
				if (!s.focused) return;
				this.lastFocus = Date.now();
				this.sendFocus();
				void this.refreshGit();
			}),
			vscode.window.onDidChangeActiveTextEditor(() => this.stateChanged()),
			vscode.workspace.onDidChangeWorkspaceFolders(() => void this.refreshGit()),
			vscode.workspace.onDidChangeConfiguration((e) => {
				if (e.affectsConfiguration("visualdeck")) this.connect();
			}),
			{ dispose: () => clearInterval(refresh) },
		);
		void this.refreshGit();
		this.connect();
	}

	dispose(): void {
		clearTimeout(this.stateTimer);
		this.connection.stop();
		for (const d of this.disposables) d.dispose();
	}

	private connect(): void {
		const config = vscode.workspace.getConfiguration("visualdeck");
		if (config.get("enabled", true)) this.connection.start(config.get("port", 39217));
		else this.connection.stop();
	}

	private onConnected(): void {
		// Every window has its own extension host process, so its pid identifies the window.
		this.connection.send({
			type: "hello",
			app: "vscode",
			name: appName(),
			id: `vscode-${process.pid}`,
			pid: process.pid,
			version: vscode.version,
		});
		this.lastState = "";
		this.sendState();
		if (this.lastFocus) this.sendFocus();
		void this.debug.sendInfo();
	}

	private sendFocus(): void {
		this.connection.send({ type: "focus", lastActive: this.lastFocus });
	}

	// ---------------------------------------------------------------- state

	private get context() {
		return {
			debug: this.debug.mode,
			build: this.build.state,
			editor: !!vscode.window.activeTextEditor,
			folder: !!vscode.workspace.workspaceFolders?.length,
		};
	}

	/** Bundles changes that come together, e.g. when switching between editors. */
	private stateChanged(): void {
		clearTimeout(this.stateTimer);
		this.stateTimer = setTimeout(() => this.sendState(), 50);
	}

	private sendState(): void {
		const context = this.context;
		const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
		const state = {
			type: "state",
			debug: context.debug,
			build: context.build,
			solution: vscode.workspace.name?.replace(/ \[[^\]]+\]$/, ""), // without "[WSL: Ubuntu]"
			startup: vscode.debug.activeDebugSession?.name,
			repo: this.git?.repo,
			branch: this.git?.branch,
			root: (this.git?.root ?? folder)?.fsPath,
			actions: available(context),
		};
		const key = JSON.stringify(state);
		if (key === this.lastState) return;
		this.lastState = key;
		this.connection.send(state);
	}

	private async refreshGit(): Promise<void> {
		const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
		this.git = folder && (await findGit(folder));
		this.stateChanged();
	}

	// ---------------------------------------------------------------- commands

	private async onMessage(msg: any): Promise<void> {
		let error: string | undefined;
		try {
			switch (msg.type) {
				case "exec":
					if (msg.action) await this.run(msg.action, !!msg.focusEditor);
					else await execute(msg.command, parseArgs(msg.args), !!msg.focusEditor);
					break;
				case "activate":
					await this.activate();
					break;
				case "copy":
					await vscode.env.clipboard.writeText(msg.text ?? "");
					break;
				default:
					error = `Unknown message: ${msg.type}`;
			}
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
		if (msg.id) this.connection.send({ type: "result", id: msg.id, ok: !error, error });
	}

	private async run(action: string, focusEditor: boolean): Promise<void> {
		// A dial has one command for both cases.
		if (action === "continue" && this.debug.mode === "design") action = "start";
		if (!ACTIONS[action]) throw new Error(`Not supported in VS Code: ${action}`);
		if (!available(this.context).includes(action)) throw new Error(`Not available right now: ${action}`);
		if (action === "cancel-build") this.build.cancel();
		else if (action === "show-location") await this.showLocation();
		else await execute(ACTIONS[action].command, [], focusEditor);
	}

	private async showLocation(): Promise<void> {
		const location = this.debug.location;
		if (!location) throw new Error("No source for the current statement");
		const position = new vscode.Position(Math.max(0, location.line - 1), 0);
		await vscode.window.showTextDocument(location.uri, { selection: new vscode.Range(position, position) });
	}

	/** There is no API to focus a window, but opening a folder that is already open brings its window to the front. */
	private async activate(): Promise<void> {
		const target = vscode.workspace.workspaceFile ?? vscode.workspace.workspaceFolders?.[0]?.uri;
		if (!target) throw new Error("A window without a folder cannot be brought to the front");
		await vscode.commands.executeCommand("vscode.openFolder", target, { forceNewWindow: false, forceReuseWindow: false });
	}
}

export function activate(context: vscode.ExtensionContext): void {
	context.subscriptions.push(new Bridge());
}
