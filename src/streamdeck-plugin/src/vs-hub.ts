import { EventEmitter } from "node:events";
import net from "node:net";
import { type ActionId, type BuildState, type DebugInfo, type DebugMode, type InstanceInfo, VISUAL_STUDIO, VS_COMMANDS, type VsSnapshot } from "./catalog.ts";
import { allowForeground } from "./foreground.ts";

/** TCP port the plugin listens on (loopback only). Must match the option of the IDE extensions. */
export const DEFAULT_PORT = 39217;

export interface ExecResult {
	ok: boolean;
	error?: string;
}

interface ClientState {
	debug: DebugMode;
	build: BuildState;
	solution?: string;
	configuration?: string;
	startup?: string;
	repo?: string;
	branch?: string;
	/** Working folder (Git root, otherwise the solution folder). */
	root?: string;
	actions?: string[];
}

class VsClient {
	/** Unique per window; empty until the client has introduced itself. */
	id = "";
	app = VISUAL_STUDIO;
	appName = "";
	lastFocus = 0;
	state: ClientState = { debug: "design", build: "idle" };
	debugInfo?: DebugInfo;
	private buffer = "";

	constructor(
		readonly socket: net.Socket,
		readonly connectedAt: number,
	) {}

	send(msg: object): void {
		if (!this.socket.destroyed) this.socket.write(JSON.stringify(msg) + "\n");
	}

	/** Splits incoming data into newline-delimited JSON messages. */
	feed(chunk: string, onMessage: (msg: any) => void): void {
		this.buffer += chunk;
		let idx: number;
		while ((idx = this.buffer.indexOf("\n")) >= 0) {
			const line = this.buffer.slice(0, idx).trim();
			this.buffer = this.buffer.slice(idx + 1);
			if (!line) continue;
			try {
				onMessage(JSON.parse(line));
			} catch {
				/* ignore malformed line */
			}
		}
	}
}

/** Folder name per path; "parent/name" where different paths end in the same name. */
export function folderLabels(roots: (string | undefined)[]): (string | undefined)[] {
	const split = roots.map((r) => r?.split(/[\\/]+/).filter(Boolean) ?? []);
	const id = (parts: string[]) => parts.join("/").toLowerCase();
	return split.map((parts) => {
		const name = parts.at(-1);
		if (!name) return undefined;
		const clash = split.some((o) => o.at(-1)?.toLowerCase() === name.toLowerCase() && id(o) !== id(parts));
		return clash && parts.length > 1 ? `${parts.at(-2)}/${name}` : name;
	});
}

type Logger = { info(...a: unknown[]): void; warn(...a: unknown[]): void; error(...a: unknown[]): void };

/**
 * Accepts connections from IDE windows running a VisualDeck extension (protocol: docs/protocol.md).
 * Commands are routed to the instance that was focused most recently.
 */
export class VsHub extends EventEmitter<{ state: [VsSnapshot] }> {
	private server?: net.Server;
	private readonly clients = new Set<VsClient>();
	private readonly pending = new Map<number, { resolve: (r: ExecResult) => void; timer: NodeJS.Timeout }>();
	private nextId = 1;
	private lastSnapshot = "";
	private lastDebug: DebugMode = "offline";
	private publishTimer?: NodeJS.Timeout;

	constructor(private readonly log: Logger) {
		super();
		this.setMaxListeners(0); // One listener per action class.
	}

	start(port = DEFAULT_PORT): void {
		const server = net.createServer((socket) => this.accept(socket));
		server.on("error", (err: NodeJS.ErrnoException) => {
			this.log.error(`VisualDeck hub error on port ${port}: ${err.message}`);
			if (err.code === "EADDRINUSE") setTimeout(() => server.listen(port, "127.0.0.1"), 5000);
		});
		server.listen(port, "127.0.0.1", () => this.log.info(`VisualDeck hub listening on 127.0.0.1:${port}`));
		this.server = server;
	}

	private accept(socket: net.Socket): void {
		socket.setEncoding("utf8");
		socket.setNoDelay(true);
		const client = new VsClient(socket, Date.now());
		this.clients.add(client);
		this.log.info(`IDE connected from ${socket.remoteAddress}:${socket.remotePort}`);
		// The extension only talks to a server that identifies itself as VisualDeck.
		client.send({ type: "welcome", app: "visualdeck", protocol: 1 });

		socket.on("data", (chunk: string) => client.feed(chunk, (msg) => this.handle(client, msg)));
		const drop = () => {
			if (!this.clients.delete(client)) return;
			this.log.info(`IDE disconnected (${client.id})`);
			this.publish();
		};
		socket.on("close", drop);
		socket.on("error", drop);
		this.publish();
	}

