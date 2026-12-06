using System;
using System.IO;

namespace VisualDeck.VisualStudio
{
    /// <summary>
    /// Reads repository name and current branch directly from the .git folder (no git.exe needed).
    /// Supports normal clones, worktrees and submodules (".git" file with "gitdir:").
    /// </summary>
    internal sealed class GitInfo
    {
        public string Root { get; private set; }
        public string Repo { get; private set; }
        public string Branch { get; private set; }

        public static GitInfo Find(string startPath)
        {
            if (string.IsNullOrEmpty(startPath)) return null;
            try
            {
                var dir = File.Exists(startPath) ? Path.GetDirectoryName(startPath) : startPath;
                while (!string.IsNullOrEmpty(dir))
                {
                    var dotGit = Path.Combine(dir, ".git");
                    if (Directory.Exists(dotGit))
                    {
                        return Read(dir, dotGit);
                    }
                    if (File.Exists(dotGit))
                    {
                        var line = File.ReadAllText(dotGit).Trim();
                        if (line.StartsWith("gitdir:", StringComparison.OrdinalIgnoreCase))
                        {
                            var gitDir = line.Substring(7).Trim();
                            if (!Path.IsPathRooted(gitDir)) gitDir = Path.GetFullPath(Path.Combine(dir, gitDir));
                            return Read(dir, gitDir);
                        }
                    }
                    dir = Path.GetDirectoryName(dir);
                }
            }
            catch (Exception)
            {
                // Unreadable repository: no git info.
            }
            return null;
        }

        private static GitInfo Read(string root, string gitDir)
        {
            string branch = null;
            var head = Path.Combine(gitDir, "HEAD");
            if (File.Exists(head))
            {
                var h = File.ReadAllText(head).Trim();
                const string prefix = "ref: refs/heads/";
                branch = h.StartsWith(prefix, StringComparison.Ordinal) ? h.Substring(prefix.Length) : (h.Length > 7 ? h.Substring(0, 7) : h);
            }

            // Worktrees keep the shared config in the "commondir".
            var commonDir = gitDir;
            var commonFile = Path.Combine(gitDir, "commondir");
            if (File.Exists(commonFile))
            {
                var c = File.ReadAllText(commonFile).Trim();
                commonDir = Path.IsPathRooted(c) ? c : Path.GetFullPath(Path.Combine(gitDir, c));
            }

            string repo = null;
            var config = Path.Combine(commonDir, "config");
            if (File.Exists(config)) repo = RepoFromConfig(File.ReadAllLines(config));

            return new GitInfo { Root = root, Branch = branch, Repo = repo ?? Path.GetFileName(root) };
        }

        /// <summary>Repository name from the "origin" remote URL (or the first remote).</summary>
        private static string RepoFromConfig(string[] lines)
        {
            bool inRemote = false, inOrigin = false;
            string first = null;
            foreach (var raw in lines)
            {
                var l = raw.Trim();
                if (l.StartsWith("[", StringComparison.Ordinal))
                {
                    inRemote = l.StartsWith("[remote ", StringComparison.Ordinal);
                    inOrigin = l == "[remote \"origin\"]";
                    continue;
                }
                if (inRemote && l.StartsWith("url", StringComparison.Ordinal) && l.Contains("="))
                {
                    var name = NameFromUrl(l.Substring(l.IndexOf('=') + 1).Trim());
                    if (inOrigin) return name;
                    if (first == null) first = name;
                }
            }
            return first;
        }

        private static string NameFromUrl(string url)
        {
            url = url.TrimEnd('/');
            if (url.EndsWith(".git", StringComparison.OrdinalIgnoreCase)) url = url.Substring(0, url.Length - 4);
            var i = Math.Max(url.LastIndexOf('/'), url.LastIndexOf(':'));
            return i >= 0 ? url.Substring(i + 1) : url;
        }
    }
}
