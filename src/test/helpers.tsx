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

/** Picks a dropdown menu item the way a mouse does; Kobalte acts on pointer events. */
export async function chooseMenuItem(
  menu: string,
  item: string,
): Promise<void> {
  const mouse = { button: 0, pointerType: "mouse" };
  fireEvent.pointerDown(screen.getByRole("button", { name: menu }), mouse);
  fireEvent.pointerUp(
    await screen.findByRole("menuitem", { name: item }),
    mouse,
  );
}

/** Switches tabs the way a mouse does; Kobalte selects on mousedown. */
export function openTab(name: string): void {
  const tab = screen.getByRole("tab", { name });
  fireEvent.mouseDown(tab);
  fireEvent.click(tab);
}
