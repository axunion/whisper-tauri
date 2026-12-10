# バイナリとモデルの更新

ffmpeg、llama-server、LLM モデル (GGUF) の pin を手動で更新する手順。

## 方針

- **アプリ内では自動更新しない**。ローカル LLM は気づきにくい回帰の影響が大きい
- メジャーリリースに合わせて更新し、新しい版の採用は 1〜2 サイクル待つ。llama.cpp の細かい `b<N>` リリースは飛ばす
- 脆弱性の修正はこのペースより優先する
- SHA256 の検証は見送っている。取得元ごとにハッシュを集める手間に見合わず、https と取得元のホスト許可リストで足りると判断した。ただし許可リストはリダイレクト先には及ばない ([settings.md](settings.md))。改ざん事案が出たら見直す

## 更新手順

1. リリースノートで脆弱性と非互換の変更を確認し、ライセンスが変わっていないことを確かめる
2. pin を更新する

   | 対象 | 場所 | 取得元 |
   |---|---|---|
   | ffmpeg (macOS) | `converter/downloader.rs` | <https://evermeet.cx/ffmpeg/> |
   | ffmpeg (Windows / Linux) | 同上 | <https://github.com/BtbN/FFmpeg-Builds/releases> の月末の `autobuild-*` タグにある `*-lgpl` |
   | llama-server | `text_processing/models.rs` | <https://github.com/ggml-org/llama.cpp/releases> |
   | GGUF モデル | 同上 | Hugging Face。サンプリング値は model card から転記する |

   - **BtbN の日次ビルドは約 2 週間で削除される**。長く残る月末のビルドを選び、それが消える前に pin を更新する。消えると Windows / Linux で ffmpeg を取得できなくなる
   - evermeet.cx は 7.x から 8.x で URL の構成が変わった。メジャー更新では URL の組み立ても確認する

3. モデルを増減したら、i18n の `models.text` と `src/lib/modelDescription.ts` の対応表、README と `docs/` (`faq.md` の容量表など) の記載も更新する。llama-server のバージョンは README にも書かれている
4. llama-server は CLI フラグが変わりやすい。`text_processing/server.rs` のフラグが新しい版でも有効か確認する
5. アプリで再ダウンロードする。`bin/` のバージョンマーカーが古ければ再取得の対象になる
6. 実機で確認する
   - 複数の形式 (mp3 / m4a / mov / mp4) の変換
   - 要約を短文 (1,500 字未満)、中程度、長文 (5,000 字超、分割あり) で実行
   - 整形とタイトル生成
   - VAD ON / OFF それぞれでの文字起こし
7. `release.yml` を build-only で実行し、3 OS のビルドを確認する
8. 更新内容をリリースノートに書く

## モデルの廃止

廃止したモデルのファイルは UI から削除できなくなる。

- Whisper モデル: `scripts/dev-reset.sh` の `STALE_WHISPER_MODELS` と使い方の表示に追記する
- GGUF モデル: スクリプトは `text-models/` に対応していないので、リストと削除処理を追加する

## ffmpeg のライセンス

音声の変換に GPL のコーデックは要らないので、BtbN からは LGPL ビルドを使う。macOS 用の evermeet.cx は GPL ビルド (`--enable-gpl --enable-version3`) しかない。更新時に `ffmpeg -version` でビルドフラグを確認し、変わっていたら README と `docs/src/content/docs/licenses.md` を直す。
