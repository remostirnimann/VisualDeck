import * as vscode from "vscode";
import { collect, type DebugStop, exceptionOf, findException, type Location } from "./debug-info.ts";

export type DebugMode = "design" | "run" | "break";

interface Stop {
	reason: string;
	text?: string;
	description?: string;
}

/** Requests after which a thread runs again; adapters need not send a "continued" event for them. */
const RESUMING = new Set(["continue", "next", "stepIn", "stepOut", "stepBack", "reverseContinue", "goto"]);

/**
 * Follows all debug sessions, independent of the language.
 *
 * The messages of the debug adapter tell exactly what happens, but only extensions in the same extension host see
 * them. With WSL, SSH or containers the adapter runs on the other side; the selected stack frame is then the only
 * sign that a session has stopped.
 */
export class DebugTracker implements vscode.DebugAdapterTrackerFactory {
	/** Stopped threads per running session. */
	private readonly sessions = new Map<string, Map<number, Stop>>();
	/** Sessions whose adapter messages arrive here. */
	private readonly tracked = new Set<string>();
	private sequence = 0;
	/** Statement of the last stop, for "show-location". */
	location?: Location;

	constructor(
		private readonly onState: () => void,
		private readonly onInfo: (info: DebugStop | undefined) => void,
	) {}

	register(): vscode.Disposable[] {
		if (vscode.debug.activeDebugSession) this.stops(vscode.debug.activeDebugSession);
		return [
			vscode.debug.registerDebugAdapterTrackerFactory("*", this),
			vscode.debug.onDidStartDebugSession((s) => {
				this.stops(s);
				this.onState();
			}),
			vscode.debug.onDidTerminateDebugSession((s) => {
				this.sessions.delete(s.id);
				this.tracked.delete(s.id);
				this.changed();
			}),
			// VS Code selects the frame after a stop, and the user can select another one.
			vscode.debug.onDidChangeActiveStackItem((item) => {
				this.followStackItem(item);
				void this.sendInfo();
			}),
		];
	}

	get mode(): DebugMode {
		if (this.sessions.size === 0) return "design";
		return [...this.sessions.values()].some((stops) => stops.size > 0) ? "break" : "run";
	}

	createDebugAdapterTracker(session: vscode.DebugSession): vscode.DebugAdapterTracker {
		this.tracked.add(session.id);
		return { onDidSendMessage: (msg) => this.onAdapterMessage(session, msg) };
	}

	/** Replacement for the adapter messages: a selected frame means stopped, none means running. */
	private followStackItem(item: vscode.DebugThread | vscode.DebugStackFrame | undefined): void {
		if (item instanceof vscode.DebugStackFrame) {
			if (this.tracked.has(item.session.id)) return;
			this.stops(item.session).set(item.threadId, { reason: "" });
		} else {
			for (const [id, stops] of this.sessions) if (!this.tracked.has(id)) stops.clear();
		}
		this.changed();
	}

	private stops(session: vscode.DebugSession): Map<number, Stop> {
		let stops = this.sessions.get(session.id);
		if (!stops) this.sessions.set(session.id, (stops = new Map()));
		return stops;
	}

	private onAdapterMessage(session: vscode.DebugSession, msg: any): void {
		if (msg.type === "event" && msg.event === "stopped") {
			const { threadId = 0, reason = "", text, description } = msg.body ?? {};
			this.stops(session).set(threadId, { reason, text, description });
			this.changed();
		} else if (msg.type === "event" && msg.event === "continued") {
			this.resume(session, msg.body?.allThreadsContinued === false ? msg.body.threadId : undefined);
		} else if (msg.type === "response" && msg.success && RESUMING.has(msg.command)) {
			this.resume(session);
		}
	}

	private resume(session: vscode.DebugSession, threadId?: number): void {
		const stops = this.sessions.get(session.id);
		if (!stops?.size) return;
		if (threadId === undefined) stops.clear();
		else stops.delete(threadId);
		this.changed();
	}

	private changed(): void {
		this.onState();
		if (this.mode === "design") {
			this.sequence++;
			this.location = undefined;
			this.onInfo(undefined);
		}
	}

	/** Collects location and variables of the selected stack frame. */
	async sendInfo(): Promise<void> {
		const item = vscode.debug.activeStackItem;
		if (!(item instanceof vscode.DebugStackFrame)) return;
		const stops = this.sessions.get(item.session.id);
		const stop = stops?.get(item.threadId) ?? stops?.values().next().value;
		if (!stop) return;
		const sequence = ++this.sequence;
		try {
			const [{ info, location }, exception] = await Promise.all([
				collect(item),
				// Without a reason the adapter has to be asked; it refuses if there is no exception.
				stop.reason === "exception" ? exceptionOf(item, stop.description ?? stop.text) : stop.reason ? undefined : findException(item),
			]);
			// Stepped on in the meantime: the next stop reports itself.
			if (sequence !== this.sequence) return;
			this.location = location;
			const reason = exception?.unhandled ? "unhandled" : exception ? "exception" : (REASONS[stop.reason] ?? "break");
			this.onInfo({ ...info, reason, exception: exception && { type: exception.type, message: exception.message } });
		} catch {
			// The session ended or continued while the variables were read.
		}
	}
}

const REASONS: Record<string, DebugStop["reason"]> = {
	breakpoint: "breakpoint",
	"function breakpoint": "breakpoint",
	step: "step",
	exception: "exception",
	pause: "pause",
};
