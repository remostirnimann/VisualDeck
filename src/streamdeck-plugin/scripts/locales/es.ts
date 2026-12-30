import type { Locale } from "./de.ts";

export const es: Locale = {
	description:
		"Controla Visual Studio y VS Code (depuración, compilación, editor) mediante extensiones del IDE, sin emular el teclado. Incluye selector de instancias y resumen de depuración.",
	actions: {
		status: { name: "Estado", tooltip: "Muestra la solución y el estado de depuración; al pulsar trae el IDE al frente, al mantener pulsado muestra todas las instancias en las teclas." },
		run: { tooltip: "Inicia la depuración, continúa si está en pausa y pausa si se está ejecutando." },
		"run-nodebug": { tooltip: "Inicia sin depurador (Ctrl+F5)." },
		"step-into": { tooltip: "Entra en el método (F11)." },
		"step-over": { tooltip: "Ejecuta la instrucción sin entrar en el método (F10)." },
		"step-out": { tooltip: "Sale del método (Shift+F11)." },
		stop: { tooltip: "Detiene la depuración (Shift+F5)." },
		restart: { tooltip: "Reinicia la depuración (Ctrl+Shift+F5) o la inicia si no hay ninguna en curso." },
		"hot-reload": { tooltip: "Aplica los cambios de código (Alt+F10)." },
		breakpoint: { tooltip: "Activa o desactiva un punto de interrupción en la línea actual (F9)." },
		build: { tooltip: "Compila la solución; cancela si hay una compilación en curso." },
		rebuild: { tooltip: "Recompila la solución." },
		format: { tooltip: "Da formato al documento (Ctrl+K, Ctrl+D)." },
		"toggle-comment": { tooltip: "Activa o desactiva el comentario de línea (Ctrl+K, Ctrl+/)." },
		comment: { tooltip: "Convierte la selección en comentario (Ctrl+K, Ctrl+C)." },
		uncomment: { tooltip: "Quita el comentario de la selección (Ctrl+K, Ctrl+U)." },
		"save-all": { tooltip: "Guarda todos los archivos (Ctrl+Shift+S)." },
		command: { name: "Comando de VS", tooltip: "Ejecuta cualquier comando de Visual Studio o VS Code (p. ej., Edit.GoToDefinition)." },
		instance: { name: "Instancia de VS", tooltip: "Muestra una ventana conectada de Visual Studio o VS Code con carpeta y rama. Varias teclas se numeran solas (mejor en una carpeta). Al pulsar trae la ventana al frente." },
		"debug-location": { name: "Depuración: posición", tooltip: "Método, línea y archivo, o la excepción, cuando el depurador se detiene. Al pulsar salta a la instrucción actual en el IDE." },
		"debug-var": { name: "Depuración: variable", tooltip: "Muestra una variable (nombre, valor, tipo); varias teclas se numeran solas. Primero las variables de la línea actual (punto azul); los valores modificados, en naranja. Al pulsar copia el valor." },
		dial: {
			tooltip: "Dial con ajustes predefinidos: depuración, navegación, errores, pestañas, zoom o comandos propios.",
			trigger: { Rotate: "Step Over / Step Out", Push: "Step Into", Touch: "Continue" },
		},
		"instances-dial": {
			name: "Instancias de VS (dial)",
			tooltip: "Gira para recorrer las instancias conectadas; pulsa para traer la elegida al frente, mantén pulsado para ver todas en las teclas.",
			trigger: { Rotate: "Elegir instancia", Push: "Traer al frente (mantener: resumen)", Touch: "Traer al frente", LongTouch: "Resumen" },
		},
		"debug-dial": {
			name: "Resumen de depuración (dial)",
			tooltip: "Posición y variables en la pantalla táctil cuando el depurador se detiene; pulsa para copiar el valor, mantén pulsado para verlo todo en las teclas.",
			trigger: { Rotate: "Recorrer variables", Push: "Copiar valor (mantener: en teclas)", Touch: "Ir a la posición", LongTouch: "Mostrar en teclas" },
		},
	},
};
