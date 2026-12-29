import type { DebugInfo } from "./catalog.ts";

/** Remembers values from the previous break in the same method, to highlight changes (like VS does). */
export class ChangeTracker {
	private lastKey = "";
	private lastFunction?: string;
	private previous = new Map<string, string>();
	changed = new Set<string>();

	update(info: DebugInfo | undefined): void {
		if (!info) return;
		const key = JSON.stringify(info);
		if (key === this.lastKey) return;
		this.lastKey = key;
		const sameMethod = info.fullFunction === this.lastFunction;
		this.changed = new Set(sameMethod ? info.vars.filter((v) => this.previous.has(v.name) && this.previous.get(v.name) !== v.value).map((v) => v.name) : []);
		this.previous = new Map(info.vars.map((v) => [v.name, v.value]));
		this.lastFunction = info.fullFunction;
	}
}
