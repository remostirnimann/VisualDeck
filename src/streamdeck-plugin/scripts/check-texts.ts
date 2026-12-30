// Checks the translations: every text fits on its key or dial, and the settings pages are translated completely.
//   npm run check-texts        (measures with the fonts of this computer, so run it on Windows)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { Resvg } from "@resvg/resvg-js";
import { locales, type Texts } from "../src/locales.ts";

/** Font size, bold, available width in pixels, sample value. Same sizes as in src/panels.ts. */
const LAYOUT: Record<keyof Texts, [size: number, bold: boolean, width: number, ...values: string[]][]> = {
	offline: [[17, false, 140], [15, false, 196]],
	ready: [[17, false, 140]],
	running: [[17, false, 140], [14, true, 128]],
	stopped: [[17, false, 140], [14, true, 128]],
	building: [[15, false, 140]],
	buildOk: [[15, false, 140]],
	buildFailed: [[15, false, 140]],
	noSolution: [[19, true, 140]],
	noFolder: [[19, true, 140]],
	noIde: [[19, true, 140]],
	notConnected: [[17, false, 140]],
	noIdeConnected: [[15, false, 196]],
	free: [[15, false, 140]],
	target: [[14, true, 128], [12, true, 80]],
	back: [[18, false, 140]],
	instance: [[12, false, 124, "10", "12"]],
	notStopped: [[16, false, 140]],
	debuggerNotStopped: [[15, false, 196]],
	line: [[22, true, 140, "1234"]],
	variable: [[15, false, 140, "12"]],
	variables: [[12, false, 184, "24"]],
};

let problems = 0;
const problem = (text: string) => {
	problems++;
	console.error(text);
};

function width(text: string, size: number, bold: boolean): number {
	const body = text.replace(/&/g, "&amp;");
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="60"><text x="10" y="40" font-family="Segoe UI, Arial, Yu Gothic UI, Meiryo, sans-serif" font-size="${size}" font-weight="${bold ? 700 : 400}">${body}</text></svg>`;
	return new Resvg(svg, { font: { loadSystemFonts: true } }).getBBox()?.width ?? 0;
}

for (const [language, texts] of Object.entries(locales)) {
	for (const [id, uses] of Object.entries(LAYOUT) as [keyof Texts, (typeof LAYOUT)[keyof Texts]][]) {
		for (const [size, bold, max, ...values] of uses) {
			const text = texts[id].replace(/\{(\d)\}/g, (_, i) => values[Number(i)]);
			// Long titles of the status key use a smaller font, the build line is cut off.
			const px = width(text, size === 19 && text.length > 12 ? 16 : size, bold);
			if (px === 0) problem(`${language}.${id}: "${text}" cannot be drawn`);
			if (px > max) problem(`${language}.${id}: "${text}" is ${Math.round(px)} px wide, ${max} available`);
			if (id.startsWith("build") && text.length > 13) problem(`${language}.${id}: "${text}" is longer than 13 characters`);
		}
	}
}

const ui = join(dirname(fileURLToPath(import.meta.url)), "..", "com.visualdeck.vs.sdPlugin", "ui");
/** Terms that are the same in every language. */
const SAME = new Set(
	["Visual Studio", "VS Code", "Editor", "Terminal", "Code", "Play", "Pause", "Stop", "Step Into", "Step Over", "Step Out", "Breakpoint", "Build", "Format", "Navigation", "Tabs", "Zoom"],
);
// The scripts are at the end of the pages.
const page = ["command.html", "dial.html"].map((f) => readFileSync(join(ui, f), "utf8").split("<script")[0]).join("\n");
const needed = new Set([...page.matchAll(/>([^<>]+)</g), ...page.matchAll(/placeholder="([^"]+)"/g)].map((m) => m[1].trim()).filter((s) => s && !SAME.has(s)));
for (const language of Object.keys(locales).filter((l) => l !== "en")) {
	const context: any = { window: {} };
	runInNewContext(readFileSync(join(ui, "locales", `${language}.js`), "utf8"), context);
	const texts = context.window.visualDeckTexts;
	for (const s of needed) if (!texts[s]) problem(`${language}: settings page text not translated: "${s}"`);
	for (const s of Object.keys(texts)) if (!needed.has(s)) problem(`${language}: unused translation: "${s}"`);
}
console.log(problems ? `${problems} problems` : `${Object.keys(locales).length} languages, ${needed.size} texts on the settings pages: OK`);
process.exitCode = problems ? 1 : 0;
