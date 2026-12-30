import net from "node:net";

const RETRY_MS = 3000;
const WELCOME_TIMEOUT_MS = 3000;

/**
 * Keeps a connection to the VisualDeck Stream Deck plugin and reconnects automatically.
 * Messages are newline-delimited JSON objects.
 */
export class DeckConnection {
	private socket?: net.Socket;
	private ready = false;
	private retry?: NodeJS.Timeout;
	private stopped = true;
	private port = 0;

	constructor(
		private readonly onConnected: () => void,
		private readonly onMessage: (msg: any) => void,
	) {}

	start(port: number): void {
		this.stop();
		this.stopped = false;
		this.port = port;
		this.connect();
	}

	stop(): void {
		this.stopped = true;
		clearTimeout(this.retry);
		this.socket?.destroy();
		this.socket = undefined;
		this.ready = false;
	}

	send(msg: object): void {
		if (this.ready) this.socket?.write(JSON.stringify(msg) + "\n");
	}

	private connect(): void {
		const socket = net.connect(this.port, "127.0.0.1");
		this.socket = socket;
		this.ready = false;
		socket.setEncoding("utf8");
		socket.setNoDelay(true);

		// Only talk to the VisualDeck plugin, which greets with {"type":"welcome","app":"visualdeck"}.
		const timeout = setTimeout(() => socket.destroy(), WELCOME_TIMEOUT_MS);
		let buffer = "";
		socket.on("data", (chunk: string) => {
			buffer += chunk;
			let end: number;
			while (!socket.destroyed && (end = buffer.indexOf("\n")) >= 0) {
				const line = buffer.slice(0, end).trim();
				buffer = buffer.slice(end + 1);
				const msg = parse(line);
				if (this.ready) {
					if (msg) this.onMessage(msg);
				} else if (msg?.type === "welcome" && msg.app === "visualdeck") {
					clearTimeout(timeout);
					this.ready = true;
					this.onConnected();
				} else {
					socket.destroy();
				}
			}
		});
		socket.on("error", () => undefined); // "close" follows
		socket.on("close", () => {
			clearTimeout(timeout);
			if (this.socket !== socket) return;
			this.ready = false;
			if (!this.stopped) this.retry = setTimeout(() => this.connect(), RETRY_MS);
		});
	}
}

function parse(line: string): any {
	try {
		return JSON.parse(line);
	} catch {
		return undefined;
	}
}
