import type { JSX } from "solid-js";
import { splitProps } from "solid-js";
import { cn } from "~/lib/utils";

/** Icon-only button for use inside a row of text; 24px is the minimum target size. */
export function IconButton(props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) {
  const [local, others] = splitProps(props, ["class"]);
  return (
    <button
      type="button"
      class={cn(
        "inline-flex size-6 shrink-0 items-center justify-center",
        local.class,
      )}
      {...others}
    />
  );
}
