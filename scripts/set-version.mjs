// Sets the version of the IDE extensions and the Stream Deck plugin in one go.
//   node scripts/set-version.mjs 1.2.3
import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2]?.replace(/^v/, "");
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) {
	console.error("usage: node scripts/set-version.mjs <major.minor.patch>");
	process.exit(1);
}

function update(file, pattern, replacement) {
	const text = readFileSync(file, "utf8");
	if (!pattern.test(text)) throw new Error(`version not found in ${file}`);
	writeFileSync(file, text.replace(pattern, replacement));
	console.log(`${file}: ${version}`);
}

update("src/VisualDeck.VisualStudio/VisualDeck.VisualStudio.csproj", /<Version>[^<]*<\/Version>/, `<Version>${version}</Version>`);
update("src/VisualDeck.VisualStudio/source.extension.vsixmanifest", /(<Identity [^>]*Version=")[^"]*(")/, `$1${version}$2`);
update("src/vscode-extension/package.json", /("version":\s*")[^"]*(")/, `$1${version}$2`);
update("src/streamdeck-plugin/package.json", /("version":\s*")[^"]*(")/, `$1${version}$2`);
