import { en, locales, type Texts } from "./locales.ts";

export type TextId = keyof Texts;

/** Stream Deck cannot be set to these languages, so Windows decides (primary language ids of the Windows API). */
const WINDOWS_ONLY: Record<number, string> = { 0x10: "it", 0x13: "nl", 0x15: "pl", 0x16: "pt", 0x1f: "tr" };

let language = "en";
let texts: Texts = en;

export const currentLanguage = (): string => language;

/** Unknown languages use English. */
export function setLanguage(code: string): void {
	language = code in locales ? code : "en";
	texts = locales[language];
}

/** The language of the Stream Deck software; if that is English, a language that only Windows knows. */
export async function detectLanguage(streamDeckLanguage: string): Promise<string> {
	if (streamDeckLanguage !== "en" || process.platform !== "win32") return streamDeckLanguage;
	try {
		const { default: koffi } = await import("koffi");
		const id: number = koffi.load("kernel32.dll").func("uint16 __stdcall GetUserDefaultUILanguage()")();
		return WINDOWS_ONLY[id & 0x3ff] ?? "en";
	} catch {
		return "en";
	}
}

export const t = (id: TextId, ...values: (string | number)[]): string => texts[id].replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)]));
