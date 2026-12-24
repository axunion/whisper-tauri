# アーキテクチャ

ローカル完結の音声文字起こしデスクトップアプリ。Tauri 2 (Rust) + SolidJS。モデルとバイナリは同梱せず、初回利用時に app data へダウンロードする。

`spec/` にはコードから読み取れない設計判断・制約・運用手順だけを書く。コマンド、イベント、型、スキーマ、定数値はコードを見ること。

| 領域 | コード | spec |
|---|---|---|
| 文字起こし・音声変換 | `whisper/` / `converter/` | [transcription.md](transcription.md) |
| マイク録音 | `recording/` | [recording.md](recording.md) |
| 履歴 | `history/` | [history.md](history.md) |
| ローカル LLM | `text_processing/` | [text-processing.md](text-processing.md) |
| Notion 連携 | `notion/` | [notion.md](notion.md) |
| 設定・ミラー・更新確認 | `settings.rs` / `mirrors.rs` / `update.rs` | [settings.md](settings.md) |
| リリースと CI | `.github/workflows/` | [releasing.md](releasing.md) |
| ffmpeg / llama-server / モデルの更新 | 各 `downloader.rs` / `models.rs` | [binary-updates.md](binary-updates.md) |

## IPC

コマンドとイベントは `lib.rs::ipc_builder` に登録し、tauri-specta が `src/bindings.ts` を生成する。tauri-specta はリリース候補版のため、`Cargo.toml` で関連クレートのバージョンを完全固定している。

`src/types/` は生成された型を再エクスポートする。serde の入出力で形が違う型は `_Serialize` / `_Deserialize` に分かれて生成されるので、厳しい側の `_Serialize` を指す。

エラーの扱いは `.claude/rules/error-handling.md` を参照。

## フロントエンドの状態

文字起こしの一連 (変換 → 推論 → 履歴保存 → 後始末) はモジュールレベル・シングルトンの `createTranscriptionJob` が担う。実行は画面遷移をまたいで続くため、手順をページコンポーネントに置かない。履歴保存に成功するまで完了を通知せず、録音 WAV も消さない。

## app data レイアウト

macOS では `~/Library/Application Support/com.whisper-tauri.desktop/`。

```
models/            # Whisper モデル + VAD モデル
text-models/       # LLM GGUF モデル
bin/               # ffmpeg / llama-server とバージョンマーカー
recordings/        # まだ文字起こしされていない録音 WAV
audio/             # 履歴に紐付いた録音音声 ({history_id}.wav)
history.db         # 履歴 SQLite
settings.json      # tauri-plugin-store
mirrors.json       # ダウンロード元の差し替え (任意・手編集)
```

## ネットワークとプライバシー

通信は「ユーザー起点のダウンロード」と「ユーザーの明示的操作」に限定し、テレメトリも自動通信も持たない。接続先の一覧は公開ドキュメント `docs/src/content/docs/privacy.md` が一次ソース。**接続先や契機を変えたら必ず更新する。**

WebView からの外部通信は CSP で遮断し、ネットワークアクセスはすべて Rust 側に集約する。

## セキュリティ設定

- fs の書き込み権限の考え方は `.claude/rules/tauri-permissions.md` を参照
- アセットプロトコルは録音音声の再生用。静的 scope は `$APPDATA/audio/*` だけにする
- **既知の制約**: Linux の `.deb` では、Tauri 2.13 以降が同梱する GStreamer プラグインがファイルを直接読むため、メディアの再生にこの scope が効かない。WebView への外部スクリプトの混入は CSP で防いでおり、影響は再生に限られるため許容する

## 終了ガード

録音中、文字起こし中、未処理の録音があるときは、`CloseGuard.tsx` がウィンドウを閉じる前に確認する。

- `onCloseRequested` のラッパーは中止されなければ自分で `destroy()` を呼ぶため、`core:window:allow-destroy` が必須。欠けるとウィンドウが閉じられなくなる
- macOS の標準 Quit は close-requested を経由しないため、`lib.rs::build_menu` でカスタム項目に差し替えている
- **既知の制約**: Dock の「終了」とシステムのシャットダウンはガードを通らない (tao が `applicationShouldTerminate` を扱わないため)

## UI の挙動

- ショートカットの修飾キーは macOS では Cmd、それ以外では Ctrl。macOS の Ctrl+F / Ctrl+O はテキスト編集キーなので奪わない
- 完了の OS 通知は `tauri dev` では Terminal の通知として出る。実アプリとしての表示はバンドル版でしか確認できない
