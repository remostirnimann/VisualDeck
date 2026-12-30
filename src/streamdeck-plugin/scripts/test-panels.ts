// Test for the instance switcher and debug overview without a Stream Deck.
// Acts as the plugin hub, logs what VS sends and writes .test/preview.html with the rendered keys/dials.
//   npx esbuild scripts/test-panels.ts --bundle --platform=node --format=esm --outfile=.test/test-panels.mjs
//   node .test/test-panels.mjs [seconds]
// Commands on stdin: "activate <id>", "run <action>", "exec <command>", "copy <text>". VISUALDECK_PORT sets another port.
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import type { ActionId, VsSnapshot } from "../src/catalog.ts";
import { renderDebugCanvas, renderInstanceCanvas, renderInstanceKey, renderLocationKey, renderVarKey } from "../src/panels.ts";
import { DEFAULT_PORT, VsHub } from "../src/vs-hub.ts";

const seconds = Number(process.argv[2] ?? 300);
const hub = new VsHub({ info: (...a) => console.log("  log:", ...a), warn: console.warn, error: console.error });

function preview(s: VsSnapshot): void {
	const cell = (svg: string) => `<div class="k">${svg}</div>`;
	const inst = Array.from({ length: 4 }, (_, i) => cell(renderInstanceKey(s.list[i], i))).join("");
	const vars = Array.from({ length: 8 }, (_, i) => cell(renderVarKey(s.debugInfo?.vars[i], i, false, s.debug === "run"))).join("");
	const dials = [0, 1, 2, 3].map((i) => `<div class="d">${renderDebugCanvas(s, i, new Set())}</div>`).join("");
	const instDials = s.list.map((_, i) => `<div class="d">${renderInstanceCanvas(s.list, i)}</div>`).join("");
	writeFileSync(
		".test/preview.html",
		`<!doctype html><meta charset="utf-8"><title>VisualDeck preview</title><style>body{background:#000;color:#aaa;font:13px Segoe UI;margin:16px}
		.row{display:flex;gap:10px;flex-wrap:wrap;margin:6px 0 18px}.k svg{width:120px;height:120px;border-radius:12px}.d svg{width:200px;height:100px}</style>
		<h3>Instanzen</h3><div class="row">${inst}</div><div class="row">${instDials}</div>
		<h3>Debug</h3><div class="row">${cell(renderLocationKey(s))}${vars}</div><div class="row">${dials}</div>
		<pre>${JSON.stringify(s, null, 2).replace(/</g, "&lt;")}</pre>`,
	);
}

let last = "";
hub.on("state", (s) => {
	const list = s.list.map((i) => `${i.id}:${i.folder}:${i.solution}[${i.repo}@${i.branch}]${i.active ? "*" : ""}:${i.debug}`).join("  ");
	if (list !== last) console.log("LIST", (last = list));
	if (s.debugInfo) {
		const d = s.debugInfo;
		console.log(`DEBUG ${d.reason} ${d.function}:${d.line} ${d.file} thread=${d.thread} ex=${JSON.stringify(d.exception)}`);
		console.log("  VARS " + d.vars.map((v) => `${v.auto ? "*" : ""}${v.name}=${v.value} (${v.type})`).join(" | "));
	}
	preview(s);
});
hub.start(Number(process.env.VISUALDECK_PORT ?? DEFAULT_PORT));

createInterface({ input: process.stdin }).on("line", async (line) => {
	const [cmd, ...rest] = line.trim().split(" ");
	const arg = rest.join(" ");
	const r = cmd === "activate" ? await hub.activate(arg) : cmd === "run" ? await hub.run(arg as ActionId) : cmd === "exec" ? await hub.exec(arg) : cmd === "copy" ? await hub.copy(arg) : undefined;
	if (r) console.log(`RESULT ${line}: ${JSON.stringify(r)}`);
});
setTimeout(() => {
	hub.stop();
	process.exit(0);
}, seconds * 1000);
