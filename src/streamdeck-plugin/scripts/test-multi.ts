// Multi-instance routing test. Start several VS instances with the extension, then run:
//   npx esbuild scripts/test-multi.ts --bundle --platform=node --format=esm --outfile=.test/test-multi.mjs
//   node .test/test-multi.mjs [seconds]
// Prints the target instance whenever focus changes and sends it a build, so you can see which VS reacts.
import { VsHub } from "../src/vs-hub.ts";

const seconds = Number(process.argv[2] ?? 120);
const hub = new VsHub({ info: (...a) => console.log("  log:", ...a), warn: console.warn, error: console.error });
let lastPid: number | undefined;

hub.on("state", async (s) => {
	if (!s.connected || s.pid === lastPid) return;
	lastPid = s.pid;
	console.log(`TARGET pid ${s.pid} solution ${s.solution} (instances: ${s.instances})`);
	const r = await hub.exec("Build.BuildSolution");
	console.log(`BUILD sent to pid ${s.pid}: ${JSON.stringify(r)}`);
});
hub.start();
setTimeout(() => {
	console.log(`FINAL target pid ${hub.snapshot.pid} solution ${hub.snapshot.solution}`);
	hub.stop();
	process.exit(0);
}, seconds * 1000);
