import * as SelectPrimitive from "@kobalte/core/select";
import { FiArrowDown, FiArrowUp } from "solid-icons/fi";
import type { Component } from "solid-js";
import { SelectContent, SelectItem } from "~/components/ui/Select";
import { useI18n } from "~/i18n";
import type { DictionaryKey } from "~/i18n/types";
import type { HistorySortBy, SortOrder } from "~/types";

interface SortToggleGroupProps {
  sortBy: HistorySortBy;
  sortOrder: SortOrder;
  onChange: (sortBy: HistorySortBy, sortOrder: SortOrder) => void;
}

const SORT_OPTIONS: HistorySortBy[] = ["date", "duration", "fileName"];

const SORT_KEYS: Record<HistorySortBy, DictionaryKey> = {
  date: "history.sortDate",
  duration: "history.sortLength",
  fileName: "history.sortFileName",
};

const SortToggleGroup: Component<SortToggleGroupProps> = (props) => {
  const { t } = useI18n();

  function handleChange(value: HistorySortBy | null): void {
    if (!value || value === props.sortBy) return;
    props.onChange(value, "desc");
  }

  function toggleDirection(): void {
    props.onChange(props.sortBy, props.sortOrder === "asc" ? "desc" : "asc");
  }

  return (
    <div class="group/sort inline-flex items-center gap-0.5 rounded-md py-0.5 pr-1 pl-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
      <SelectPrimitive.Root
        value={props.sortBy}
        onChange={handleChange}
        options={SORT_OPTIONS}
        itemComponent={(itemProps) => (
          <SelectItem item={itemProps.item}>
            {t(SORT_KEYS[itemProps.item.rawValue])}
          </SelectItem>
        )}
      >
        <SelectPrimitive.Trigger
          class="inline-flex h-6 items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t("history.sortBy")}
        >
          <SelectPrimitive.Value<HistorySortBy>>
            {(state) => t(SORT_KEYS[state.selectedOption()])}
          </SelectPrimitive.Value>
        </SelectPrimitive.Trigger>
        <SelectContent />
      </SelectPrimitive.Root>
      <button
        type="button"
        onClick={toggleDirection}
        aria-label={
          props.sortOrder === "asc"
            ? t("history.sortDesc")
            : t("history.sortAsc")
        }
        class="inline-flex size-6 items-center justify-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {props.sortOrder === "asc" ? (
          <FiArrowUp class="size-3.5" />
        ) : (
          <FiArrowDown class="size-3.5" />
        )}
      </button>
    </div>
  );
};

export { SortToggleGroup };
