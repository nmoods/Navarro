import { useMutation } from "@tanstack/react-query";
import { Plus, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ErrorNotice } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CharacterAvatar } from "@/features/characters/CharacterAvatar";
import { CharacterDialog } from "@/features/characters/CharacterDialog";
import { Choice } from "@/features/video-generator/Choice";
import { DEFAULT_LOOK, EXAMPLES, KINDS, LOOKS, STORY_MIN_WORDS, narrationSeconds, wordCount } from "@/features/video-generator/looks";
import { useCharacters } from "@/hooks/queries";
import { cn } from "@/lib/utils";
import { projectsApi, type ProjectCreateInput } from "@/services/endpoints";
import type { StoryKind } from "@/types/api";

const MAX_CAST = 4;
const DURATIONS = [30, 45, 60, 90] as const;
const FORMATS = [
  { value: "9:16", name: "Vertical", platform: "generic" },
  { value: "16:9", name: "Landscape", platform: "youtube" },
  { value: "1:1", name: "Square", platform: "generic" },
] as const;

export type ComposerState = {
  text: string;
  kind: StoryKind;
  look: string;
  castIds: string[];
  exactWords: boolean;
  duration: number;
  aspect: (typeof FORMATS)[number]["value"];
};

/** Settings the New video page adds under "More options"; they override the composer's defaults. */
export type ComposerExtras = Omit<Partial<ProjectCreateInput>, "topic" | "story_text" | "auto_produce">;

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <p className="text-xs text-faint">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>{children}</div>
    </div>
  );
}

/**
 * One box for an idea or a whole story, then the few choices that change the video most: made-up or true, the
 * look and the cast. Everything else has a sensible default, so "Make my video" is the only required click.
 */
