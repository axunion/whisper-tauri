# 設定・ミラー・更新確認

## settings.json

1 つのストアに 2 種類のキーが同居する。

- `app_settings`: フロントの設定オブジェクト。欠けたキーは `DEFAULT_SETTINGS` で補う (`src/primitives/createSettings.ts`)
- `notion*`: Rust 側が直接読み書きするフラットな文字列キー

選択中のモデルも保存する。そのモデルが未ダウンロードなら、Whisper はダウンロード済みの先頭に切り替え、LLM は未選択のままにする。

## ダウンロード元の差し替え (mirrors.json)

社内ミラーなどを使うときに手編集するファイル。設定 UI は持たない。

| キー | 対象 |
|---|---|
| `modelDownloadBaseUrl` | Whisper モデル |
| `textModelDownloadBaseUrl` | LLM GGUF |
| `textServerDownloadUrl` | llama-server |
| `ffmpegDownloadUrl` | ffmpeg |

VAD モデルの取得元は固定で、差し替えられない。

```json
{
  "modelDownloadBaseUrl": "https://mirror.example.com/whisper"
}
```

- **`settings.json` に置かない理由**: webview は `store:default` で `settings.json` を書き換えられる。これらのキーは実行するバイナリの取得元を決めるため、プラグイン権限が届かない場所に置く
- ダウンロードはすべて https 必須。実行するバイナリ (llama-server / ffmpeg) は最初の URL が `download.rs` のホスト許可リストにある必要があり、任意のミラーは使えない。リダイレクト先のホストは検査せず、https だけを求める (evermeet.cx は別ホストへ転送する)
- ファイルが壊れていれば既定の URL を使い、警告を stderr に出す

## 更新確認

- ユーザーがボタンを押したときだけ GitHub Releases API に問い合わせる。自動確認はプライバシー方針により行わない
- アプリの更新は手動ダウンロード。`tauri-plugin-updater` は未署名ビルドの UX が悪いため採用しない
