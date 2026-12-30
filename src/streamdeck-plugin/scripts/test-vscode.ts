// End-to-end test of the VS Code extension without a Stream Deck: acts as the plugin hub and drives a VS Code window
// through editing, build and a debug session. Open a folder with a Node.js program containing "debugger;",
// that keeps running afterwards, a launch configuration and a default build task.
//   npx esbuild scripts/test-vscode.ts --bundle --platform=node --format=esm --outfile=.test/test-vscode.mjs
//   node .test/test-vscode.mjs        (VISUALDECK_PORT sets another port, see the setting "visualdeck.port")
import type { ActionId } from "../src/catalog.ts";
import { DEFAULT_PORT, VsHub } from "../src/vs-hub.ts";

const hub = new VsHub({ info: console.log, warn: console.warn, error: console.error });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;

function check(what: string, ok: boolean, detail: unknown = ""): void {
	if (!ok) failures++;
	console.log(ok ? "ok  " : "FAIL", what, detail);
}
async function until(what: string, pred: () => unknown, ms = 15000): Promise<void> {
	const end = Date.now() + ms;
	while (!pred() && Date.now() < end) await sleep(50);
	const { list, ...s } = hub.snapshot;
	check(what, !!pred(), pred() ? "" : JSON.stringify(s));
}
async function run(action: ActionId, expected = true): Promise<void> {
	const r = await hub.run(action, true);
	check(`${action} -> ${expected ? "ok" : "refused"}`, r.ok === expected, r.error);
}
const vars = () => hub.snapshot.debugInfo?.vars.map((v) => `${v.auto ? "*" : ""}${v.name}=${v.value}:${v.type}`).join(" ");

hub.start(Number(process.env.VISUALDECK_PORT ?? DEFAULT_PORT));
await until("connected with an editor", () => hub.snapshot.actions?.includes("format"), 40000);
console.log("    ", JSON.stringify(hub.snapshot.list));

for (const a of ["format", "toggle-comment", "toggle-comment", "comment", "uncomment", "save-all", "zoom-in", "zoom-reset"] as const) await run(a);
await run("hot-reload", false);
await run("step-over", false);

await run("build");
await until("building", () => hub.snapshot.build === "building");
await until("build succeeded", () => hub.snapshot.build === "succeeded");
await run("build");
await until("building again", () => hub.snapshot.build === "building");
await run("cancel-build");
await until("build cancelled", () => hub.snapshot.build === "idle");

await run("start");
await until("stopped with variables", () => hub.snapshot.debug === "break" && hub.snapshot.debugInfo);
const first = hub.snapshot.debugInfo!;
console.log("    ", first.reason, first.function, first.fullFunction, first.file, first.line, first.thread, first.process, "|", vars());
await run("step-over");
await until("next line", () => (hub.snapshot.debugInfo?.line ?? 0) > first.line);
await run("step-over");
await until("line after", () => (hub.snapshot.debugInfo?.line ?? 0) > first.line + 1);
console.log("    ", hub.snapshot.debugInfo?.line, vars());
await run("show-location");
await run("continue");
await until("running", () => hub.snapshot.debug === "run");
await run("pause");
await until("paused", () => hub.snapshot.debug === "break");
await run("restart");
await until("stopped again", () => hub.snapshot.debugInfo?.line === first.line);
await run("stop");
await until("design mode", () => hub.snapshot.debug === "design" && !hub.snapshot.debugInfo);

const native = await hub.exec("workbench.action.files.saveAll");
check("native command", native.ok, native.error);
check("unknown command refused", !(await hub.exec("does.not.exist")).ok);
for (const i of hub.snapshot.list) {
	const r = await hub.activate(i.id);
	console.log("     activate", i.folder, JSON.stringify(r));
	await sleep(1500);
	check(`${i.folder} is the target`, hub.snapshot.id === i.id);
}
console.log(failures ? `${failures} FAILED` : "ALL OK");
hub.stop();
setTimeout(() => process.exit(failures ? 1 : 0), 200);
