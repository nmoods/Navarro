import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Page } from "@/app/AppShell";
import { AudioButton, Field, PageHeader, ProviderBanner } from "@/components/common";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Choice } from "@/features/video-generator/Choice";
import { VideoComposer, type ComposerExtras } from "@/features/video-generator/VideoComposer";
import { keys, useOptions } from "@/hooks/queries";
import { label } from "@/lib/format";
import { cn } from "@/lib/utils";
import { creativeApi } from "@/services/endpoints";
import type { CaptionStyle, StoryKind, Template } from "@/types/api";

type Advanced = {
  language: string;
  story_tone: string | null;
  voice_id: string;
  voice_speed: number;
  caption_animation: NonNullable<CaptionStyle["animation"]>;
  music_mood: string;
  sfx_enabled: boolean;
  fact_check_enabled: boolean;
  story_dna_id: string | null;
};

const DEFAULTS: Advanced = {
  language: "en", story_tone: null, voice_id: "am_michael", voice_speed: 1, caption_animation: "karaoke", music_mood: "auto",
  sfx_enabled: true, fact_check_enabled: true, story_dna_id: null,
};

function SelectField({ value, onChange, items, id }: { value: string; onChange: (v: string) => void; items: { value: string; label: string }[]; id: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{items.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

type TemplateConfig = {
  visual_style?: string; story_tone?: string; voice_id?: string; story_kind?: StoryKind;
  caption_style?: { animation?: Advanced["caption_animation"] }; music?: { mood?: string };
};

/** A template only sets starting values; everything stays editable. */
function fromTemplate(template: Template | undefined): { advanced: Advanced; look?: string; kind: StoryKind } {
  const c = (template?.config ?? {}) as TemplateConfig;
  return {
    look: c.visual_style,
    kind: c.story_kind ?? "fiction",
    advanced: {
      ...DEFAULTS,
      ...(c.story_tone ? { story_tone: c.story_tone } : {}),
      ...(c.voice_id ? { voice_id: c.voice_id } : {}),
      ...(c.caption_style?.animation ? { caption_animation: c.caption_style.animation } : {}),
      ...(c.music?.mood ? { music_mood: c.music.mood } : {}),
    },
  };
}

function toExtras(a: Advanced): ComposerExtras {
  return {
    language: a.language, voice_id: a.voice_id, voice_speed: a.voice_speed, caption_style: { animation: a.caption_animation },
    music: a.music_mood === "auto" ? { enabled: true } : a.music_mood === "none" ? { enabled: false } : { enabled: true, mood: a.music_mood },
    sfx_enabled: a.sfx_enabled, fact_check_enabled: a.fact_check_enabled, story_dna_id: a.story_dna_id,
    ...(a.story_tone ? { story_tone: a.story_tone } : {}),
  };
}

export default function CreateVideoPage() {
  const [params] = useSearchParams();
  const templateId = params.get("template");
  const templates = useQuery({ queryKey: keys.templates, queryFn: creativeApi.templates });
  const template = templates.data?.find((x) => x.id === templateId);
  const waiting = Boolean(templateId) && templates.isPending;
  return (
    <Page>
      <PageHeader title="New video" description="Type an idea or paste a story, pick a look and your characters, and NouVid writes, draws, voices and edits the video. You can change anything afterwards." />
      <ProviderBanner />
      {template ? (
        <p className="-mt-4 mb-6 text-sm text-subtle">Starting from the “{template.name}” template. <Link to="/create" className="text-uv hover:underline">Start blank</Link></p>
      ) : templates.data?.length ? (
        <nav aria-label="Templates" className="-mt-4 mb-6 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-faint">Start from:</span>
          {templates.data.map((t) => (
            <Link key={t.id} to={`/create?template=${t.id}`} className="rounded-full border border-line px-3 py-1 text-subtle hover:border-line-strong hover:text-text">{t.name}</Link>
          ))}
        </nav>
      ) : null}
      {/* Keyed by template: its values are the form's starting values, so a later refetch never overwrites edits. */}
      {waiting ? <p className="text-sm text-faint">Loading the template…</p> : <CreateForm key={template?.id ?? "blank"} template={template} topic={params.get("topic") ?? ""} />}
    </Page>
  );
}

function CreateForm({ template, topic }: { template: Template | undefined; topic: string }) {
  const [start] = useState(() => fromTemplate(template));
  const [moreOpen, setMoreOpen] = useState(false);
  const [advanced, setAdvanced] = useState<Advanced>(start.advanced);
  const [look, setLook] = useState<string | undefined>(start.look);
  const options = useOptions();
  const voices = useQuery({ queryKey: keys.voices, queryFn: creativeApi.voices, enabled: moreOpen });
  const dna = useQuery({ queryKey: keys.dna, queryFn: creativeApi.dna });
  const set = (patch: Partial<Advanced>) => setAdvanced((a) => ({ ...a, ...patch }));

  const applyDna = (id: string | null) => {
    const profile = dna.data?.find((d) => d.id === id);
    set({ story_dna_id: id });
    if (!profile) return;
    setLook(profile.visual_style);
    set({
      story_tone: profile.tone, voice_id: profile.voice_id, voice_speed: profile.voice_speed,
      ...(profile.caption_style.animation ? { caption_animation: profile.caption_style.animation } : {}),
      ...(profile.music_preferences.mood ? { music_mood: profile.music_preferences.mood } : {}),
    });
  };

  const o = options.data;
  const opts = (values: string[] | undefined) => (values ?? []).map((x) => ({ value: x, label: label(x) }));
  const a = advanced;

  return (
    <div>
      <VideoComposer initialText={topic} initialKind={start.kind} extras={toExtras(a)} look={look} onLookChange={setLook}>
        <section className="rounded-xl border border-line">
          <button type="button" onClick={() => setMoreOpen((x) => !x)} aria-expanded={moreOpen} aria-controls="more-options" className="flex w-full items-center justify-between px-5 py-4 text-left text-sm">
            <span>
              <span className="text-text">More options</span>
              <span className="ml-2 text-faint">Voice, tone, captions, music, language, more looks</span>
            </span>
            <ChevronDown className={cn("size-4 text-subtle transition-transform", moreOpen && "rotate-180")} aria-hidden />
          </button>
          {moreOpen && (
            <div id="more-options" className="grid gap-6 border-t border-line p-5">
              {dna.data && dna.data.length > 0 && (
                <Field label="Story DNA" hint="Applies a saved channel identity: style, voice, captions and music.">
                  <div className="flex flex-wrap gap-2">
                    <Choice selected={!a.story_dna_id} onSelect={() => applyDna(null)}>None</Choice>
                    {dna.data.map((d) => <Choice key={d.id} selected={a.story_dna_id === d.id} onSelect={() => applyDna(d.id)}>{d.name}</Choice>)}
                  </div>
                </Field>
              )}
              <Field label="Every look" htmlFor="all-looks">
                <SelectField id="all-looks" value={look ?? ""} onChange={setLook} items={opts(o?.visual_styles)} />
              </Field>
              <Field label="Narrator voice" htmlFor="voice" hint={voices.error ? "Voices are unavailable until Kokoro is installed." : undefined}>
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <SelectField
                      id="voice"
                      value={a.voice_id}
                      onChange={(x) => set({ voice_id: x })}
                      items={(voices.data ?? [{ id: a.voice_id, name: a.voice_id, accent: "", gender: "", language: "" }])
                        .filter((x) => !x.language || x.language === a.language)
                        .map((x) => ({ value: x.id, label: x.accent ? `${x.name}, ${x.accent} ${x.gender}` : x.name }))}
                    />
                  </div>
                  <AudioButton label="voice sample" load={() => creativeApi.previewVoice({ voice_id: a.voice_id, speed: a.voice_speed, language: a.language, text: "Every story starts with a single moment." })} />
                </div>
              </Field>
              <Field label={`Speaking speed: ${a.voice_speed.toFixed(2)}×`}>
                <Slider min={0.7} max={1.4} step={0.05} value={[a.voice_speed]} onValueChange={([x]) => set({ voice_speed: x })} aria-label="Speaking speed" />
              </Field>
              <div className="grid gap-6 sm:grid-cols-2">
                <Field label="Story tone" htmlFor="tone" hint="Leave on Automatic to match the kind of video.">
                  <SelectField id="tone" value={a.story_tone ?? "auto"} onChange={(x) => set({ story_tone: x === "auto" ? null : x })}
                    items={[{ value: "auto", label: "Automatic" }, ...opts(o?.story_tones)]} />
                </Field>
                <Field label="Language" htmlFor="language" hint="Narration language. Voices are matched to it.">
                  <SelectField id="language" value={a.language} onChange={(x) => set({ language: x })} items={(o?.languages ?? []).map((l) => ({ value: l.code, label: l.name }))} />
                </Field>
                <Field label="Caption animation" htmlFor="captions">
                  <SelectField id="captions" value={a.caption_animation} onChange={(x) => set({ caption_animation: x as Advanced["caption_animation"] })} items={opts(o?.caption_animations)} />
                </Field>
              </div>
              <Field label="Music" hint="Scores are composed locally for each video and are royalty-free.">
                <div className="flex flex-wrap gap-2">
                  <Choice selected={a.music_mood === "auto"} onSelect={() => set({ music_mood: "auto" })}>Match the story</Choice>
                  {(o?.music_moods ?? []).map((m) => <Choice key={m} selected={a.music_mood === m} onSelect={() => set({ music_mood: m })}>{label(m)}</Choice>)}
                </div>
              </Field>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={a.sfx_enabled} onCheckedChange={(v) => set({ sfx_enabled: v })} aria-label="Sound effects" />
                Add sound effects for transitions and atmosphere
              </label>
              <label className="flex items-start gap-3 text-sm">
                <Switch checked={a.fact_check_enabled} onCheckedChange={(v) => set({ fact_check_enabled: v })} aria-label="Fact check" />
                <span><span className="text-text">Check facts against sources</span><br /><span className="text-faint">For true stories only: claims are checked against Wikipedia.</span></span>
              </label>
            </div>
          )}
        </section>
      </VideoComposer>
      <p className="mt-4 text-sm text-faint">You can leave this page while it works. The finished video opens in the editor.</p>
    </div>
  );
}
