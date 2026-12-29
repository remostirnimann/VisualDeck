using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using EnvDTE;
using EnvDTE80;
using Microsoft.VisualStudio.Shell;
using Microsoft.VisualStudio.Threading;
using Newtonsoft.Json.Linq;

namespace VisualDeck.VisualStudio
{
    /// <summary>
    /// Executes Visual Studio commands requested by the Stream Deck and reports
    /// debugger/build state back to it.
    /// </summary>
    internal sealed class VsBridge
    {
        private readonly DTE2 _dte;
        private readonly JoinableTaskFactory _jtf;
        private readonly DeckConnection _connection;

        // DTE event objects must be kept alive, otherwise their handlers get collected.
        private DebuggerEvents _debuggerEvents;
        private BuildEvents _buildEvents;
        private SolutionEvents _solutionEvents;

        private string _buildState = "idle";
        private long _lastActivated;
        private dbgEventReason _lastBreakReason = dbgEventReason.dbgEventReasonNone;
        private System.Windows.Threading.DispatcherTimer _refreshTimer;

        private GitInfo _git;
        private string _gitFor;
        private DateTime _gitReadAt;

        private static long UnixMs() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

        public VsBridge(DTE2 dte, JoinableTaskFactory jtf, DeckConnection connection)
        {
            _dte = dte;
            _jtf = jtf;
            _connection = connection;
        }

        public void Initialize()
        {
            ThreadHelper.ThrowIfNotOnUIThread();

            var events = _dte.Events;
            _debuggerEvents = events.DebuggerEvents;
            _debuggerEvents.OnEnterRunMode += _ => SendState();
            _debuggerEvents.OnEnterBreakMode += (dbgEventReason reason, ref dbgExecutionAction action) =>
            {
                _lastBreakReason = reason;
                SendState();
                SendDebugInfo();
            };
            _debuggerEvents.OnEnterDesignMode += _ =>
            {
                SendState();
                _connection.Send(new { type = "debugInfo", cleared = true });
            };

            _buildEvents = events.BuildEvents;
            _buildEvents.OnBuildBegin += (scope, action) =>
            {
                _buildState = "building";
                SendState();
            };
            _buildEvents.OnBuildDone += (scope, action) =>
            {
                ThreadHelper.ThrowIfNotOnUIThread();
                _buildState = _dte.Solution.SolutionBuild.LastBuildInfo == 0 ? "succeeded" : "failed";
                SendState();
            };

            _solutionEvents = events.SolutionEvents;
            _solutionEvents.Opened += () =>
            {
                _buildState = "idle";
                SendState();
            };
            _solutionEvents.AfterClosing += () =>
            {
                _buildState = "idle";
                SendState();
            };

            var app = System.Windows.Application.Current;
            if (app != null)
            {
                // Remember when this instance last had focus. The plugin routes commands to the
                // instance with the most recent timestamp, also after the plugin reconnects.
                if (app.MainWindow != null && app.MainWindow.IsActive)
                {
                    _lastActivated = UnixMs();
                }
                app.Activated += (s, e) =>
                {
                    _lastActivated = UnixMs();
                    _connection.Send(new { type = "focus", lastActive = _lastActivated });
                    SendState();
                };
            }

            // Branch switches happen outside VS too (terminal, other tools): re-check periodically.
            _refreshTimer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(15) };
            _refreshTimer.Tick += (s, e) => SendState();
            _refreshTimer.Start();

            _connection.Connected += OnConnected;
            _connection.MessageReceived += OnMessage;
        }

        private void OnConnected()
        {
            _jtf.RunAsync(async () =>
            {
                await _jtf.SwitchToMainThreadAsync();
                _connection.Send(new
                {
                    type = "hello",
                    pid = System.Diagnostics.Process.GetCurrentProcess().Id,
                    version = _dte.Version,
                    edition = _dte.Edition,
                });
                _connection.Send(BuildState());

                if (_lastActivated > 0)
                {
                    _connection.Send(new { type = "focus", lastActive = _lastActivated });
                }
                if (_dte.Debugger.CurrentMode == dbgDebugMode.dbgBreakMode)
                {
                    SendDebugInfo();
                }
            }).FileAndForget("VisualDeck/OnConnected");
        }

        private void OnMessage(JObject msg)
        {
            _jtf.RunAsync(async () =>
            {
                await _jtf.SwitchToMainThreadAsync();
                var id = (int?)msg["id"] ?? 0;
                switch ((string)msg["type"])
                {
                    case "exec":
                        Execute(id, (string)msg["command"], (string)msg["args"], (bool?)msg["focusEditor"] ?? false);
                        break;
                    case "activate":
                        Activate(id);
                        break;
                    case "copy":
                        Copy(id, (string)msg["text"]);
                        break;
                    case "getState":
                        _connection.Send(BuildState());
                        break;
                }
            }).FileAndForget("VisualDeck/OnMessage");
        }

        private void Execute(int id, string command, string args, bool focusEditor)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            if (string.IsNullOrWhiteSpace(command))
            {
                Reply(id, false, "Kein Befehl angegeben.");
                return;
            }

