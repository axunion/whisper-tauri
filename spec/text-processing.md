# AI テキスト処理

ローカル LLM (llama-server の子プロセス) による要約、整形、タイトル生成。通信は loopback だけ。モデルと URL は `src-tauri/src/text_processing/models.rs`、更新手順は [binary-updates.md](binary-updates.md) を参照。

## モデルと推論

- サンプリング値はモデル公式の推奨値をそのまま送る。タスク別には調整せず、公式が触れていない項目は llama-server の既定に任せる (`.claude/rules/tuning.md`)
- Qwen3.5 の thinking モードは、サーバー起動時の `--jinja` と `--chat-template-kwargs` で無効にする
- コンテキスト長は、漢字の多い 1 チャンクと出力が収まる大きさにしている。チャンク長か出力上限を変えるときは一緒に見直す。超えると HTTP 400 になる
- 要約は JSON Schema で構造化出力を強制する。長文はチャンクごとに圧縮してから最終要約する
- Whisper の出力には句点がないことがあるため、`chunk_text` は句点、読点・改行、固定長の順に区切り、どのチャンクも上限に収める

## llama-server の寿命

最初の利用時に起動し、次のときだけ止める。アイドル時の自動停止はない。

- アプリの終了
- モデルの切り替え
- 生きているのに応答しないとき (再起動する)

## 開発用

`text_processing_chat` は `/dev` の LLM Tester 専用で、ユーザー向け機能ではない。
