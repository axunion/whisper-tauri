---
paths:
  - "src/components/**"
  - "src/pages/**"
  - "src/primitives/**"
  - "src/lib/**"
  - "src/i18n/**"
  - "src/styles/**"
  - "src/index.css"
---

# Frontend Conventions

## Errors

- Primitives turn errors into `AppError` with `parseError()` and store them with `setError()`; components show them via `ErrorDisplay`. `toast` is for action feedback.
- Never surface the same error twice (ErrorDisplay + toast).

## UI strings

Every user-visible string goes through `t()`, including `aria-label`, `title`, and `placeholder`. Remove keys that become unused. Japanese is the master; translate the other locales from it.

- **Japanese**: です/ます調 for descriptions and confirmations, bare form for buttons and short labels. Completion toasts end in 「〜しました」; destructive confirmations end in 「この操作は取り消せません。」
- Use one term per concept (「削除」, not a mix with 「消去」).
- **English**: Title Case for buttons and headings, sentence case for descriptions and notifications.

## Styling

- Compose classes with `cn()` from `~/lib/utils` — no template strings or manual concatenation.
- Glassmorphism: purple/violet accents, translucency, `backdrop-blur`. Layers run background (mesh gradient) → sidebar (`blur-xl`) → card (`blur-lg`) → content (opaque).

## Components

- Forward props with `splitProps`, not spread.
- **No `<h1>`–`<h6>` for UI labels**: use divs and `CardTitle`. This is a desktop app with no SEO benefit; headings are only for long-form content.
- **Uniform card height**: give `Card` a fixed height and let an inner `flex-1` layout drive sizing. Don't switch pixel heights on conditional branches.
- **Label + trailing control rows**: use `SectionRow`. The `Card` is the only border; don't nest bordered panels inside it.
- **Cards with several independent settings**: split them with `Separator` and use `CardContent class="space-y-6"`. Lists and single panels keep `space-y-4`.
