import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A selectable pill: one of a small set of options, shown all at once so picking one is a single click. */
export function Choice({ selected, onSelect, children, className }: { selected: boolean; onSelect: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "rounded-lg border px-3 py-2 text-left text-sm",
        selected ? "border-uv bg-uv/10 text-text" : "border-line text-subtle hover:border-line-strong hover:text-text",
        className,
      )}
    >
      {children}
    </button>
  );
}
