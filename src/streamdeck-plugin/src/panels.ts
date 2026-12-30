// Rendering for the instance switcher and the debug overview (keys: 144x144, dial canvas: 200x100).
import { buildLabel, COLORS, type DebugInfo, type DebugVar, type InstanceInfo, MODE_COLOR, modeLabel, VISUAL_STUDIO, type VsSnapshot } from "./catalog.ts";
import { t } from "./i18n.ts";
import { GLYPHS } from "./icons.ts";

const FONT = `font-family="Segoe UI, Arial, Yu Gothic UI, Meiryo, sans-serif"`;
const BG = "#17171c";
const TEXT = "#ececec";
const DIM = "#9a9a9a";
const CHANGED = "#ff8a65";

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const truncate = (s: string | undefined, n: number) => (!s ? "" : s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Splits text into at most `lines` lines of `width` characters (hard wrap, values rarely have spaces). */
function wrap(text: string, width: number, lines: number): string[] {
	const out: string[] = [];
	let rest = text.replace(/\s+/g, " ");
	while (rest.length > 0 && out.length < lines) {
		out.push(rest.slice(0, width));
		rest = rest.slice(width);
	}
	if (rest.length > 0 && out.length > 0) out[out.length - 1] = out[out.length - 1].slice(0, width - 1) + "…";
	return out;
}

/** Like wrap(), but breaks after spaces and - _ . / where possible. */
function wrapWords(value: string, width: number, lines: number): string[] {
	const out: string[] = [];
	let rest = value.trim();
	while (rest.length > width && out.length < lines - 1) {
		const cut = Math.max(...[" ", "-", "_", ".", "/"].map((c) => rest.lastIndexOf(c, width - 1))) + 1 || width;
		out.push(rest.slice(0, cut).trim());
		rest = rest.slice(cut).trim();
	}
	out.push(truncate(rest, width));
	return out;
}

const text = (x: number, y: number, size: number, color: string, value: string, opts = "") =>
	`<text x="${x}" y="${y}" ${FONT} font-size="${size}" fill="${color}" ${opts}>${esc(value)}</text>`;
const center = (y: number, size: number, color: string, value: string, weight = 400) =>
	text(72, y, size, color, value, `font-weight="${weight}" text-anchor="middle"`);

/** Small git branch symbol at (x, y) = top left, 14 px. */
const branchIcon = (x: number, y: number, color: string) =>
	`<g transform="translate(${x} ${y})" fill="none" stroke="${color}" stroke-width="2"><circle cx="3" cy="3" r="2.2"/><circle cx="3" cy="13" r="2.2"/><circle cx="11" cy="5" r="2.2"/><path d="M3 5.2 V10.8 M11 7.2 C11 10 3 9 3 10.8"/></g>`;

function key(body: string, opts: { bar?: string; border?: string; opacity?: number } = {}): string {
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">`,
		`<rect width="144" height="144" fill="${BG}"/>`,
		opts.bar ? `<rect width="144" height="8" fill="${opts.bar}"/>` : "",
		`<g opacity="${opts.opacity ?? 1}">${body}</g>`,
		opts.border ? `<rect x="3" y="3" width="138" height="138" rx="10" fill="none" stroke="${opts.border}" stroke-width="6"/>` : "",
		`</svg>`,
	].join("");
}

const fit = (s: string, small: number, big: number, limit: number) => (s.length > limit ? small : big);

// ---------------------------------------------------------------- status

const nothingOpen = (app?: string) => (app === VISUAL_STUDIO ? t("noSolution") : t("noFolder"));

/** Status key: connected solution, debug state and build result. */
export function renderStatusKey(s: VsSnapshot): string {
	const title = !s.connected ? t("noIde") : s.solution ? truncate(s.solution, 12) : nothingOpen(s.app);
	const line2 = s.connected ? modeLabel(s.debug) : t("notConnected");
	const line3 = s.connected ? truncate(buildLabel(s.build) || s.configuration?.split("|")[0] || "", 13) : "";
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">`,
		`<rect width="144" height="144" fill="#17171c"/>`,
		`<rect width="144" height="10" fill="${MODE_COLOR[s.debug]}"/>`,
		`<g transform="translate(52 22) scale(0.4)">${GLYPHS.code.replaceAll('stroke="C"', `stroke="${s.connected ? COLORS.purple : "#8a8a8a"}"`)}</g>`,
		`<text x="72" y="88" ${FONT} font-size="${fit(title, 16, 19, 12)}" font-weight="700" fill="#ececec" text-anchor="middle">${esc(title)}</text>`,
		`<text x="72" y="112" ${FONT} font-size="17" fill="#bdbdbd" text-anchor="middle">${esc(line2)}</text>`,
		`<text x="72" y="134" ${FONT} font-size="15" fill="#8f8f8f" text-anchor="middle">${esc(line3)}</text>`,
		`</svg>`,
	].join("");
}

// ---------------------------------------------------------------- instances

