// End-to-end test without a Stream Deck: acts as the plugin hub and drives a running VS
// (with the VisualDeck extension) through build + a short debug session.
// Usage: npx esbuild scripts/test-hub.ts --bundle --platform=node --format=esm --outfile=.test/test-hub.mjs && node .test/test-hub.mjs
import { VsHub } from "../src/vs-hub.ts";

const hub = new VsHub({ info: console.log, warn: console.warn, error: console.error });
hub.on("state", (s) => console.log("STATE", JSON.stringify(s)));
hub.start();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(what: string, pred: () => boolean, ms: number) {
	const end = Date.now() + ms;
	while (!pred()) {
		if (Date.now() > end) throw new Error(`timeout waiting for ${what}`);
		await sleep(200);
	}
	console.log("OK  ", what);
}
async function exec(cmd: string, focusEditor = false) {
	const r = await hub.exec(cmd, "", focusEditor);
	console.log("EXEC", cmd, JSON.stringify(r));
	return r;
}

try {
	await waitFor("VS connected with solution", () => hub.snapshot.connected && !!hub.snapshot.solution, 300000);
	await exec("Does.Not.Exist");
	await exec("Build.BuildSolution");
	await waitFor("build finished", () => hub.snapshot.build === "succeeded" || hub.snapshot.build === "failed", 180000);
	await exec("Debug.StepInto");
	await waitFor("break mode", () => hub.snapshot.debug === "break", 120000);
	await exec("Edit.FormatDocument", true);
	await exec("Debug.StepOver");
	await sleep(1500);
	await exec("Debug.StepOver");
	await sleep(1500);
	await exec("Debug.StopDebugging");
	await waitFor("design mode", () => hub.snapshot.debug === "design", 60000);
	console.log("ALL DONE");
} catch (e) {
	console.error("FAILED", e);
	process.exitCode = 1;
} finally {
	hub.stop();
	setTimeout(() => process.exit(), 200);
}
