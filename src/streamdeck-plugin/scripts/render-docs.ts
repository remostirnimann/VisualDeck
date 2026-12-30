// Renders the documentation images (docs/images/*.svg) with the real key renderers and sample data.
// Run with Node >= 22.18: node scripts/render-docs.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { COLORS, type DebugInfo, isEnabled, KEYS, MODE_COLOR, type VsSnapshot } from "../src/catalog.ts";
import { renderKey } from "../src/icons.ts";
import { renderDebugCanvas, renderInstanceCanvas, renderInstanceKey, renderLocationKey, renderStatusKey, renderVarKey } from "../src/panels.ts";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "docs", "images");
mkdirSync(out, { recursive: true });

// ---------------------------------------------------------------- sample data

const debugInfo: DebugInfo = {
	reason: "breakpoint",
	function: "OrderService.CalculateTotal",
	fullFunction: "Shop.Orders.OrderService.CalculateTotal",
	file: "OrderService.cs",
	line: 42,
	thread: "Main Thread",
	process: "Shop.Api.exe",
	vars: [
		{ name: "total", value: "195.00", type: "decimal", auto: true },
		{ name: "discount", value: "0.15", type: "decimal", auto: true },
		{ name: "customer", value: '"Contoso Ltd."', type: "string", auto: true },
		{ name: "items", value: "Count = 3", type: "List<OrderLine>", auto: false },
		{ name: "isPremium", value: "true", type: "bool", auto: false },
		{ name: "order", value: "{Shop.Orders.Order}", type: "Order", auto: false },
		{ name: "shipping", value: "null", type: "Address", auto: false },
	],
};

const list: VsSnapshot["list"] = [
	{ id: "1", app: "visualstudio", appName: "Visual Studio", folder: "Shop Checkout", solution: "Shop", repo: "shop", branch: "feature/SHOP-446-checkout", debug: "break", build: "succeeded", active: true },
	{ id: "2", app: "visualstudio", appName: "Visual Studio", folder: "Shop Main", solution: "Shop", repo: "shop", branch: "main", debug: "design", build: "idle", active: false },
	{ id: "3", app: "visualstudio", appName: "Visual Studio", folder: "Shop Bugfix", solution: "Shop", repo: "shop", branch: "bugfix/SHOP-512-invoice-rounding", debug: "run", build: "succeeded", active: false },
	{ id: "4", app: "vscode", appName: "VS Code", folder: "dev-tools", solution: "dev-tools", repo: "dev-tools", branch: "main", debug: "design", build: "failed", active: false },
];

const brk: VsSnapshot = {
	connected: true,
	debug: "break",
	build: "succeeded",
	solution: "Shop",
	configuration: "Debug|Any CPU",
	instances: list.length,
	id: "1",
	app: "visualstudio",
	repo: "contoso/shop",
	branch: "feature/checkout",
	list,
	debugInfo,
};

const exception: VsSnapshot = {
	...brk,
	debugInfo: {
		...debugInfo,
		reason: "unhandled",
		exception: { type: "InvalidOperationException", message: "Sequence contains no elements" },
	},
};

// ---------------------------------------------------------------- layout helpers

const KEY = 144;
const GAP = 24;
const PAD = 32;

interface Cell {
	svg?: string;
	caption?: string;
}

/** A device-like panel with a grid of keys and optional dial strips below. */
function panel(title: string, cols: number, cells: Cell[], dials: string[] = [], dialCaptions: string[] = []): string {
	const rows = Math.ceil(cells.length / cols);
	const caption = cells.some((c) => c.caption) ? 28 : 0;
	const gridW = cols * KEY + (cols - 1) * GAP;
	const dialW = dials.length * 200 + Math.max(0, dials.length - 1) * GAP;
	const width = Math.max(gridW, dialW) + PAD * 2;
	const headerH = 44;
	const gridH = rows * (KEY + caption) + (rows - 1) * GAP;
	const dialH = dials.length ? 100 + GAP + (dialCaptions.length ? 28 : 0) : 0;
	const height = headerH + gridH + dialH + PAD * 2;
	const parts = [
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
		`<rect width="${width}" height="${height}" rx="28" fill="#0b0b0e"/>`,
		`<rect x="1.5" y="1.5" width="${width - 3}" height="${height - 3}" rx="27" fill="none" stroke="#2a2a33" stroke-width="3"/>`,
		`<text x="${PAD}" y="${PAD + 22}" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600" fill="#cfcfd6">${title}</text>`,
	];
	const left = PAD + (width - PAD * 2 - gridW) / 2;
	cells.forEach((c, i) => {
		const x = left + (i % cols) * (KEY + GAP);
		const y = PAD + headerH + Math.floor(i / cols) * (KEY + caption + GAP);
		parts.push(`<clipPath id="k${i}"><rect x="${x}" y="${y}" width="${KEY}" height="${KEY}" rx="18"/></clipPath>`);
		parts.push(
			c.svg
				? `<g clip-path="url(#k${i})">${c.svg.replace("<svg ", `<svg x="${x}" y="${y}" `)}</g>`
				: `<rect x="${x}" y="${y}" width="${KEY}" height="${KEY}" rx="18" fill="#141418"/>`,
		);
		parts.push(`<rect x="${x}" y="${y}" width="${KEY}" height="${KEY}" rx="18" fill="none" stroke="#33333d" stroke-width="2"/>`);
		if (c.caption) {
			parts.push(`<text x="${x + KEY / 2}" y="${y + KEY + 21}" font-family="Segoe UI, Arial, sans-serif" font-size="15" fill="#8d8d99" text-anchor="middle">${c.caption}</text>`);
		}
	});
	const dialLeft = PAD + (width - PAD * 2 - dialW) / 2;
	const dialTop = PAD + headerH + gridH + GAP;
	dials.forEach((d, i) => {
		const x = dialLeft + i * (200 + GAP);
		parts.push(`<clipPath id="d${i}"><rect x="${x}" y="${dialTop}" width="200" height="100" rx="10"/></clipPath>`);
		parts.push(`<g clip-path="url(#d${i})">${d.replace("<svg ", `<svg x="${x}" y="${dialTop}" `)}</g>`);
		parts.push(`<rect x="${x}" y="${dialTop}" width="200" height="100" rx="10" fill="none" stroke="#33333d" stroke-width="2"/>`);
		if (dialCaptions[i]) {
			parts.push(`<text x="${x + 100}" y="${dialTop + 121}" font-family="Segoe UI, Arial, sans-serif" font-size="15" fill="#8d8d99" text-anchor="middle">${dialCaptions[i]}</text>`);
		}
	});
	parts.push(`</svg>`);
	return parts.join("");
}

