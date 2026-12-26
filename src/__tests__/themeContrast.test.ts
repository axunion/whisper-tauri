import { describe, expect, it } from "vitest";
import css from "../index.css?raw";

/** Reads the `oklch()` tokens of the first rule that `selector` opens. */
function tokensOf(selector: string): Map<string, number[]> {
  const start = css.indexOf(`\n${selector}`);
  if (start < 0) throw new Error(`no rule for ${selector}`);
  const rule = css.slice(start, css.indexOf("}", start));
  return new Map(
    [...rule.matchAll(/--([\w-]+):\s*oklch\(([^)]+)\)/g)].map((m) => [
      m[1] ?? "",
      (m[2] ?? "").split(/\s+/).map(Number),
    ]),
  );
}

/** Relative luminance (WCAG) of an OKLCH colour, clipped to sRGB. */
function luminance([l = 0, c = 0, h = 0]: number[]): number {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clip = (x: number) => Math.min(1, Math.max(0, x));
  return (
    0.2126 * clip(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S) +
    0.7152 * clip(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S) +
    0.0722 * clip(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S)
  );
}

describe("theme contrast", () => {
  describe.each([
    ["light", ":root"],
    ["dark", ".dark"],
  ])("%s theme", (_name, selector) => {
    it.each([
      ["success-foreground", "success"],
      ["error-foreground", "error"],
      ["error-foreground", "card"],
      ["error-foreground", "background"],
      ["muted-foreground", "background"],
      ["muted-foreground", "sidebar"],
      ["muted-foreground", "muted"],
    ])("keeps %s readable on %s", (text, surface) => {
      const tokens = tokensOf(selector);
      const [a, b] = [text, surface].map((name) => {
        const token = tokens.get(name);
        if (!token) throw new Error(`no token --${name}`);
        return luminance(token);
      }) as [number, number];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });
  });
});
