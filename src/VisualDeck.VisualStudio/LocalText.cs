using System.Collections.Generic;
using System.ComponentModel;
using System.Globalization;

namespace VisualDeck.VisualStudio
{
    /// <summary>Texts of the options page; same order as in <see cref="LocalText.All"/>.</summary>
    internal enum TextId { Connection, Enabled, EnabledInfo, HostInfo, PortInfo }

    /// <summary>Options page in the language of Visual Studio, English if there is no translation.</summary>
    internal static class LocalText
    {
        private static readonly Dictionary<string, string[]> All = new Dictionary<string, string[]>
        {
            ["en"] = new[]
            {
                "Connection",
                "Enabled",
                "Connect to the VisualDeck plugin of the Stream Deck software.",
                "Computer that runs the Stream Deck software (normally 127.0.0.1).",
                "TCP port of the VisualDeck plugin (default 39217; not 28196, which the Stream Deck software uses itself).",
            },
            ["de"] = new[]
            {
                "Verbindung",
                "Aktiviert",
                "Mit dem VisualDeck-Plugin der Stream-Deck-Software verbinden.",
                "Rechner, auf dem die Stream-Deck-Software läuft (normalerweise 127.0.0.1).",
                "TCP-Port des VisualDeck-Plugins (Standard 39217, nicht 28196: den belegt die Stream-Deck-Software selbst).",
            },
            ["es"] = new[]
            {
                "Conexión",
                "Habilitado",
                "Conectar con el complemento VisualDeck del software Stream Deck.",
                "Equipo en el que se ejecuta el software Stream Deck (normalmente 127.0.0.1).",
                "Puerto TCP del complemento VisualDeck (39217 de forma predeterminada; no 28196, que usa el propio software Stream Deck).",
            },
            ["fr"] = new[]
            {
                "Connexion",
                "Activé",
                "Se connecter au plug-in VisualDeck du logiciel Stream Deck.",
                "Ordinateur sur lequel s'exécute le logiciel Stream Deck (normalement 127.0.0.1).",
                "Port TCP du plug-in VisualDeck (39217 par défaut ; pas 28196, utilisé par le logiciel Stream Deck lui-même).",
            },
            ["it"] = new[]
            {
                "Connessione",
                "Abilitato",
                "Connetti al plugin VisualDeck del software Stream Deck.",
                "Computer su cui è in esecuzione il software Stream Deck (normalmente 127.0.0.1).",
                "Porta TCP del plugin VisualDeck (predefinita 39217; non 28196, usata dal software Stream Deck stesso).",
            },
            ["nl"] = new[]
            {
                "Verbinding",
                "Ingeschakeld",
                "Verbinden met de VisualDeck-plug-in van de Stream Deck-software.",
                "Computer waarop de Stream Deck-software draait (normaal 127.0.0.1).",
                "TCP-poort van de VisualDeck-plug-in (standaard 39217; niet 28196, die gebruikt de Stream Deck-software zelf).",
            },
            ["pl"] = new[]
            {
                "Połączenie",
                "Włączone",
                "Połącz z wtyczką VisualDeck w oprogramowaniu Stream Deck.",
                "Komputer, na którym działa oprogramowanie Stream Deck (zwykle 127.0.0.1).",
                "Port TCP wtyczki VisualDeck (domyślnie 39217; nie 28196, którego używa samo oprogramowanie Stream Deck).",
            },
            ["pt"] = new[]
            {
                "Conexão",
                "Habilitado",
                "Conectar ao plug-in VisualDeck do software Stream Deck.",
                "Computador em que o software Stream Deck é executado (normalmente 127.0.0.1).",
                "Porta TCP do plug-in VisualDeck (padrão 39217; não 28196, usada pelo próprio software Stream Deck).",
            },
            ["tr"] = new[]
            {
                "Bağlantı",
                "Etkin",
                "Stream Deck yazılımındaki VisualDeck eklentisine bağlan.",
                "Stream Deck yazılımının çalıştığı bilgisayar (normalde 127.0.0.1).",
                "VisualDeck eklentisinin TCP bağlantı noktası (varsayılan 39217; 28196 değil, onu Stream Deck yazılımının kendisi kullanır).",
            },
            ["ja"] = new[]
            {
                "接続",
                "有効",
                "Stream Deck ソフトウェアの VisualDeck プラグインに接続します。",
                "Stream Deck ソフトウェアを実行しているコンピューター (通常は 127.0.0.1)。",
                "VisualDeck プラグインの TCP ポート (既定値 39217。28196 は Stream Deck ソフトウェア自体が使用するため不可)。",
            },
        };

        public static string Get(TextId id)
        {
            var language = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
            return (All.TryGetValue(language, out var texts) ? texts : All["en"])[(int)id];
        }
    }

    internal sealed class LocalCategoryAttribute : CategoryAttribute
    {
        private readonly TextId _id;
        public LocalCategoryAttribute(TextId id) : base(id.ToString()) => _id = id;
        protected override string GetLocalizedString(string value) => LocalText.Get(_id);
    }

    internal sealed class LocalNameAttribute : DisplayNameAttribute
    {
        private readonly TextId _id;
        public LocalNameAttribute(TextId id) => _id = id;
        public override string DisplayName => LocalText.Get(_id);
    }

    internal sealed class LocalDescriptionAttribute : DescriptionAttribute
    {
        private readonly TextId _id;
        public LocalDescriptionAttribute(TextId id) => _id = id;
        public override string Description => LocalText.Get(_id);
    }
}