const catalogKey = (id: string, s: VsSnapshot): string => {
	const def = KEYS.find((k) => k.id === id);
	if (!def) throw new Error(`unknown key ${id}`);
	const v = def.view(s);
	return renderKey({
		icon: v.icon,
		label: v.label,
		accent: def.accent,
		enabled: isEnabled(v, s),
		badge: v.badge,
		offline: !s.connected,
		bar: s.connected && s.debug !== "design" ? MODE_COLOR[s.debug] : undefined,
	});
};

const folder = (label: string, icon: "instances" | "variable") => renderKey({ icon, label, accent: COLORS.blue });

// ---------------------------------------------------------------- images

const write = (name: string, svg: string) => {
	writeFileSync(join(out, name), svg + "\n");
	console.log(`docs/images/${name}`);
};

// 1. Main page of a Stream Deck XL while stopped at a breakpoint.
const row1 = ["run", "step-into", "step-over", "step-out", "stop", "restart", "hot-reload"];
const row2 = ["breakpoint", "build", "rebuild", "format", "toggle-comment", "comment", "uncomment", "save-all"];
write(
	"deck-overview.svg",
	panel("Stream Deck XL – stopped at a breakpoint", 8, [
		{ svg: renderStatusKey(brk) },
		...row1.map((id) => ({ svg: catalogKey(id, brk) })),
		...row2.map((id) => ({ svg: catalogKey(id, brk) })),
		{ svg: folder("Instances", "instances") },
		{ svg: folder("Debug", "variable") },
		{ svg: renderLocationKey(brk) },
		{ svg: renderVarKey(debugInfo.vars[0], 0, true, false) },
		{ svg: renderVarKey(debugInfo.vars[1], 1, false, false) },
		{},
		{},
		{},
	]),
);

// 2. Instance switcher folder + dial.
write(
	"instances.svg",
	panel(
		"Instance switcher – press a key to bring that window to the front",
		5,
		[
			...list.map((inst, i) => ({ svg: renderInstanceKey(inst, i), caption: i === 0 ? "target (blue frame)" : inst.debug === "run" ? "running" : inst.build === "failed" ? "build failed" : "idle" })),
			{ svg: renderInstanceKey(undefined, 4), caption: "free slot" },
		],
		[renderInstanceCanvas(list, 0), renderInstanceCanvas(list, 2)],
		["Stream Deck+ dial: instance 1", "rotated to instance 3"],
	),
);

// 3. Debug overview folder + dial.
const changed = new Set(["total"]);
write(
	"debug.svg",
	panel(
		"Debug overview – location, auto variables and exceptions",
		5,
		[
			{ svg: renderLocationKey(brk), caption: "location" },
			{ svg: renderVarKey(debugInfo.vars[0], 0, true, false), caption: "changed value" },
			{ svg: renderVarKey(debugInfo.vars[1], 1, false, false), caption: "auto variable" },
			{ svg: renderVarKey(debugInfo.vars[2], 2, false, false), caption: "string" },
			{ svg: renderVarKey(debugInfo.vars[3], 3, false, false), caption: "local" },
			{ svg: renderLocationKey(exception), caption: "unhandled exception" },
			{ svg: renderVarKey(debugInfo.vars[4], 4, false, false) },
			{ svg: renderVarKey(debugInfo.vars[5], 5, false, false) },
			{ svg: renderVarKey(debugInfo.vars[6], 6, false, false) },
			{ svg: renderVarKey(undefined, 9, false, false), caption: "free slot" },
		],
		[renderDebugCanvas(brk, 0, changed), renderDebugCanvas(brk, 1, changed), renderDebugCanvas(exception, 0, changed)],
		["Stream Deck+ dial: location", "rotate through variables", "exception"],
	),
);