export function VideoComposer({ initialText = "", initialKind = "fiction", extras, look: lookOverride, onLookChange, children }: {
  initialText?: string;
  initialKind?: StoryKind;
  extras?: ComposerExtras;
  /** Lets the page keep the look in sync with a Story DNA or template it applied. */
  look?: string;
  onLookChange?: (look: string) => void;
  children?: ReactNode;
}) {
  const navigate = useNavigate();
  const characters = useCharacters();
  const [state, setState] = useState<ComposerState>({
    text: initialText, kind: initialKind, look: DEFAULT_LOOK[initialKind], castIds: [], exactWords: false, duration: 45, aspect: "9:16",
  });
  const [lookChosen, setLookChosen] = useState(false);
  const [creatingCharacter, setCreatingCharacter] = useState(false);
  const look = lookOverride ?? state.look;
  const set = (patch: Partial<ComposerState>) => setState((s) => ({ ...s, ...patch }));
  const chooseLook = (value: string) => { setLookChosen(true); set({ look: value }); onLookChange?.(value); };
  const chooseKind = (kind: StoryKind) => {
    set({ kind, ...(lookChosen || lookOverride ? {} : { look: DEFAULT_LOOK[kind] }) });
  };
  const toggleCast = (id: string) =>
    set({ castIds: state.castIds.includes(id) ? state.castIds.filter((x) => x !== id) : [...state.castIds, id].slice(-MAX_CAST) });

  const words = wordCount(state.text);
  const isStory = words >= STORY_MIN_WORDS;
  const tooShort = state.text.trim().length < 3;

  const create = useMutation({
    mutationFn: (autoProduce: boolean) => {
      const format = FORMATS.find((f) => f.value === state.aspect) ?? FORMATS[0];
      const text = state.text.trim();
      return projectsApi.create({
        language: "en", duration_seconds: state.duration, aspect_ratio: format.value, platform: format.platform,
        visual_style: look, story_kind: state.kind, character_ids: state.castIds, auto_produce: autoProduce,
        ...(isStory ? { story_text: text, use_exact_words: state.exactWords } : { topic: text }),
        ...extras,
      });
    },
    onSuccess: (project) => navigate(`/projects/${project.id}`),
  });
  const start = (autoProduce: boolean) => { if (!tooShort) create.mutate(autoProduce); };

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); start(true); }} className="grid gap-6" aria-label="New video">
        <div className="grid gap-2">
          <label htmlFor="composer-text" className="text-sm font-medium text-text">Type an idea, or paste your own story</label>
          <Textarea
            id="composer-text"
            rows={isStory ? 8 : 3}
            value={state.text}
            onChange={(e) => set({ text: e.target.value })}
            placeholder="A shy robot who learns to dance"
            maxLength={6000}
            className="text-base"
          />
          {isStory ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="text-subtle">
                Your story ({words} words).{" "}
                {state.exactWords ? `Narrated word for word: about ${narrationSeconds(words)} s.` : `Adapted to ${state.duration} s, keeping your plot and names.`}
              </span>
              <label className="flex items-center gap-2 text-subtle">
                <Switch checked={state.exactWords} onCheckedChange={(v) => set({ exactWords: v })} aria-label="Use my exact words" />
                Use my exact words
              </label>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-faint">Try:</span>
              {EXAMPLES.map((ex) => (
                <button key={ex.text} type="button" onClick={() => { set({ text: ex.text }); chooseKind(ex.kind); }}
                  className="rounded-full border border-line px-3 py-1 text-subtle hover:border-line-strong hover:text-text">
                  {ex.text}
                </button>
              ))}
            </div>
          )}
        </div>
  
        <Group label="Kind of video">
          {KINDS.map((k) => (
            <Choice key={k.value} selected={state.kind === k.value} onSelect={() => chooseKind(k.value)}>
              <span className="block text-text">{k.name}</span>
              <span className="block text-xs text-faint">{k.note}</span>
            </Choice>
          ))}
        </Group>
  
        <Group label="Look">
          {LOOKS.map((l) => (
            <Choice key={l.value} selected={look === l.value} onSelect={() => chooseLook(l.value)}>
              <span className="block text-text">{l.name}</span>
              <span className="block text-xs text-faint">{l.note}</span>
            </Choice>
          ))}
        </Group>
  
        <Group label={`Characters (optional, up to ${MAX_CAST})`}>
          {(characters.data ?? []).map((c) => {
            const on = state.castIds.includes(c.id);
            return (
              <button key={c.id} type="button" aria-pressed={on} onClick={() => toggleCast(c.id)}
                className={cn("flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm", on ? "border-uv bg-uv/10 text-text" : "border-line text-subtle hover:border-line-strong hover:text-text")}>
                <CharacterAvatar character={c} className="size-7 text-[11px]" />
                {c.name}
              </button>
            );
          })}
          <button type="button" onClick={() => setCreatingCharacter(true)}
            className="flex items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 py-1.5 text-sm text-subtle hover:border-uv hover:text-uv">
            <Plus className="size-3.5" aria-hidden /> New character
          </button>
        </Group>
  
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          {!(isStory && state.exactWords) && (
            <Group label="Length">
              {DURATIONS.map((d) => <Choice key={d} selected={state.duration === d} onSelect={() => set({ duration: d })} className="px-2.5 py-1.5">{d} s</Choice>)}
            </Group>
          )}
          <Group label="Format">
            {FORMATS.map((f) => <Choice key={f.value} selected={state.aspect === f.value} onSelect={() => set({ aspect: f.value })} className="px-2.5 py-1.5">{f.name}</Choice>)}
          </Group>
        </div>
  
        {children}
  
        {create.error ? <ErrorNotice error={create.error} /> : null}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button type="submit" size="lg" disabled={tooShort || create.isPending}>
            <Sparkles className="size-4" /> {create.isPending ? "Starting…" : "Make my video"}
          </Button>
          <button type="button" disabled={tooShort || create.isPending} onClick={() => start(false)}
            className="text-sm text-subtle underline-offset-4 hover:text-text hover:underline disabled:opacity-50">
            Review the script before rendering
          </button>
        </div>
      </form>
      {/* Outside the form: a dialog's submit must never also submit the video. */}
      <CharacterDialog
        open={creatingCharacter}
        onOpenChange={setCreatingCharacter}
        defaultStyle={look}
        onCreated={(c) => setState((s) => ({ ...s, castIds: [...s.castIds, c.id].slice(-MAX_CAST) }))}
      />
    </>
  );
}
