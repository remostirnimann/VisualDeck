import * as vscode from "vscode";

export type BuildState = "idle" | "building" | "succeeded" | "failed";

/** Build state from the tasks of the "build" group. */
export class BuildTracker {
	state: BuildState = "idle";
	private readonly running = new Set<vscode.TaskExecution>();
	private failed = false;
	private cancelled = false;

	constructor(private readonly onState: () => void) {}

	register(): vscode.Disposable[] {
		return [
			vscode.tasks.onDidStartTaskProcess(({ execution }) => {
				// Watch tasks never finish, so they say nothing about a build.
				if (execution.task.group?.id !== vscode.TaskGroup.Build.id || execution.task.isBackground) return;
				if (this.running.size === 0) this.failed = this.cancelled = false;
				this.running.add(execution);
				this.set("building");
			}),
			vscode.tasks.onDidEndTaskProcess(({ execution, exitCode }) => {
				if (!this.running.delete(execution)) return;
				if (exitCode === undefined) this.cancelled = true;
				else if (exitCode !== 0) this.failed = true;
				if (this.running.size === 0) this.set(this.cancelled ? "idle" : this.failed ? "failed" : "succeeded");
			}),
		];
	}

	cancel(): void {
		this.cancelled = true;
		for (const e of this.running) e.terminate();
	}

	private set(state: BuildState): void {
		this.state = state;
		this.onState();
	}
}
