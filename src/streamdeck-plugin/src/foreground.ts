// Windows only lets the program the user is working with change the foreground window. IDEs without access to the
// Windows API (e.g. VS Code) could therefore only flash in the taskbar, so the plugin passes them the permission.
type Logger = { warn(...a: unknown[]): void };

const ANY_PROCESS = 0xffffffff;
let allow: Promise<() => void> | undefined;

async function load(): Promise<() => void> {
	// Loaded on demand: without this native module everything else keeps working.
	const { default: koffi } = await import("koffi");
	const user32 = koffi.load("user32.dll");
	const GetForegroundWindow = user32.func("void* __stdcall GetForegroundWindow()");
	const GetWindowThreadProcessId = user32.func("uint32 __stdcall GetWindowThreadProcessId(void* window, void* pid)");
	const AttachThreadInput = user32.func("bool __stdcall AttachThreadInput(uint32 from, uint32 to, bool attach)");
	const AllowSetForegroundWindow = user32.func("bool __stdcall AllowSetForegroundWindow(uint32 pid)");
	const GetCurrentThreadId = koffi.load("kernel32.dll").func("uint32 __stdcall GetCurrentThreadId()");
	return () => {
		// Sharing the input state of the foreground window gives this process the right that it passes on.
		const self = GetCurrentThreadId();
		const other = GetWindowThreadProcessId(GetForegroundWindow(), null);
		const attached = other !== 0 && AttachThreadInput(self, other, true);
		try {
			AllowSetForegroundWindow(ANY_PROCESS);
		} finally {
			if (attached) AttachThreadInput(self, other, false);
		}
	};
}

/** Allows the IDE to bring its window to the front. The permission ends with the next user input. */
export async function allowForeground(log: Logger): Promise<void> {
	if (process.platform !== "win32") return;
	try {
		(await (allow ??= load()))();
	} catch (e) {
		log.warn(`Cannot pass on the foreground permission: ${e}`);
	}
}
