# リリースと CI

手順は `/release` スキル (`.claude/skills/release/SKILL.md`)、同梱バイナリの更新は [binary-updates.md](binary-updates.md) を参照。ここには運用上の制約と判断をまとめる。

## CI

- ローカルと CI の Rust stable がずれると、ローカルだけ通ることがある。`rustup update stable` で追従する。標準設定を優先し、`rust-toolchain.toml` では固定しない
- macOS の clippy は、Windows / Linux 用の `#[cfg(target_os = ...)]` のコードを検査しない。変更したら CI の結果を見るまで完了としない。CI は Linux だけなので、Windows 専用のコードは `release.yml` を build-only で実行して確かめる
- Linux の依存パッケージは `ci.yml` と `release.yml` で揃える。cpal が ALSA (`libasound2-dev`) を要求する
- `SOURCE_DATE_EPOCH` と tauri-action の codesign の制約は `.claude/rules/workarounds.md` を参照

## 配布

- 配布形式は macOS が zip、Windows が nsis、Linux が deb と AppImage。CI が `--bundles` で絞るので、ローカルの `pnpm tauri build` はそのホスト OS の全形式を作る
- GitHub は asset 名の空白をドットに置き換える (`Whisper.Tauri_<version>_...`)。`install.md` にはこの名前を書く
- **Windows と Linux は実機で検証していない**。CI のビルド確認だけなので、リリースノートに既知の制約として書く

## macOS の署名

Apple Developer Program には加入しておらず、未署名で配布している。

- **`Install.command` の zip を案内する**: macOS 15 で「右クリック → 開く」が廃止され、未署名の初回起動には「このまま開く」の操作が必要になった。`Install.command` なら承認はダウンロードごとに 1 回で済む。`.dmg` は経路が分かれて案内が複雑になるため作らない。リリースには tauri-action が上げる `.app.tar.gz` も並ぶが、案内はしない。手順を変えるときは `install.md` と `release.yml` の `releaseBody` を揃える
- **ad-hoc 署名 (`signingIdentity: "-"`)**: `.app` を直接開いたとき、復旧できない「壊れています」ではなく、「このまま開く」で進める警告になる
- **マイクの entitlement**: 署名で hardened runtime が有効になるため、`Entitlements.plist` の `com.apple.security.device.audio-input` がないと録音できない。署名まわりを変えたら `/smoke` で録音を確認する
- **Homebrew は使わない**: 公式 Tap が未署名の cask を排除する方針のため
- 警告を完全に消すには、Developer ID 署名と notarization が必要

## ドキュメントサイト

`docs/` (Astro Starlight) は、`docs/` の変更を main に push すると `docs.yml` が GitHub Pages にデプロイする。`pnpm docs:build` はリンク切れも検査する。新しいリポジトリでは Settings → Pages → Source を GitHub Actions にする必要がある。
