// Reads what the Stream Deck shows while the debugger is stopped: location, thread, exception and variables.
import * as vscode from "vscode";

const MAX_VARS = 24;
const MAX_VALUE = 160;

export interface Location {
	uri: vscode.Uri;
	line: number;
}

export interface DebugStop {
	reason: "breakpoint" | "step" | "exception" | "unhandled" | "pause" | "break";
	function?: string;
	fullFunction?: string;
	file?: string;
	line: number;
	thread?: string;
	process?: string;
	exception?: { type?: string; message?: string };
	vars: { name: string; value: string; type?: string; auto: boolean }[];
}

const truncate = (s: string) => (s.length <= MAX_VALUE ? s : s.slice(0, MAX_VALUE - 1) + "…");
/** "System.Collections.Generic.List<int>" -> "List<int>" */
const shortType = (type?: string) => type?.replace(/^[^<]*\.(?=[^.<]+)/, "") || undefined;
/** "Shop.dll!Shop.Cart.Total(int x) Line 42" -> "Shop.Cart.Total" */
const cleanFunction = (name: string) => name.replace(/^[^!(<]*!/, "").replace(/\(.*$| Line \d+$/, "").trim() || name;
const shortFunction = (name: string) => (/^[\w$.]+$/.test(name) ? name.split(".").slice(-2).join(".") : name);

export async function collect(item: vscode.DebugStackFrame): Promise<{ info: Omit<DebugStop, "reason">; location?: Location }> {
	const { session, threadId, frameId } = item;
	const [stack, threads, scopes] = await Promise.all([
		session.customRequest("stackTrace", { threadId, startFrame: 0, levels: 20 }),
		session.customRequest("threads").then((r) => r, () => undefined),
		session.customRequest("scopes", { frameId }),
	]);
	const frame = stack.stackFrames.find((f: any) => f.id === frameId);
	const fullFunction = frame ? cleanFunction(frame.name) : undefined;
	const line: number = frame?.line ?? 0;
	const uri = frame?.source?.path && !frame.source.sourceReference ? sourceUri(session, frame.source.path) : undefined;
	const location = uri && { uri, line };

	const [vars, tokens] = await Promise.all([readVariables(session, scopes.scopes), location ? identifiers(location) : new Set<string>()]);
	const all = vars.map((v) => ({
		name: String(v.name),
		value: truncate(String(v.value ?? "")),
		type: shortType(v.type),
		auto: tokens.has(v.evaluateName ?? v.name) || tokens.has(v.name),
	}));
	return {
		location,
		info: {
			function: fullFunction && shortFunction(fullFunction),
			fullFunction,
			file: frame?.source?.name ?? frame?.source?.path?.split(/[\\/]/).pop(),
			line,
			thread: threads?.threads?.find((t: any) => t.id === threadId)?.name,
			process: session.name,
			vars: [...all.filter((v) => v.auto), ...all.filter((v) => !v.auto)].slice(0, MAX_VARS),
		},
	};
}

/** Locals and arguments, innermost scope first. Globals and registers are left out. */
async function readVariables(session: vscode.DebugSession, scopes: any[]): Promise<any[]> {
	const local = scopes.filter((s) => !s.expensive && s.variablesReference > 0 && !/global|static|register|module|script/i.test(`${s.name} ${s.presentationHint ?? ""}`));
	const lists = await Promise.all(
		local.slice(0, 4).map((s) => session.customRequest("variables", { variablesReference: s.variablesReference }).then((r) => r.variables as any[], () => [])),
	);
	const seen = new Set<string>();
	return lists.flat().filter((v) => {
		// Python groups such as "special variables" are no variables.
		if (seen.has(v.name) || /^\w+ variables$/.test(v.name)) return false;
		seen.add(v.name);
		return true;
	});
}

/**
 * Debug adapters report paths of the machine they run on. VS Code already turns them into URIs if the adapter runs
 * in another extension host. Sources without a real file (e.g. "<node_internals>/…") have no location.
 */
function sourceUri(session: vscode.DebugSession, path: string): vscode.Uri | undefined {
	if (/^[a-z][\w+.-]+:\/\//i.test(path)) return vscode.Uri.parse(path);
	if (!/^([a-z]:)?[\\/]/i.test(path)) return undefined;
	const folder = (session.workspaceFolder ?? vscode.workspace.workspaceFolders?.[0])?.uri;
	return folder && folder.scheme !== "file" ? folder.with({ path }) : vscode.Uri.file(path);
}

/** Identifiers in the current and the previous source line. */
async function identifiers({ uri, line }: Location): Promise<Set<string>> {
	try {
		const doc = await vscode.workspace.openTextDocument(uri);
		const range = new vscode.Range(Math.max(0, line - 2), 0, line, 0);
		return new Set(doc.getText(range).match(/[\p{L}_$][\p{L}\p{N}_$]*/gu) ?? []);
	} catch {
		return new Set();
	}
}

export interface ExceptionInfo {
	type?: string;
	message?: string;
	unhandled: boolean;
}

/** Details of the exception the thread stopped at; undefined if there is none or the adapter cannot tell. */
export async function findException(item: vscode.DebugStackFrame): Promise<ExceptionInfo | undefined> {
	try {
		const ex = await item.session.customRequest("exceptionInfo", { threadId: item.threadId });
		const type = ex.details?.typeName ?? ex.details?.fullTypeName ?? ex.exceptionId;
		const message = ex.details?.message ?? ex.description ?? "";
		// debugpy answers with this placeholder instead of an error.
		if (!type || message === "exception: no description") return undefined;
		return { type: shortType(type), message: truncate(message), unhandled: ex.breakMode === "unhandled" || ex.breakMode === "userUnhandled" };
	} catch {
		return undefined;
	}
}

/** For a thread that is known to have stopped at an exception. */
export const exceptionOf = async (item: vscode.DebugStackFrame, text = ""): Promise<ExceptionInfo> =>
	(await findException(item)) ?? { type: "Exception", message: truncate(text), unhandled: false };
