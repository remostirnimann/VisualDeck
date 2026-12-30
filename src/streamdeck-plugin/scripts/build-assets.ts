// Generates manifest.json and static images from src/catalog.ts.
// Run with Node >= 22.18 (native TypeScript type stripping): node scripts/build-assets.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { COLORS, DIAL_PRESETS, KEYS, PLUGIN_UUID } from "../src/catalog.ts";
import { type IconName, renderIcon, renderKey } from "../src/icons.ts";
import { de } from "./locales/de.ts";
import { es } from "./locales/es.ts";
import { fr } from "./locales/fr.ts";
import { ja } from "./locales/ja.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", `${PLUGIN_UUID}.sdPlugin`);
const write = (rel: string, content: string) => {
	const file = join(root, rel);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, content);
};

// The plugin version comes from package.json (set by scripts/set-version.mjs for releases).
const version: string = JSON.parse(readFileSync(join(root, "..", "package.json"), "utf8")).version;

const actions: object[] = [];

function keyAction(id: string, name: string, tooltip: string, icon: IconName, label: string, accent: string, pi?: string) {
	write(`imgs/actions/${id}.svg`, renderIcon(icon, "#ffffff", 40));
	write(`imgs/keys/${id}.svg`, renderKey({ icon, label, accent }));
	actions.push({
		UUID: `${PLUGIN_UUID}.${id}`,
		Name: name,
		Tooltip: tooltip,
		Icon: `imgs/actions/${id}`,
		Controllers: ["Keypad"],
		SupportedInMultiActions: true,
		...(pi ? { PropertyInspectorPath: pi } : {}),
		States: [{ Image: `imgs/keys/${id}`, ShowTitle: false }],
	});
}

keyAction("status", "Status", "Shows solution and debug state; pressing it brings the IDE to the front, holding it shows all instances on the keys.", "code", "Status", COLORS.purple);
for (const k of KEYS) keyAction(k.id, k.name, k.tooltip, k.icon, k.name, k.accent);
keyAction("command", "VS Command", "Runs any command of Visual Studio or VS Code (e.g. Edit.GoToDefinition).", "terminal", "Command", COLORS.blue, "ui/command.html");

const debug = DIAL_PRESETS[0];
write("imgs/actions/dial.svg", renderIcon("dial", "#ffffff", 40));
write("imgs/keys/dial.svg", renderIcon("dial", "#ffffff", 144));
actions.push({
	UUID: `${PLUGIN_UUID}.dial`,
	Name: "VS Dial",
	Tooltip: "Dial with presets: debugging, navigation, errors, tabs, zoom or your own commands.",
	Icon: "imgs/actions/dial",
	Controllers: ["Encoder"],
	PropertyInspectorPath: "ui/dial.html",
	Encoder: {
		layout: "$A1",
		TriggerDescription: { Rotate: debug.describe.rotate, Push: debug.describe.push, Touch: debug.describe.touch },
	},
	States: [{ Image: "imgs/keys/dial" }],
});

// Instance switcher and debug overview.
keyAction(
	"instance",
	"VS Instance",
	"Shows a connected Visual Studio or VS Code window with folder and branch. Several of them number themselves (best placed in a folder). Pressing it brings the window to the front.",
	"instances",
	"Instance",
	COLORS.blue,
);
keyAction(
	"debug-location",
	"Debug: Location",
	"Method, line and file, or the exception, when the debugger stops. Pressing it jumps to the current statement in the IDE.",
	"location",
	"Location",
	COLORS.orange,
);
keyAction(
	"debug-var",
	"Debug: Variable",
	"Shows a variable (name, value, type); several number themselves. Variables of the current line come first (blue dot), changed values are orange. Pressing it copies the value.",
	"variable",
	"Variable",
	COLORS.orange,
);

// Full-area canvas for the dial touch strip (200x100 per dial).
write(
	"layouts/canvas.json",
	JSON.stringify({ $schema: "https://schemas.elgato.com/streamdeck/plugins/layout.json", id: "visualdeck-canvas", items: [{ key: "canvas", type: "pixmap", rect: [0, 0, 200, 100] }] }, null, "\t") + "\n",
);