	private handle(client: VsClient, msg: any): void {
		switch (msg?.type) {
			case "hello":
				client.app = msg.app || VISUAL_STUDIO;
				client.appName = msg.name || (client.app === VISUAL_STUDIO ? "Visual Studio" : client.app);
				client.id = msg.id || `${client.app}-${msg.pid}`;
				this.log.info(`Hello from ${client.appName} ${msg.version ?? ""} (${client.id})`);
				break;
			case "state":
				// An instance that just hit a breakpoint/exception becomes the target: that is where the
				// user's attention goes (VS also brings itself to the front at that moment).
				if (msg.debug === "break" && client.state.debug !== "break" && client.id) {
					client.lastFocus = Date.now();
				}
				client.state = {
					debug: msg.debug ?? "design",
					build: msg.build ?? "idle",
					solution: msg.solution || undefined,
					configuration: msg.configuration || undefined,
					startup: msg.startup || undefined,
					repo: msg.repo || undefined,
					branch: msg.branch || undefined,
					root: msg.root || undefined,
					actions: Array.isArray(msg.actions) ? msg.actions : undefined,
				};
				if (client.state.debug === "design") client.debugInfo = undefined;
				break;
			case "debugInfo":
				client.debugInfo = msg.cleared ? undefined : (msg as DebugInfo);
				break;
			case "focus":
				// The IDE sends when it was last activated (Unix ms); both run on the same machine.
				// Never go backwards: a "break" may already have made this instance the target.
				client.lastFocus = Math.max(client.lastFocus, typeof msg.lastActive === "number" ? msg.lastActive : Date.now());
				this.log.info(`Focus: ${client.id}`);
				break;
			case "result": {
				const p = this.pending.get(msg.id);
				if (p) {
					clearTimeout(p.timer);
					this.pending.delete(msg.id);
					p.resolve({ ok: !!msg.ok, error: msg.error });
				}
				return;
			}
		}
		this.publish();
	}

	/** The instance that receives commands. */
	private get active(): VsClient | undefined {
		let best: VsClient | undefined;
		for (const c of this.clients) {
			if (!best || c.lastFocus > best.lastFocus || (c.lastFocus === best.lastFocus && c.connectedAt > best.connectedAt)) best = c;
		}
		return best;
	}

	get snapshot(): VsSnapshot {
		const c = this.active;
		if (!c) return { connected: false, debug: "offline", build: "idle", instances: 0, list: [] };
		return { connected: true, instances: this.clients.size, id: c.id, app: c.app, ...c.state, list: this.list(c), debugInfo: c.debugInfo };
	}

	/** All connected instances in a stable order (by connection time), so slots don't jump around. */
	private list(active: VsClient): InstanceInfo[] {
		const clients = [...this.clients].filter((c) => c.id).sort((a, b) => a.connectedAt - b.connectedAt);
		const folders = folderLabels(clients.map((c) => c.state.root));
		return clients.map((c, i) => ({
			id: c.id,
			app: c.app,
			appName: c.appName,
			solution: c.state.solution,
			repo: c.state.repo,
			branch: c.state.branch,
			folder: folders[i],
			debug: c.state.debug,
			build: c.state.build,
			active: c === active,
		}));
	}

	private publish(): void {
		// A step briefly switches break -> run -> break. Delay "run" after "break" so keys don't flicker.
		clearTimeout(this.publishTimer);
		const snap = this.snapshot;
		if (snap.debug === "run" && this.lastDebug === "break") {
			this.publishTimer = setTimeout(() => this.emitSnapshot(this.snapshot), 400);
			return;
		}
		this.emitSnapshot(snap);
	}

	private emitSnapshot(snap: VsSnapshot): void {
		this.lastDebug = snap.debug;
		const key = JSON.stringify(snap);
		if (key === this.lastSnapshot) return;
		this.lastSnapshot = key;
		this.emit("state", snap);
	}

	/** Runs a neutral action (e.g. "step-over") in the active instance. */
	run(action: ActionId, focusEditor = false): Promise<ExecResult> {
		if (this.active?.app === VISUAL_STUDIO) return this.exec(VS_COMMANDS[action], "", focusEditor);
		return this.request({ type: "exec", action, focusEditor });
	}

	/** Executes a command of the active IDE by its own name (e.g. "Debug.StepOver" in Visual Studio). */
	exec(command: string, args = "", focusEditor = false): Promise<ExecResult> {
		return this.request({ type: "exec", command, args, focusEditor });
	}

	/** Brings an IDE window to the foreground (default: the active instance). */
	async activate(id?: string): Promise<ExecResult> {
		const client = id === undefined ? this.active : [...this.clients].find((c) => c.id === id);
		// The Visual Studio extension gets to the front on its own.
		if (client && client.app !== VISUAL_STUDIO) await allowForeground(this.log);
		return this.request({ type: "activate" }, client);
	}

	/** Copies text to the clipboard (done by the IDE, which has a proper Unicode clipboard API). */
	copy(text: string): Promise<ExecResult> {
		return this.request({ type: "copy", text });
	}

	private request(body: object, target?: VsClient): Promise<ExecResult> {
		const client = target ?? this.active;
		if (!client) return Promise.resolve({ ok: false, error: "No IDE connected" });
		const id = this.nextId++;
		return new Promise((resolve) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				resolve({ ok: false, error: "Timeout" });
			}, 10000);
			this.pending.set(id, { resolve, timer });
			client.send({ ...body, id });
		});
	}

	stop(): void {
		for (const c of this.clients) c.socket.destroy();
		this.server?.close();
	}
}
