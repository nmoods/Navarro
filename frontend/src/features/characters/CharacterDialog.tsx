import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ErrorNotice, Field } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Choice } from "@/features/video-generator/Choice";
import { LOOKS } from "@/features/video-generator/looks";
import { keys } from "@/hooks/queries";
import { charactersApi } from "@/services/endpoints";
import type { Character } from "@/types/api";

const PHOTO_TYPES = "image/png,image/jpeg,image/webp";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultStyle: string;
  onCreated?: (character: Character) => void;
};

/** Create a character in one step: a name, how they look, and optionally a photo that becomes the character. */
export function CharacterDialog({ open, onOpenChange, defaultStyle, onCreated }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-line bg-surface sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New character</DialogTitle>
          <DialogDescription>Add a photo to turn a real person or pet into the character, or just describe them.</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every new character starts from an empty form in the current look. */}
        <CharacterForm defaultStyle={defaultStyle} onDone={(c) => { onCreated?.(c); onOpenChange(false); }} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CharacterForm({ defaultStyle, onDone, onCancel }: { defaultStyle: string; onDone: (c: Character) => void; onCancel: () => void }) {
  const qc = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [style, setStyle] = useState(defaultStyle);
  const [photo, setPhoto] = useState<File | null>(null);
  const preview = usePreview(photo);

  const create = useMutation({
    mutationFn: () => charactersApi.create({ name: name.trim(), description: description.trim(), visual_style: style, photo }),
    onSuccess: (character) => {
      qc.setQueryData<Character[]>(keys.characters, (list) => [...(list ?? []), character].sort((a, b) => a.name.localeCompare(b.name)));
      qc.invalidateQueries({ queryKey: keys.characters });
      onDone(character);
    },
  });

  return (
    <>
      {/* stopPropagation: React bubbles submit through the portal to any form this dialog was opened from. */}
      <form id="character-form" className="grid gap-5" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (name.trim()) create.mutate(); }}>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-dashed border-line-strong text-subtle hover:border-uv hover:text-uv"
            aria-label={photo ? "Change photo" : "Add a photo"}
          >
            {preview ? <img src={preview} alt="" className="size-full object-cover" /> : <ImagePlus className="size-6" aria-hidden />}
          </button>
          <div className="grid gap-1 text-sm">
            <span className="text-text">{photo ? photo.name : "Photo (optional)"}</span>
            <span className="text-xs text-faint">A clear, front-facing photo works best. PNG, JPEG or WebP, up to 25 MB.</span>
            {photo && (
              <button type="button" onClick={() => setPhoto(null)} className="inline-flex w-fit items-center gap-1 text-xs text-subtle hover:text-bad">
                <X className="size-3" aria-hidden /> Remove photo
              </button>
            )}
          </div>
          <input ref={fileInput} type="file" accept={PHOTO_TYPES} hidden onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </div>
        <Field label="Name" htmlFor="character-name">
          <Input id="character-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Pip" required autoFocus />
        </Field>
        <Field label="How they look" htmlFor="character-look" hint="Used in every scene they appear in, e.g. “a small red fox with a green scarf”.">
          <Textarea id="character-look" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={400} />
        </Field>
        <Field label="Style">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Character style">
            {LOOKS.map((look) => (
              <Choice key={look.value} selected={style === look.value} onSelect={() => setStyle(look.value)} className="px-2.5 py-1.5 text-xs">
                {look.name}
              </Choice>
            ))}
          </div>
        </Field>
        {create.error ? <ErrorNotice error={create.error} /> : null}
      </form>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" form="character-form" disabled={create.isPending || !name.trim()}>
          {create.isPending ? "Creating…" : photo ? "Create from photo" : "Create character"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** An object URL for a local file, released when the file changes or the form closes. */
function usePreview(file: File | null): string | null {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}
