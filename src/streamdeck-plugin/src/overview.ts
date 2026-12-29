// Overviews: the visible VisualDeck keys of a device temporarily show the instances or the debug state.
import streamDeck, { type KeyAction } from "@elgato/streamdeck";
import { EventEmitter } from "node:events";
import type { ChangeTracker } from "./change-tracker.ts";
import type { VsSnapshot } from "./catalog.ts";
import { renderBlankKey, renderInstanceKey, renderLocationKey, renderOverviewBackKey, renderVarKey } from "./panels.ts";
import type { VsHub } from "./vs-hub.ts";

export type OverviewKind = "instances" | "debug";
/** What a key stands for while an overview is open. */
type Cell = { type: "instance"; slot: number; pid: number } | { type: "location" } | { type: "var"; slot: number } | { type: "back" } | { type: "blank" };
type KeyRef = { id: string; device: { id: string } };

/** The instance overview closes by itself; the debug overview stays until it is closed or debugging ends. */
const INSTANCES_OPEN_MS = 10_000;
/** A press at least this long counts as a long press. */
export const LONG_PRESS_MS = 500;

const isDebugging = (s: VsSnapshot) => s.connected && s.debug !== "design" && s.debug !== "offline";

export class Overview extends EventEmitter<{ change: [] }> {
	private readonly open = new Map<string, { kind: OverviewKind; timer?: NodeJS.Timeout }>();

	constructor(
		private readonly hub: VsHub,
		private readonly changes: ChangeTracker,
	) {
		super();
		this.setMaxListeners(0); // One listener per action class.
		hub.on("state", (s) => {
			for (const [device, { kind }] of [...this.open]) {
				if (kind === "debug" ? !isDebugging(s) : s.list.length === 0) this.close(device);
			}
		});
	}

	isOpen(deviceId: string): boolean {
		return this.open.has(deviceId);
	}

	/** Opens, switches or closes the overview; false if there is nothing to show or no key to show it on. */
	toggle(deviceId: string, kind: OverviewKind): boolean {
		if (this.open.get(deviceId)?.kind === kind) {
			this.close(deviceId);
			return true;
		}
		const s = this.hub.snapshot;
		const content = kind === "debug" ? isDebugging(s) : s.list.length > 0;
		if (!content || this.keys(deviceId).length === 0) return false;
		clearTimeout(this.open.get(deviceId)?.timer);
		const timer = kind === "instances" ? setTimeout(() => this.close(deviceId), INSTANCES_OPEN_MS) : undefined;
		this.open.set(deviceId, { kind, timer });
		this.emit("change");
		return true;
	}

	close(deviceId: string): void {
		const entry = this.open.get(deviceId);
		if (!entry) return;
		clearTimeout(entry.timer);
		this.open.delete(deviceId);
		this.emit("change");
	}

	cell(action: KeyRef): Cell {
		const s = this.hub.snapshot;
		const keys = this.keys(action.device.id);
		const slot = keys.findIndex((a) => a.id === action.id);
		if (this.open.get(action.device.id)?.kind === "debug") {
			// Location first, "back" always last, variables in between.
			if (slot === keys.length - 1) return { type: "back" };
			if (slot === 0) return { type: "location" };
			return s.debugInfo?.vars[slot - 1] ? { type: "var", slot: slot - 1 } : { type: "blank" };
		}
		if (s.list[slot]) return { type: "instance", slot, pid: s.list[slot].pid };
		return { type: slot === s.list.length ? "back" : "blank" };
	}

	render(action: KeyRef): string {
		const s = this.hub.snapshot;
		const cell = this.cell(action);
		switch (cell.type) {
			case "instance":
				return renderInstanceKey(s.list[cell.slot], cell.slot);
			case "location":
				return renderLocationKey(s);
			case "var": {
				const v = s.debugInfo!.vars[cell.slot];
				return renderVarKey(v, cell.slot, this.changes.changed.has(v.name), s.debug === "run");
			}
			case "back":
				return renderOverviewBackKey();
			case "blank":
				return renderBlankKey();
		}
	}

	/** Visible VisualDeck keys of a device from top left to bottom right. Keys in multi actions have no position. */
	private keys(deviceId: string): KeyAction<any>[] {
		return [...streamDeck.actions]
			.filter((a): a is KeyAction<any> => a.isKey() && a.device.id === deviceId && !!a.coordinates)
			.sort((a, b) => a.coordinates!.row - b.coordinates!.row || a.coordinates!.column - b.coordinates!.column);
	}
}
