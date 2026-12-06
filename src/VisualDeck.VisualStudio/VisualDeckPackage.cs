using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Threading;
using EnvDTE80;
using Microsoft.VisualStudio;
using Microsoft.VisualStudio.Shell;
using Task = System.Threading.Tasks.Task;

namespace VisualDeck.VisualStudio
{
    [PackageRegistration(UseManagedResourcesOnly = true, AllowsBackgroundLoading = true)]
    [Guid(PackageGuidString)]
    [ProvideAutoLoad(VSConstants.UICONTEXT.ShellInitialized_string, PackageAutoLoadFlags.BackgroundLoad)]
    [ProvideOptionPage(typeof(OptionsPage), "VisualDeck", "Allgemein", 0, 0, true)]
    public sealed class VisualDeckPackage : AsyncPackage
    {
        public const string PackageGuidString = "8f0d7c5e-2b41-4a6f-9e3d-1c5a7b9e2f60";

        private DeckConnection _connection;
        private VsBridge _bridge;

        protected override async Task InitializeAsync(CancellationToken cancellationToken, IProgress<ServiceProgressData> progress)
        {
            await JoinableTaskFactory.SwitchToMainThreadAsync(cancellationToken);

            var dte = (DTE2)await GetServiceAsync(typeof(EnvDTE.DTE));
            var options = (OptionsPage)GetDialogPage(typeof(OptionsPage));

            _connection = new DeckConnection(options);
            _bridge = new VsBridge(dte, JoinableTaskFactory, _connection);
            _bridge.Initialize();
            _connection.Start();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                _connection?.Dispose();
            }
            base.Dispose(disposing);
        }
    }

    public sealed class OptionsPage : DialogPage
    {
        [Category("Verbindung")]
        [DisplayName("Aktiviert")]
        [Description("Verbindung zum VisualDeck Stream-Deck-Plugin herstellen.")]
        public bool Enabled { get; set; } = true;

        [Category("Verbindung")]
        [DisplayName("Host")]
        [Description("Rechner, auf dem die Stream-Deck-Software läuft (normalerweise 127.0.0.1).")]
        public string Host { get; set; } = "127.0.0.1";

        [Category("Verbindung")]
        [DisplayName("Port")]
        [Description("TCP-Port des VisualDeck-Plugins (Standard 39217, nicht 28196: den belegt die Stream-Deck-Software selbst).")]
        public int Port { get; set; } = 39217;
    }
}
