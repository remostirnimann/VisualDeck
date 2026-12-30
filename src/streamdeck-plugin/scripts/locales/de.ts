// German names and tooltips of the actions. Names that are missing here stay English.
export interface Locale {
	description: string;
	actions: Record<string, { name?: string; tooltip: string; trigger?: { Rotate: string; Push: string; Touch: string; LongTouch?: string } }>;
}

export const de: Locale = {
	description:
		"Steuert Visual Studio und VS Code (Debugging, Build, Editor) über IDE-Erweiterungen, ohne Tastenemulation. Mit Instanz-Umschalter und Debug-Übersicht.",
	actions: {
		"run-nodebug": {
			tooltip: "Startet ohne Debugger (Ctrl+F5).",
		},
		"step-into": {
			tooltip: "Einzelschritt in die Methode (F11).",
		},
		"step-over": {
			tooltip: "Prozedurschritt (F10).",
		},
		"step-out": {
			tooltip: "Rücksprung aus der Methode (Shift+F11).",
		},
		stop: {
			tooltip: "Debugging beenden (Shift+F5).",
		},
		"hot-reload": {
			tooltip: "Codeänderungen übernehmen (Alt+F10).",
		},
		breakpoint: {
			tooltip: "Haltepunkt auf der aktuellen Zeile umschalten (F9).",
		},
		rebuild: {
			tooltip: "Projektmappe neu erstellen.",
		},
		format: {
			tooltip: "Dokument formatieren (Ctrl+K, Ctrl+D).",
		},
		"toggle-comment": {
			tooltip: "Zeilenkommentar umschalten (Ctrl+K, Ctrl+/).",
		},
		comment: {
			tooltip: "Auswahl auskommentieren (Ctrl+K, Ctrl+C).",
		},
		uncomment: {
			tooltip: "Kommentar entfernen (Ctrl+K, Ctrl+U).",
		},
		"save-all": {
			tooltip: "Alle Dateien speichern (Ctrl+Shift+S).",
		},
		run: {
			tooltip: "Startet das Debugging, setzt fort wenn angehalten, pausiert wenn es läuft.",
		},
		restart: {
			tooltip: "Debugging neu starten (Ctrl+Shift+F5); startet, falls nichts läuft.",
		},
		build: {
			tooltip: "Projektmappe erstellen; bricht ab, solange ein Build läuft.",
		},
		status: {
			tooltip: "Zeigt Projektmappe und Debug-Zustand; Drücken holt die IDE in den Vordergrund, langes Drücken zeigt alle Instanzen auf den Tasten.",
		},
		command: {
			tooltip: "Führt einen beliebigen Befehl von Visual Studio oder VS Code aus (z. B. Edit.GoToDefinition).",
		},
		instance: {
			name: "VS Instanz",
			tooltip: "Zeigt eine verbundene Instanz von Visual Studio oder VS Code mit Ordner und Branch. Mehrere davon nummerieren sich selbst (am besten in einem Ordner). Drücken holt die Instanz in den Vordergrund.",
		},
		"debug-location": {
			name: "Debug: Position",
			tooltip: "Methode, Zeile und Datei bzw. Exception beim Anhalten. Drücken springt in der IDE zur aktuellen Anweisung.",
		},
		"debug-var": {
			tooltip: "Zeigt eine Variable (Name, Wert, Typ); mehrere nummerieren sich selbst. Zuerst die Variablen der aktuellen Zeile (blauer Punkt), geänderte Werte orange. Drücken kopiert den Wert.",
		},
		dial: {
			tooltip: "Drehregler mit Vorlagen: Debug, Navigation, Fehler, Tabs, Zoom oder eigene Befehle.",
			trigger: { Rotate: "Step Over / Step Out", Push: "Step Into", Touch: "Continue" },
		},
		"instances-dial": {
			name: "VS Instanzen (Dial)",
			tooltip: "Durch alle verbundenen Instanzen drehen; Drücken holt die gewählte nach vorne, langes Drücken zeigt alle auf den Tasten.",
			trigger: { Rotate: "Instanz wählen", Push: "In den Vordergrund (lang: Übersicht)", Touch: "In den Vordergrund", LongTouch: "Übersicht" },
		},
		"debug-dial": {
			name: "Debug-Übersicht (Dial)",
			tooltip: "Position und Variablen beim Anhalten auf dem Touch-Display; Drücken kopiert den Wert, langes Drücken zeigt alles auf den Tasten.",
			trigger: { Rotate: "Variablen durchblättern", Push: "Wert kopieren (lang: auf Tasten)", Touch: "Zur Position", LongTouch: "Auf Tasten zeigen" },
		},
	},
};
