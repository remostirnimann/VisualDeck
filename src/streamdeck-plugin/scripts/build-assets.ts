// Generates manifest.json and static images from src/catalog.ts.
// Run with Node >= 22.18 (native TypeScript type stripping): node scripts/build-assets.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { COLORS, DIAL_PRESETS, KEYS, PLUGIN_UUID } from "../src/catalog.ts";
import { type IconName, renderIcon, renderKey } from "../src/icons.ts";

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

keyAction("status", "Status", "Zeigt Projektmappe und Debug-Zustand; Drücken holt Visual Studio in den Vordergrund, langes Drücken zeigt alle Instanzen auf den Tasten.", "code", "Status", COLORS.purple);
for (const k of KEYS) keyAction(k.id, k.name, k.tooltip, k.icon, k.name, k.accent);
keyAction("command", "VS Command", "Führt einen beliebigen Visual-Studio-Befehl aus (z. B. Edit.GoToDefinition).", "terminal", "Command", COLORS.blue, "ui/command.html");

const debug = DIAL_PRESETS[0];
write("imgs/actions/dial.svg", renderIcon("dial", "#ffffff", 40));
write("imgs/keys/dial.svg", renderIcon("dial", "#ffffff", 144));
actions.push({
	UUID: `${PLUGIN_UUID}.dial`,
	Name: "VS Dial",
	Tooltip: "Drehregler mit Vorlagen: Debug, Navigation, Fehler, Tabs, Zoom oder eigene Befehle.",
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
	"VS Instanz",
	"Zeigt eine verbundene VS-Instanz mit Repository und Branch. Mehrere davon nummerieren sich selbst (am besten in einem Ordner). Drücken holt die Instanz in den Vordergrund.",
	"instances",
	"Instanz",
	COLORS.blue,
);
keyAction(
	"debug-location",
	"Debug: Position",
	"Methode, Zeile und Datei bzw. Exception beim Anhalten. Drücken springt in VS zur aktuellen Anweisung.",
	"location",
	"Position",
	COLORS.orange,
);
keyAction(
	"debug-var",
	"Debug: Variable",
	"Zeigt eine Variable (Name, Wert, Typ); mehrere nummerieren sich selbst. Zuerst die Variablen der aktuellen Zeile (blauer Punkt), geänderte Werte orange. Drücken kopiert den Wert.",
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

dialAction("instances-dial", "VS Instanzen (Dial)", "Durch alle verbundenen VS-Instanzen drehen; Drücken holt die gewählte nach vorne, langes Drücken zeigt alle auf den Tasten.", "instances", {
	Rotate: "Instanz wählen",
	Push: "In den Vordergrund (lang: Übersicht)",
	Touch: "In den Vordergrund",
	LongTouch: "Übersicht",
});
dialAction("debug-dial", "Debug-Übersicht (Dial)", "Position und Variablen beim Anhalten auf dem Touch-Display; Drücken kopiert den Wert, langes Drücken zeigt alles auf den Tasten.", "variable", {
	Rotate: "Variablen durchblättern",
	Push: "Wert kopieren (lang: auf Tasten)",
	Touch: "Zur Position",
	LongTouch: "Auf Tasten zeigen",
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
	Description: "Controls Visual Studio (debugging, build, editor) through a Visual Studio extension, without keyboard emulation. Includes an instance switcher and a debug overview.",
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
console.log(`manifest.json written with ${actions.length} actions`);
