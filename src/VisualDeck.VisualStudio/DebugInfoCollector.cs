using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using EnvDTE;
using EnvDTE80;
using EnvDTE90a;
using Microsoft.VisualStudio.Shell;

namespace VisualDeck.VisualStudio
{
    /// <summary>
    /// Collects what the Stream Deck shows while the debugger is in break mode:
    /// location, thread, exception and variables.
    ///
    /// The VS "Autos" window is not available through automation, so it is approximated:
    /// locals that appear in the current or previous source line come first ("auto"),
    /// followed by the remaining locals.
    /// </summary>
    internal static class DebugInfoCollector
    {
        private const int MaxLocals = 64;
        private const int MaxVars = 24;
        private const int MaxValueLength = 160;
        private static readonly Regex Identifier = new Regex(@"[A-Za-z_][A-Za-z0-9_]*", RegexOptions.Compiled);

        private static string _cachedFile;
        private static DateTime _cachedStamp;
        private static string[] _cachedLines;

        public static object Collect(DTE2 dte, dbgEventReason reason)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            var dbg = dte.Debugger;
            if (dbg.CurrentMode != dbgDebugMode.dbgBreakMode) return null;

            string function = null, file = null;
            int line = 0;
            StackFrame frame = null;
            try
            {
                frame = dbg.CurrentStackFrame;
                function = frame?.FunctionName;
                if (frame is StackFrame2 f2)
                {
                    file = f2.FileName;
                    line = (int)f2.LineNumber;
                }
            }
            catch (Exception)
            {
                // No symbols / native frame.
            }

            string thread = null, process = null;
            try
            {
                var t = dbg.CurrentThread;
                if (t != null) thread = string.IsNullOrEmpty(t.Name) ? $"Thread {t.ID}" : t.Name;
            }
            catch (Exception) { }
            try
            {
                process = Path.GetFileName(dbg.CurrentProcess?.Name ?? string.Empty);
            }
            catch (Exception) { }

            object exception = null;
            if (reason == dbgEventReason.dbgEventReasonExceptionThrown || reason == dbgEventReason.dbgEventReasonExceptionNotHandled)
            {
                exception = ReadException(dbg);
            }

            var vars = new List<object>();
            if (frame != null)
            {
                var tokens = Tokens(file, line);
                var locals = new List<Expression>();
                try
                {
                    foreach (Expression e in frame.Locals)
                    {
                        locals.Add(e);
                        if (locals.Count >= MaxLocals) break;
                    }
                }
                catch (Exception) { }

                var ordered = locals.Where(e => tokens.Contains(e.Name)).Concat(locals.Where(e => !tokens.Contains(e.Name)));
                foreach (var e in ordered.Take(MaxVars))
                {
                    try
                    {
                        vars.Add(new
                        {
                            name = e.Name,
                            value = Truncate(e.Value),
                            type = ShortType(e.Type),
                            auto = tokens.Contains(e.Name),
                        });
                    }
                    catch (Exception) { }
                }
            }

            return new
            {
                type = "debugInfo",
                reason = ReasonName(reason),
                function = ShortFunction(function),
                fullFunction = function,
                file = string.IsNullOrEmpty(file) ? null : Path.GetFileName(file),
                line,
                thread,
                process,
                exception,
                vars,
            };
        }

        private static object ReadException(Debugger dbg)
        {
            try
            {
                var ex = dbg.GetExpression("$exception", false, 300);
                if (ex == null || !ex.IsValidValue) return null;
                string message = null;
                foreach (Expression m in ex.DataMembers)
                {
                    if (m.Name == "Message")
                    {
                        message = Truncate(m.Value)?.Trim('"');
                        break;
                    }
                }
                return new { type = ShortType(ex.Type), message };
            }
            catch (Exception)
            {
                return null;
            }
        }

        /// <summary>Identifiers on the current and the previous source line.</summary>
        private static HashSet<string> Tokens(string file, int line)
        {
            var set = new HashSet<string>(StringComparer.Ordinal);
            var lines = ReadLines(file);
            if (lines == null || line <= 0) return set;
            for (var i = Math.Max(0, line - 2); i < Math.Min(lines.Length, line); i++)
            {
                foreach (Match m in Identifier.Matches(lines[i])) set.Add(m.Value);
            }
            return set;
        }

        private static string[] ReadLines(string file)
        {
            try
            {
                if (string.IsNullOrEmpty(file) || !File.Exists(file)) return null;
                var stamp = File.GetLastWriteTimeUtc(file);
                if (file != _cachedFile || stamp != _cachedStamp)
                {
                    _cachedLines = File.ReadAllLines(file);
                    _cachedFile = file;
                    _cachedStamp = stamp;
                }
                return _cachedLines;
            }
            catch (Exception)
            {
                return null;
            }
        }

        private static string Truncate(string s) =>
            s == null || s.Length <= MaxValueLength ? s : s.Substring(0, MaxValueLength - 1) + "…";

        /// <summary>"System.Collections.Generic.List&lt;int&gt;" → "List&lt;int&gt;".</summary>
        private static string ShortType(string type)
        {
            if (string.IsNullOrEmpty(type)) return type;
            var generic = type.IndexOf('<');
            var head = generic >= 0 ? type.Substring(0, generic) : type;
            var dot = head.LastIndexOf('.');
            return dot >= 0 ? type.Substring(dot + 1) : type;
        }

        /// <summary>"MyApp.Services.Foo.Bar(int x)" → "Foo.Bar".</summary>
        private static string ShortFunction(string function)
        {
            if (string.IsNullOrEmpty(function)) return function;
            var paren = function.IndexOf('(');
            var name = paren >= 0 ? function.Substring(0, paren) : function;
            var parts = name.Split('.');
            return parts.Length >= 2 ? parts[parts.Length - 2] + "." + parts[parts.Length - 1] : name;
        }

        private static string ReasonName(dbgEventReason reason)
        {
            switch (reason)
            {
                case dbgEventReason.dbgEventReasonBreakpoint: return "breakpoint";
                case dbgEventReason.dbgEventReasonStep: return "step";
                case dbgEventReason.dbgEventReasonExceptionThrown: return "exception";
                case dbgEventReason.dbgEventReasonExceptionNotHandled: return "unhandled";
                case dbgEventReason.dbgEventReasonUserBreak: return "pause";
                default: return "break";
            }
        }
    }
}