function dialAction(id: string, name: string, tooltip: string, icon: IconName, describe: { Rotate: string; Push: string; Touch: string; LongTouch: string }) {
	write(`imgs/actions/${id}.svg`, renderIcon(icon, "#ffffff", 40));
	write(`imgs/keys/${id}.svg`, renderIcon(icon, "#ffffff", 144));
	actions.push({
		UUID: `${PLUGIN_UUID}.${id}`,
		Name: name,
		Tooltip: tooltip,
		Icon: `imgs/actions/${id}`,
		Controllers: ["Encoder"],
		Encoder: { layout: "layouts/canvas.json", TriggerDescription: describe },
		States: [{ Image: `imgs/keys/${id}` }],
	});
}

dialAction("instances-dial", "VS Instances (Dial)", "Rotate through all connected instances; press to bring the selected one to the front, hold to show all on the keys.", "instances", {
	Rotate: "Select instance",
	Push: "Bring to front (hold: overview)",
	Touch: "Bring to front",
	LongTouch: "Overview",
});
dialAction("debug-dial", "Debug Overview (Dial)", "Location and variables on the touch strip when the debugger stops; press to copy the value, hold to show everything on the keys.", "variable", {
	Rotate: "Browse variables",
	Push: "Copy value (hold: on keys)",
	Touch: "Go to location",
	LongTouch: "Show on keys",
});

// The plugin icon must be PNG (256 px and @2x 512 px) for packaging and the Marketplace.
const png = (svg: string, px: number) => new Resvg(svg, { fitTo: { mode: "width", value: px } }).render().asPng();
const pluginIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect width="256" height="256" rx="48" fill="#5c2d91"/><g transform="translate(48 48) scale(1.6)">${renderIcon("code", "#ffffff", 100).replace(/^<svg[^>]*>|<\/svg>$/g, "")}</g></svg>`;
write("imgs/plugin/icon.svg", pluginIcon);
const writeBin = (rel: string, data: Uint8Array) => {
	const file = join(root, rel);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, data);
};
writeBin("imgs/plugin/icon.png", png(pluginIcon, 256));
writeBin("imgs/plugin/icon@2x.png", png(pluginIcon, 512));
write("imgs/plugin/category.svg", renderIcon("code", "#ffffff", 28));

const manifest = {
	$schema: "https://schemas.elgato.com/streamdeck/plugins/manifest.json",
	UUID: PLUGIN_UUID,
	Name: "VisualDeck",
	Version: `${version}.0`,
	Author: "VisualDeck",
	Description: "Controls Visual Studio and VS Code (debugging, build, editor) through IDE extensions, without keyboard emulation. Includes an instance switcher and a debug overview.",
	URL: "https://github.com/remostirnimann/VisualDeck",
	Category: "VisualDeck",
	CategoryIcon: "imgs/plugin/category",
	Icon: "imgs/plugin/icon",
	CodePath: "bin/plugin.js",
	Nodejs: { Version: "24", Debug: "enabled" },
	SDKVersion: 2,
	Software: { MinimumVersion: "7.1" },
	OS: [{ Platform: "windows", MinimumVersion: "10" }],
	Actions: actions,
};
// Stream Deck runs bin/plugin.js with its own Node 24; mark it as ESM independent of the repo's package.json.
write("bin/package.json", JSON.stringify({ type: "module" }) + "\n");
write("manifest.json", JSON.stringify(manifest, null, "\t") + "\n");

// Only for languages that Stream Deck supports (it also knows ko, zh_CN and zh_TW).
// <language>.json next to the manifest translates it. Every action needs a tooltip; missing names stay English.
for (const [language, { description, actions: texts }] of Object.entries({ de, es, fr, ja })) {
	const translated = (actions as any[]).map(({ UUID, Encoder }) => {
		const text = texts[UUID.slice(PLUGIN_UUID.length + 1)];
		if (!text || (Encoder && !text.trigger)) throw new Error(`${language}: no translation for ${UUID}`);
		return [UUID, { Name: text.name, Tooltip: text.tooltip, ...(text.trigger ? { Encoder: { TriggerDescription: text.trigger } } : {}) }];
	});
	write(`${language}.json`, JSON.stringify({ Description: description, ...Object.fromEntries(translated) }, null, "\t") + "\n");
}
console.log(`manifest.json written with ${actions.length} actions`);
