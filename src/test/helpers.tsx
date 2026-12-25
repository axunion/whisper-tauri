import { Route, Router } from "@solidjs/router";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import type { JSX } from "solid-js";
import type { Locale } from "~/i18n";
import { I18nProvider } from "~/i18n";

export function renderWithI18n(ui: () => JSX.Element, locale: Locale = "ja") {
  return render(() => <I18nProvider locale={locale}>{ui()}</I18nProvider>);
}

export function renderWithRouter(ui: () => JSX.Element, locale: Locale = "ja") {
  return render(() => (
    <Router>
      <Route
        path="/"
        component={() => <I18nProvider locale={locale}>{ui()}</I18nProvider>}
      />
    </Router>
  ));
}

/** Switches tabs the way a mouse does; Kobalte selects on mousedown. */
export function openTab(name: string): void {
  const tab = screen.getByRole("tab", { name });
  fireEvent.mouseDown(tab);
  fireEvent.click(tab);
}
