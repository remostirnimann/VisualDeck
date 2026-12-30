import * as vscode from "vscode";

export interface GitInfo {
	/** Working folder of the clone or worktree. */
	root: vscode.Uri;
	repo?: string;
	branch?: string;
}

const read = async (uri: vscode.Uri): Promise<string | undefined> => {
	try {
		return new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
	} catch {
		return undefined;
	}
};
const isFolder = async (uri: vscode.Uri): Promise<boolean> => {
	try {
		return ((await vscode.workspace.fs.stat(uri)).type & vscode.FileType.Directory) !== 0;
	} catch {
		return false;
	}
};
const isAbsolute = (path: string) => /^([a-z]:)?[\\/]/i.test(path);
/** Resolves a path written by Git; works for remote folders too. */
const resolve = (base: vscode.Uri, path: string): vscode.Uri => {
	if (!isAbsolute(path)) return vscode.Uri.joinPath(base, path);
	return base.scheme === "file" ? vscode.Uri.file(path) : base.with({ path });
};

/** Reads repository and branch from the .git folder, so it needs neither git.exe nor the Git extension. */
export async function findGit(folder: vscode.Uri): Promise<GitInfo | undefined> {
	for (let dir = folder; ; ) {
		const dotGit = vscode.Uri.joinPath(dir, ".git");
		if (await isFolder(dotGit)) return readGit(dir, dotGit);
		// Worktrees and submodules have a .git file that points to the real folder.
		const link = (await read(dotGit))?.match(/^gitdir:\s*(.+?)\s*$/m)?.[1];
		if (link) return readGit(dir, resolve(dir, link));
		const parent = vscode.Uri.joinPath(dir, "..");
		if (parent.path === dir.path) return undefined;
		dir = parent;
	}
}

async function readGit(root: vscode.Uri, gitDir: vscode.Uri): Promise<GitInfo> {
	const head = (await read(vscode.Uri.joinPath(gitDir, "HEAD")))?.trim() ?? "";
	const branch = head.startsWith("ref: refs/heads/") ? head.slice(16) : head.slice(0, 7) || undefined;
	const common = (await read(vscode.Uri.joinPath(gitDir, "commondir")))?.trim();
	const config = await read(vscode.Uri.joinPath(common ? resolve(gitDir, common) : gitDir, "config"));
	const url = config?.match(/\[remote "origin"\][^[]*?^\s*url\s*=\s*(.+?)\s*$/m)?.[1];
	const repo = url?.replace(/[\\/]+$/, "").replace(/\.git$/i, "").split(/[\\/:]/).pop();
	return { root, repo: repo || root.path.split("/").pop(), branch };
}