            try
            {
                Command cmd;
                try
                {
                    cmd = _dte.Commands.Item(command, -1);
                }
                catch (ArgumentException)
                {
                    Reply(id, false, $"Unbekannter Befehl: {command}");
                    return;
                }

                if (focusEditor)
                {
                    ActivateEditor();
                }

                if (!cmd.IsAvailable)
                {
                    Reply(id, false, $"Befehl momentan nicht verfügbar: {command}");
                    return;
                }

                _dte.ExecuteCommand(command, args ?? string.Empty);
                Reply(id, true, null);
            }
            catch (COMException ex)
            {
                Reply(id, false, ex.Message);
            }
            catch (Exception ex)
            {
                Reply(id, false, ex.Message);
            }
        }

        /// <summary>
        /// Editor commands (Format, Comment, Breakpoint) act on the active text view. If a tool window
        /// such as the Solution Explorer has focus, switch back to the last active document first.
        /// </summary>
        private void ActivateEditor()
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            try
            {
                var active = _dte.ActiveWindow;
                if (active?.Document == null)
                {
                    _dte.ActiveDocument?.Activate();
                }
            }
            catch (Exception)
            {
                // No document open: the command will report that it is unavailable.
            }
        }

        private void Activate(int id)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            try
            {
                var ok = WindowActivator.Activate(_dte.MainWindow.HWnd);
                Reply(id, ok, ok ? null : "Windows hat den Fensterwechsel verhindert.");
            }
            catch (Exception ex)
            {
                Reply(id, false, ex.Message);
            }
        }

        private void Copy(int id, string text)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            try
            {
                System.Windows.Clipboard.SetText(text ?? string.Empty);
                Reply(id, true, null);
            }
            catch (Exception ex)
            {
                Reply(id, false, ex.Message);
            }
        }

        /// <summary>Collects locals etc. shortly after the break, so the debugger UI finishes first.</summary>
        private void SendDebugInfo()
        {
            if (!_connection.IsConnected) return;
            _jtf.RunAsync(async () =>
            {
                await System.Threading.Tasks.Task.Delay(60);
                await _jtf.SwitchToMainThreadAsync();
                var info = DebugInfoCollector.Collect(_dte, _lastBreakReason);
                if (info != null) _connection.Send(info);
            }).FileAndForget("VisualDeck/SendDebugInfo");
        }

        private void Reply(int id, bool ok, string error)
        {
            if (id == 0) return;
            _connection.Send(new { type = "result", id, ok, error });
        }

        private void SendState()
        {
            if (!_connection.IsConnected) return;
            _jtf.RunAsync(async () =>
            {
                await _jtf.SwitchToMainThreadAsync();
                _connection.Send(BuildState());
            }).FileAndForget("VisualDeck/SendState");
        }

        private static string SolutionFolder(string solutionPath)
        {
            return string.IsNullOrEmpty(solutionPath) ? null : System.IO.Path.GetDirectoryName(solutionPath);
        }

        /// <summary>Git info for the solution (or the active document in "Open Folder" mode), cached for 3 s.</summary>
        private GitInfo Git(string solutionPath)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            var path = solutionPath;
            if (path == null)
            {
                try { path = _dte.ActiveDocument?.FullName; } catch (Exception) { }
            }
            if (path != _gitFor || (DateTime.UtcNow - _gitReadAt).TotalSeconds > 3)
            {
                _git = GitInfo.Find(path);
                _gitFor = path;
                _gitReadAt = DateTime.UtcNow;
            }
            return _git;
        }

        private object BuildState()
        {
            ThreadHelper.ThrowIfNotOnUIThread();

            string debug;
            switch (_dte.Debugger.CurrentMode)
            {
                case dbgDebugMode.dbgBreakMode:
                    debug = "break";
                    break;
                case dbgDebugMode.dbgRunMode:
                    debug = "run";
                    break;
                default:
                    debug = "design";
                    break;
            }

            string solution = null, configuration = null, startup = null, solutionPath = null;
            try
            {
                var sln = _dte.Solution;
                if (sln != null && sln.IsOpen)
                {
                    solutionPath = string.IsNullOrEmpty(sln.FullName) ? null : sln.FullName;
                    solution = solutionPath == null ? null : Path.GetFileNameWithoutExtension(solutionPath);
                    if (sln.SolutionBuild.ActiveConfiguration is SolutionConfiguration2 cfg)
                    {
                        configuration = $"{cfg.Name}|{cfg.PlatformName}";
                    }
                    if (sln.SolutionBuild.StartupProjects is object[] projects && projects.Length > 0)
                    {
                        startup = string.Join(", ", projects.Select(p => Path.GetFileNameWithoutExtension(p as string ?? string.Empty)));
                    }
                }
            }
            catch (Exception)
            {
                // Solution is loading or closing; send what we have.
            }

            var git = Git(solutionPath);
            return new { type = "state", debug, build = _buildState, solution, configuration, startup, repo = git?.Repo, branch = git?.Branch, root = git?.Root ?? SolutionFolder(solutionPath) };
        }
    }
}
