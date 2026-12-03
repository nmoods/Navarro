import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Page } from "@/app/AppShell";
import { EmptyState, ErrorNotice, PageHeader, StatusDot } from "@/components/common";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CharacterDialog } from "@/features/characters/CharacterDialog";
import { keys, useCharacters } from "@/hooks/queries";
import { label } from "@/lib/format";
import { charactersApi } from "@/services/endpoints";
import { errorMessage } from "@/services/http";
import type { Character } from "@/types/api";

const STATUS: Record<Character["status"], { dot: string; text: string }> = {
  drawing: { dot: "producing", text: "Drawing…" },
  ready: { dot: "ready", text: "Ready" },
  failed: { dot: "failed", text: "Could not draw" },
};

function CharacterCard({ character }: { character: Character }) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: keys.characters });
  const redraw = useMutation({ mutationFn: () => charactersApi.update(character.id, { redraw: true }), onSuccess: invalidate, onError: (e) => toast.error(errorMessage(e)) });
  const remove = useMutation({
    mutationFn: () => charactersApi.remove(character.id),
    onSuccess: () => { invalidate(); toast(`${character.name} deleted`); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const status = STATUS[character.status];
  return (
    <li className="group relative">
      <div className="aspect-[4/5] overflow-hidden rounded-lg border border-line bg-raised">
        {character.portrait_url ? (
          <img src={character.portrait_url} alt={`${character.name}, ${label(character.visual_style)}`} className="size-full object-cover" loading="lazy" />
        ) : (
          <Skeleton className="size-full rounded-none" />
        )}
      </div>
      <p className="mt-2 truncate text-sm font-medium">{character.name}</p>
      <p className="line-clamp-2 text-xs text-faint">{character.description || label(character.visual_style)}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <StatusDot status={status.dot} label={status.text} />
        <span className="text-xs text-faint">{character.has_photo ? "From photo" : label(character.visual_style)}</span>
      </div>
      {character.status === "failed" && character.last_error && <p className="mt-1 text-xs text-bad">{character.last_error}</p>}
      <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 focus-within:opacity-100 group-hover:opacity-100">
        <button type="button" onClick={() => redraw.mutate()} disabled={character.status === "drawing" || redraw.isPending} aria-label={`Draw ${character.name} again`}
          className="rounded bg-ink/80 p-1.5 text-subtle hover:text-uv disabled:opacity-50">
          <RefreshCw className="size-3.5" />
        </button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button type="button" aria-label={`Delete ${character.name}`} className="rounded bg-ink/80 p-1.5 text-subtle hover:text-bad">
              <Trash2 className="size-3.5" />
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>Delete {character.name}?</AlertDialogTitle>
            <AlertDialogDescription>Videos already made keep their scenes. New videos can no longer feature this character.</AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep character</AlertDialogCancel>
              <AlertDialogAction onClick={() => remove.mutate()} className="bg-bad text-ink hover:bg-bad/90">Delete character</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </li>
  );
}

export default function CharactersPage() {
  const { data, isLoading, error } = useCharacters();
  const [creating, setCreating] = useState(false);
  const newButton = <Button onClick={() => setCreating(true)}><Plus className="size-4" /> New character</Button>;
  return (
    <Page>
      <PageHeader title="Characters" description="Your cast. Pick them when you make a video and they keep the same look in every scene. Add a photo to turn someone real into a character." actions={newButton} />
      {error ? <ErrorNotice error={error} /> : null}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4 lg:grid-cols-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] w-full" />)}</div>
      ) : data?.length ? (
        <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-4 lg:grid-cols-6">
          {data.map((c) => <CharacterCard key={c.id} character={c} />)}
        </ul>
      ) : (
        <EmptyState title="No characters yet" body="Create a hero for your stories, or upload a photo of yourself, a friend or a pet and turn it into a cartoon." action={newButton} />
      )}
      <CharacterDialog open={creating} onOpenChange={setCreating} defaultStyle="animation_3d" />
    </Page>
  );
}
