import type { Locale } from "./de.ts";

export const ja: Locale = {
	description:
		"IDE の拡張機能を通じて Visual Studio と VS Code (デバッグ、ビルド、エディター) を操作します。キーボードのエミュレーションは使いません。インスタンスの切り替えとデバッグの概要表示付き。",
	actions: {
		status: { name: "ステータス", tooltip: "ソリューションとデバッグの状態を表示します。押すと IDE を前面に表示し、長押しするとすべてのインスタンスをキーに表示します。" },
		run: { tooltip: "デバッグを開始します。停止中は続行し、実行中は一時停止します。" },
		"run-nodebug": { tooltip: "デバッグなしで開始します (Ctrl+F5)。" },
		"step-into": { tooltip: "ステップ インします (F11)。" },
		"step-over": { tooltip: "ステップ オーバーします (F10)。" },
		"step-out": { tooltip: "ステップ アウトします (Shift+F11)。" },
		stop: { tooltip: "デバッグを停止します (Shift+F5)。" },
		restart: { tooltip: "デバッグを再起動します (Ctrl+Shift+F5)。実行中でなければ開始します。" },
		"hot-reload": { tooltip: "コードの変更を適用します (Alt+F10)。" },
		breakpoint: { tooltip: "現在の行のブレークポイントを切り替えます (F9)。" },
		build: { tooltip: "ソリューションをビルドします。ビルド中はキャンセルします。" },
		rebuild: { tooltip: "ソリューションをリビルドします。" },
		format: { tooltip: "ドキュメントをフォーマットします (Ctrl+K, Ctrl+D)。" },
		"toggle-comment": { tooltip: "行コメントを切り替えます (Ctrl+K, Ctrl+/)。" },
		comment: { tooltip: "選択範囲をコメントにします (Ctrl+K, Ctrl+C)。" },
		uncomment: { tooltip: "選択範囲のコメントを解除します (Ctrl+K, Ctrl+U)。" },
		"save-all": { tooltip: "すべてのファイルを保存します (Ctrl+Shift+S)。" },
		command: { name: "VS コマンド", tooltip: "Visual Studio または VS Code の任意のコマンドを実行します (例: Edit.GoToDefinition)。" },
		instance: { name: "VS インスタンス", tooltip: "接続中の Visual Studio または VS Code のウィンドウをフォルダーとブランチ付きで表示します。複数置くと自動で番号が付きます (フォルダー内への配置がおすすめ)。押すとウィンドウを前面に表示します。" },
		"debug-location": { name: "デバッグ: 位置", tooltip: "デバッガーの停止時にメソッド、行、ファイル、または例外を表示します。押すと IDE で現在のステートメントに移動します。" },
		"debug-var": { name: "デバッグ: 変数", tooltip: "変数 (名前、値、型) を表示します。複数置くと自動で番号が付きます。現在の行の変数が先頭 (青い点)、変更された値はオレンジ色です。押すと値をコピーします。" },
		dial: {
			name: "VS ダイヤル",
			tooltip: "プリセット付きダイヤル: デバッグ、ナビゲーション、エラー、タブ、ズーム、または独自のコマンド。",
			trigger: { Rotate: "Step Over / Step Out", Push: "Step Into", Touch: "Continue" },
		},
		"instances-dial": {
			name: "VS インスタンス (ダイヤル)",
			tooltip: "回して接続中のインスタンスを選びます。押すと前面に表示し、長押しするとすべてをキーに表示します。",
			trigger: { Rotate: "インスタンスを選択", Push: "前面に表示 (長押し: 一覧)", Touch: "前面に表示", LongTouch: "一覧" },
		},
		"debug-dial": {
			name: "デバッグの概要 (ダイヤル)",
			tooltip: "デバッガーの停止時に位置と変数をタッチ ディスプレイに表示します。押すと値をコピーし、長押しするとすべてをキーに表示します。",
			trigger: { Rotate: "変数を順に表示", Push: "値をコピー (長押し: キーに表示)", Touch: "位置に移動", LongTouch: "キーに表示" },
		},
	},
};
