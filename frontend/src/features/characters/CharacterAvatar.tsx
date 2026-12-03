import { cn } from "@/lib/utils";
import type { Character } from "@/types/api";

/** The character's portrait, or its initials while the portrait is being drawn or if drawing failed. */
export function CharacterAvatar({ character, className }: { character: Character; className?: string }) {
  const initials = character.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
  return (
    <span className={cn("relative block overflow-hidden rounded-full border border-line bg-raised", className)}>
      {character.portrait_url ? (
        <img src={character.portrait_url} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        <span className={cn("flex size-full items-center justify-center font-heading text-subtle", character.status === "drawing" && "animate-pulse")} aria-hidden>
          {initials}
        </span>
      )}
    </span>
  );
}