/** The working folder is the title: solution and remote are identical for several clones of one repository. */
function instanceNames(inst: InstanceInfo): { name: string; sub: string } {
	const name = inst.folder ?? inst.solution ?? nothingOpen(inst.app);
	const sub = (inst.folder ? inst.solution : inst.repo) ?? "";
	// Visual Studio is the usual case, other IDEs are named.
	const parts = [inst.app === VISUAL_STUDIO ? "" : inst.appName, sub.toLowerCase() === name.toLowerCase() ? "" : sub];
	return { name, sub: parts.filter(Boolean).join(" · ") };
}

const BRANCH_COLOR = "#cdb4f5";
/** Gitflow prefixes are shown as a colour instead of text. */
const GITFLOW: [prefix: RegExp, color: string][] = [
	[/^(feature|feat)\//i, "#6fd68b"],
	[/^(bugfix|fix)\//i, "#ffb454"],
	[/^hotfix\//i, "#ff7b72"],
	[/^release\//i, "#6cb6ff"],
	[/^support\//i, "#5fd4d0"],
];

/** "feature/ABC-123-dark-mode" -> "ABC-123-dark-mode" in the feature colour; other prefixes are kept. */
function branchStyle(branch: string): { label: string; color: string } {
	for (const [prefix, color] of GITFLOW) {
		if (prefix.test(branch)) return { label: branch.replace(prefix, ""), color };
	}
	return { label: branch, color: BRANCH_COLOR };
}

export function renderInstanceKey(inst: InstanceInfo | undefined, slot: number): string {
	if (!inst) {
		return key(center(66, 34, "#3a3a44", String(slot + 1), 700) + center(104, 15, "#55555f", t("free")));
	}
	const { name, sub } = instanceNames(inst);
	const bar = inst.debug === "design" ? "#3b3b46" : MODE_COLOR[inst.debug];
	// Up to two lines each for folder and branch: their ends are what tells clones apart.
	const title = wrapWords(name, 12, 2);
	const parts = title.map((l, i) => center((title.length > 1 ? 30 : 40) + i * 21, fit(l, 17, 20, 10), TEXT, l, 700));
	if (sub) parts.push(center(70, 14, DIM, truncate(sub, 17)));
	if (inst.branch) {
		const { label, color } = branchStyle(inst.branch);
		const lines = wrapWords(label, 15, 2);
		const w = Math.max(...lines.map((l) => l.length)) * 7.4 + 17;
		const x = Math.max(6, 72 - w / 2);
		parts.push(branchIcon(x, 80, color), ...lines.map((l, i) => text(x + 17, 92 + i * 17, 14, color, l)));
	}
	const status = inst.active ? t("target") : inst.debug === "design" ? "" : modeLabel(inst.debug);
	if (status) parts.push(center(130, 14, inst.active ? COLORS.blue : bar, status, 700));
	return key(parts.join(""), { bar, border: inst.active ? COLORS.blue : undefined });
}

/** Overview: closes it. */
export function renderOverviewBackKey(): string {
	return key(
		`<path d="M88 40 L56 66 L88 92" fill="none" stroke="${TEXT}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>` +
			center(124, 18, DIM, t("back")),
	);
}

/** Overview: key without an instance. */
export const renderBlankKey = (): string => key("");

export function renderInstanceCanvas(list: InstanceInfo[], index: number): string {
	const parts: string[] = [];
	if (list.length === 0) {
		parts.push(canvasText(100, 56, 15, DIM, t("noIdeConnected"), "middle"));
	} else {
		const inst = list[index];
		const { name, sub } = instanceNames(inst);
		const color = inst.debug === "design" ? "#3b3b46" : MODE_COLOR[inst.debug];
		parts.push(
			`<rect width="200" height="6" fill="${color}"/>`,
			canvasText(8, 22, 12, DIM, t("instance", index + 1, list.length)),
			inst.active ? canvasText(192, 22, 12, COLORS.blue, t("target"), "end", 700) : "",
			canvasText(8, 48, name.length > 18 ? 14 : fit(name, 16, 19, 14), TEXT, truncate(name, 22), "start", 700),
			canvasText(8, 70, 13, DIM, truncate(sub, 26)),
		);
		if (inst.branch) {
			const { label, color } = branchStyle(inst.branch);
			parts.push(branchIcon(8, 80, color), canvasText(26, 92, 13, color, truncate(label, 24)));
		}
		if (list.length > 1) parts.push(`<path d="M192 50 l-6 -6 M192 50 l-6 6" stroke="${DIM}" stroke-width="2"/>`);
	}
	return canvas(parts.join(""));
}

// ---------------------------------------------------------------- debug

function splitFunction(fn: string | undefined): { cls: string; method: string } {
	if (!fn) return { cls: "", method: "" };
	const i = fn.lastIndexOf(".");
	return i < 0 ? { cls: "", method: fn } : { cls: fn.slice(0, i), method: fn.slice(i + 1) };
}

export function renderLocationKey(s: VsSnapshot): string {
	const info = s.debugInfo;
	if (!s.connected || !info || s.debug === "design") {
		return key(
			`<g transform="translate(46 26) scale(0.52)"><path d="M12 38 H52 V20 L88 50 L52 80 V62 H12 Z" fill="#55555f"/></g>` +
				center(104, 16, "#77777f", s.connected ? t("notStopped") : t("offline")),
		);
	}
	const stale = s.debug === "run";
	if (info.exception) {
		const msg = wrap(info.exception.message ?? "", 15, 3);
		return key(
			center(32, 14, COLORS.red, info.reason === "unhandled" ? "UNHANDLED" : "EXCEPTION", 700) +
				center(56, fit(info.exception.type ?? "", 14, 17, 13), TEXT, truncate(info.exception.type, 16), 700) +
				msg.map((l, i) => center(80 + i * 19, 14, DIM, l)).join(""),
			{ bar: COLORS.red, opacity: stale ? 0.45 : 1 },
		);
	}
	const { cls, method } = splitFunction(info.function);
	return key(
		center(34, 13, DIM, truncate(cls, 18)) +
			center(60, fit(method, 15, 19, 11), TEXT, truncate(method, 15), 700) +
			center(92, 22, COLORS.orange, info.line ? t("line", info.line) : "—", 700) +
			center(120, 13, DIM, truncate(info.file ?? "", 18)),
		{ bar: COLORS.orange, opacity: stale ? 0.45 : 1 },
	);
}

function valueColor(v: string): string {
	if (/^".*"$|^'.*'$/.test(v)) return "#e5a07b"; // string / char
	if (/^-?\d/.test(v)) return "#b5cea8"; // number
	if (v === "true" || v === "false" || v === "null") return "#7fb6ff";
	return TEXT;
}

export function renderVarKey(v: DebugVar | undefined, slot: number, changed: boolean, stale: boolean): string {
	if (!v) return key(center(70, 15, "#55555f", t("variable", slot + 1)) + center(92, 13, "#44444c", "—"));
	// Short values big on one line, longer ones smaller on up to 4 lines.
	const value = v.value ?? "";
	const short = value.length <= 12;
	const lines = short ? [value] : wrap(value, 16, 4);
	const size = short ? 20 : 15;
	const top = short ? 82 : 60;
	return key(
		(v.auto ? `<circle cx="128" cy="20" r="5" fill="${COLORS.blue}"/>` : "") +
			center(30, fit(v.name, 14, 18, 10), changed ? CHANGED : TEXT, truncate(v.name, 13), 700) +
			lines.map((l, i) => center(top + i * 18, size, valueColor(value), l)).join("") +
			center(134, 12, "#7a7a84", truncate(v.type ?? "", 20)),
		{ bar: changed ? CHANGED : undefined, opacity: stale ? 0.45 : 1 },
	);
}

/** Dial canvas: index 0 = location, 1..n = variables. */
export function renderDebugCanvas(s: VsSnapshot, index: number, changed: Set<string>): string {
	const info = s.debugInfo;
	if (!s.connected || !info || s.debug === "design") {
		return canvas(canvasText(100, 56, 15, DIM, s.connected ? t("debuggerNotStopped") : t("offline"), "middle"));
	}
	const total = info.vars.length;
	const stale = s.debug === "run" ? ` opacity="0.45"` : "";
	if (index === 0) {
		const ex = info.exception;
		return canvas(
			`<g${stale}><rect width="200" height="6" fill="${ex ? COLORS.red : COLORS.orange}"/>` +
				canvasText(8, 22, 12, DIM, t("variables", total)) +
				(ex
					? canvasText(8, 46, 15, COLORS.red, truncate(ex.type, 22), "start", 700) +
						canvasText(8, 68, 12, TEXT, truncate(ex.message, 30)) +
						canvasText(8, 90, 12, DIM, `${truncate(info.function, 20)} : ${info.line}`)
					: canvasText(8, 48, 17, TEXT, truncate(info.function, 20), "start", 700) +
						canvasText(8, 72, 15, COLORS.orange, t("line", info.line), "start", 700) +
						canvasText(8, 92, 12, DIM, truncate(`${info.file ?? ""} · ${info.thread ?? ""}`, 30))) +
				`</g>`,
		);
	}
	const v = info.vars[index - 1];
	const lines = wrap(v.value ?? "", 22, 2);
	return canvas(
		`<g${stale}>` +
			canvasText(8, 20, 12, DIM, `${index}/${total}${v.auto ? " · auto" : ""}`) +
			canvasText(192, 20, 12, "#7a7a84", truncate(v.type ?? "", 18), "end") +
			canvasText(8, 44, 17, changed.has(v.name) ? CHANGED : TEXT, truncate(v.name, 20), "start", 700) +
			lines.map((l, i) => canvasText(8, 70 + i * 20, 16, valueColor(v.value), l)).join("") +
			`</g>`,
	);
}

function canvasText(x: number, y: number, size: number, color: string, value: string, anchor = "start", weight = 400): string {
	return `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${esc(value)}</text>`;
}

function canvas(body: string): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100"><rect width="200" height="100" fill="#000"/>${body}</svg>`;
}
