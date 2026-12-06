// Glyphs are drawn on a 100x100 canvas. `C` is replaced by the colour.
// This file has no imports so the asset script can load it directly with Node.

const S = (d: string, w = 8) =>
	`<path d="${d}" fill="none" stroke="C" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d: string) => `<path d="${d}" fill="C"/>`;

const DOT_BOTTOM = `<circle cx="50" cy="82" r="9" fill="C"/>`;

export const GLYPHS = {
	play: F("M30 16 L84 50 L30 84 Z"),
	playOutline: S("M32 20 L80 50 L32 80 Z", 7),
	pause: `<rect x="24" y="18" width="18" height="64" rx="4" fill="C"/><rect x="58" y="18" width="18" height="64" rx="4" fill="C"/>`,
	stop: `<rect x="22" y="22" width="56" height="56" rx="7" fill="C"/>`,
	restart: S("M69.8 32.2 A28 28 0 1 0 77 59.2", 9) + F("M80 42 L74 18 L56 37 Z"),
	stepInto: S("M50 12 V50", 9) + F("M50 64 L35 44 L65 44 Z") + DOT_BOTTOM,
	stepOver: S("M22 62 A28 28 0 0 1 78 62", 9) + F("M78 76 L65 56 L91 56 Z") + DOT_BOTTOM,
	stepOut: S("M50 66 V30", 9) + F("M50 12 L35 33 L65 33 Z") + DOT_BOTTOM,
	breakpoint: `<circle cx="50" cy="50" r="28" fill="C"/>`,
	build: S("M50 12 L84 29 L84 71 L50 88 L16 71 L16 29 Z M16 29 L50 46 L84 29 M50 46 V88", 7),
	rebuild:
		S("M50 12 L84 29 L84 71 L50 88 L16 71 L16 29 Z M16 29 L50 46 L84 29 M50 46 V88", 7) +
		`<path d="M16 29 L50 46 L50 88 L16 71 Z" fill="C" opacity="0.45"/>`,
	cancel: S("M28 28 L72 72 M72 28 L28 72", 11),
	format: S("M16 22 H84 M34 40 H84 M34 58 H72 M16 76 H84", 8),
	comment: S("M42 18 L24 82 M70 18 L52 82", 10),
	commentAdd: S("M36 30 L22 82 M60 30 L46 82", 9) + S("M80 14 V38 M68 26 H92", 7),
	commentRemove: S("M36 30 L22 82 M60 30 L46 82", 9) + S("M68 26 H92", 7),
	save:
		S("M18 18 H68 L82 32 V82 H18 Z", 7) +
		`<rect x="32" y="18" width="30" height="20" fill="C"/>` +
		S("M32 82 V58 H68 V82", 6),
	terminal: S("M18 28 L40 50 L18 72", 9) + S("M48 74 H82", 9),
	code: S("M36 24 L12 50 L36 76 M64 24 L88 50 L64 76", 9),
	navigate: S("M40 26 L16 50 L40 74 M60 26 L84 50 L60 74", 9),
	errors: S("M50 12 L90 84 H10 Z", 7) + S("M50 38 V58", 9) + `<circle cx="50" cy="71" r="5" fill="C"/>`,
	tabs: S("M14 34 H62 V84 H14 Z", 7) + S("M30 34 V18 H86 V68 H62", 7),
	zoom: S("M42 16 A26 26 0 1 1 41.9 16 Z M61 61 L86 86", 9),
	dial: S("M50 14 A36 36 0 1 1 49.9 14 Z", 7) + S("M50 50 L50 24", 9),
	activate: S("M14 22 H86 V78 H14 Z M14 36 H86", 7),
	instances: S("M10 40 H56 V84 H10 Z M10 52 H56", 6) + S("M28 30 V16 H90 V62 H66 M28 28 H90", 6),
	location: F("M12 38 H52 V20 L88 50 L52 80 V62 H12 Z"),
	variable:
		S("M36 16 C22 16 30 42 18 50 C30 58 22 84 36 84 M64 16 C78 16 70 42 82 50 C70 58 78 84 64 84", 7) +
		S("M42 38 L58 62 M58 38 L42 62", 7),
} as const;

export type IconName = keyof typeof GLYPHS;

export function glyph(name: IconName, color: string): string {
	return GLYPHS[name].replaceAll('fill="C"', `fill="${color}"`).replaceAll('stroke="C"', `stroke="${color}"`);
}

export interface KeyImage {
	icon: IconName;
	label: string;
	accent: string;
	enabled?: boolean;
	/** Small status dot in the top right corner. */
	badge?: string;
	/** Thin bar at the top, e.g. to show the debug state. */
	bar?: string;
	offline?: boolean;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Renders a 144x144 key image. */
export function renderKey(img: KeyImage): string {
	const enabled = img.enabled !== false && !img.offline;
	const color = img.offline ? "#8a8a8a" : img.accent;
	const label = img.label;
	const size = label.length > 12 ? 17 : label.length > 9 ? 20 : 24;
	const parts = [
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">`,
		`<rect width="144" height="144" fill="#17171c"/>`,
		img.bar ? `<rect width="144" height="7" fill="${img.bar}"/>` : "",
		`<g opacity="${enabled ? 1 : 0.28}">`,
		`<g transform="translate(38 20) scale(0.68)">${glyph(img.icon, color)}</g>`,
		`<text x="72" y="126" font-family="Segoe UI, Arial, sans-serif" font-size="${size}" font-weight="600" fill="#ececec" text-anchor="middle">${esc(label)}</text>`,
		`</g>`,
		img.badge ? `<circle cx="126" cy="22" r="9" fill="${img.badge}" stroke="#17171c" stroke-width="3"/>` : "",
		img.offline ? `<circle cx="126" cy="22" r="8" fill="none" stroke="#8a8a8a" stroke-width="3"/>` : "",
		`</svg>`,
	];
	return parts.join("");
}

/** Renders a monochrome icon (used in the action list and on the touch strip). */
export function renderIcon(name: IconName, color = "#ffffff", px = 72): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 100 100">${glyph(name, color)}</svg>`;
}

export function svgDataUrl(svg: string): string {
	return "data:image/svg+xml;base64," + Buffer.from(svg, "utf8").toString("base64");
}
