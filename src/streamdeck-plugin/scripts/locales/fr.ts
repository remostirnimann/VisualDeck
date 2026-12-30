import type { Locale } from "./de.ts";

export const fr: Locale = {
	description:
		"Contrôle Visual Studio et VS Code (débogage, génération, éditeur) au moyen d'extensions de l'IDE, sans émulation du clavier. Avec sélecteur d'instances et aperçu du débogage.",
	actions: {
		status: { name: "État", tooltip: "Affiche la solution et l'état du débogage ; un appui met l'IDE au premier plan, un appui long affiche toutes les instances sur les touches." },
		run: { tooltip: "Démarre le débogage, continue s'il est en pause, le met en pause s'il est en cours." },
		"run-nodebug": { tooltip: "Démarre sans débogueur (Ctrl+F5)." },
		"step-into": { tooltip: "Pas à pas détaillé (F11)." },
		"step-over": { tooltip: "Pas à pas principal (F10)." },
		"step-out": { tooltip: "Pas à pas sortant (Shift+F11)." },
		stop: { tooltip: "Arrête le débogage (Shift+F5)." },
		restart: { tooltip: "Redémarre le débogage (Ctrl+Shift+F5), ou le démarre si rien n'est en cours." },
		"hot-reload": { tooltip: "Applique les modifications du code (Alt+F10)." },
		breakpoint: { tooltip: "Active ou désactive un point d'arrêt sur la ligne actuelle (F9)." },
		build: { tooltip: "Génère la solution ; annule si une génération est en cours." },
		rebuild: { tooltip: "Régénère la solution." },
		format: { tooltip: "Met en forme le document (Ctrl+K, Ctrl+D)." },
		"toggle-comment": { tooltip: "Active ou désactive le commentaire de ligne (Ctrl+K, Ctrl+/)." },
		comment: { tooltip: "Met la sélection en commentaire (Ctrl+K, Ctrl+C)." },
		uncomment: { tooltip: "Retire le commentaire de la sélection (Ctrl+K, Ctrl+U)." },
		"save-all": { tooltip: "Enregistre tous les fichiers (Ctrl+Shift+S)." },
		command: { name: "Commande VS", tooltip: "Exécute n'importe quelle commande de Visual Studio ou de VS Code (p. ex. Edit.GoToDefinition)." },
		instance: { name: "Instance VS", tooltip: "Affiche une fenêtre connectée de Visual Studio ou de VS Code avec dossier et branche. Plusieurs touches se numérotent d'elles-mêmes (de préférence dans un dossier). Un appui met la fenêtre au premier plan." },
		"debug-location": { name: "Débogage : position", tooltip: "Méthode, ligne et fichier, ou l'exception, à l'arrêt du débogueur. Un appui va à l'instruction actuelle dans l'IDE." },
		"debug-var": { name: "Débogage : variable", tooltip: "Affiche une variable (nom, valeur, type) ; plusieurs touches se numérotent d'elles-mêmes. D'abord les variables de la ligne actuelle (point bleu), les valeurs modifiées en orange. Un appui copie la valeur." },
		dial: {
			name: "Molette VS",
			tooltip: "Molette avec préréglages : débogage, navigation, erreurs, onglets, zoom ou commandes personnalisées.",
			trigger: { Rotate: "Step Over / Step Out", Push: "Step Into", Touch: "Continue" },
		},
		"instances-dial": {
			name: "Instances VS (molette)",
			tooltip: "Tourner pour parcourir les instances connectées ; appuyer pour mettre celle choisie au premier plan, maintenir pour les afficher toutes sur les touches.",
			trigger: { Rotate: "Choisir l'instance", Push: "Premier plan (long : aperçu)", Touch: "Premier plan", LongTouch: "Aperçu" },
		},
		"debug-dial": {
			name: "Aperçu du débogage (molette)",
			tooltip: "Position et variables sur l'écran tactile à l'arrêt du débogueur ; appuyer pour copier la valeur, maintenir pour tout afficher sur les touches.",
			trigger: { Rotate: "Parcourir les variables", Push: "Copier la valeur (long : sur touches)", Touch: "Aller à la position", LongTouch: "Afficher sur les touches" },
		},
	},
};
