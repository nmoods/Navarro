import type { StoryKind } from "@/types/api";

/** The looks offered up front. Every other style stays available under "More options". */
export const LOOKS = [
  { value: "cartoon", name: "Cartoon", note: "Flat colours, bold outlines" },
  { value: "animation_3d", name: "3D animation", note: "Soft, rounded, film-like" },
  { value: "anime", name: "Anime", note: "Cel-shaded, vibrant" },
  { value: "illustrated", name: "Storybook", note: "Painted illustration" },
  { value: "cinematic_documentary", name: "Cinematic", note: "Dramatic, real-world" },
  { value: "photorealistic", name: "Realistic", note: "Like a photograph" },
] as const;

/** The look a new video starts with, until the creator picks one. */
export const DEFAULT_LOOK: Record<StoryKind, string> = { fiction: "animation_3d", factual: "cinematic_documentary" };

export const KINDS: { value: StoryKind; name: string; note: string }[] = [
  { value: "fiction", name: "Made-up story", note: "Characters, adventures, fairy tales" },
  { value: "factual", name: "True story or facts", note: "Researched and fact-checked" },
];

export const EXAMPLES: { text: string; kind: StoryKind }[] = [
  { text: "A shy robot who learns to dance", kind: "fiction" },
  { text: "A dragon who is afraid of fire", kind: "fiction" },
  { text: "Why octopuses have three hearts", kind: "factual" },
  { text: "How Venice was built on water", kind: "factual" },
  { text: "Two rival bakers who must save the town festival", kind: "fiction" },
];

/** Long text with several sentences is treated as the creator's own story rather than an idea. */
export const STORY_MIN_WORDS = 40;

export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** Seconds of narration at the voice's natural pace (matches the backend's 2.45 words per second). */
export function narrationSeconds(words: number): number {
  return Math.round(words / 2.45);
}
