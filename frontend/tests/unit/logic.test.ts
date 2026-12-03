import { describe, expect, it } from "vitest";
import { registerSchema } from "@/features/auth/AuthPages";
import { planTimeline } from "@/features/editor/editorStore";
import { DEFAULT_LOOK, STORY_MIN_WORDS, narrationSeconds, wordCount } from "@/features/video-generator/looks";
import { isTerminal, label, timecode } from "@/lib/format";
import { scene } from "./fixtures";

describe("format helpers", () => {
  it("humanises enum values", () => {
    expect(label("slow_zoom_in")).toBe("Slow zoom in");
    expect(label("9:16")).toBe("Vertical 9:16");
    expect(label("historical_map")).toBe("Animated map");
  });
  it("formats timecode", () => {
    expect(timecode(74.34)).toBe("01:14.3");
    expect(timecode(5, false)).toBe("00:05");
  });
  it("knows terminal job states", () => {
    expect(isTerminal("completed")).toBe(true);
    expect(isTerminal("rendering")).toBe(false);
  });
});

describe("planTimeline mirrors the backend renderer", () => {
  it("overlaps transitions and keeps narration from colliding", () => {
    const scenes = [
      scene({ transition: "cut", narration_seconds: 4 }),
      scene({ transition: "crossfade", narration_seconds: 3 }),
      scene({ transition: "cut", narration_seconds: 2 }),
    ];
    const { blocks, total } = planTimeline(scenes);
    // scene 1: 0.18 + 4 + 0.3 = 4.48
    expect(blocks[0].duration).toBeCloseTo(4.48);
    // scene 2 starts 0.55s early (crossfade overlap)
    expect(blocks[1].start).toBeCloseTo(4.48 - 0.55);
    // its narration starts after the previous narration ended
    expect(blocks[1].narrationStart).toBeGreaterThan(blocks[0].narrationStart + 4);
    expect(total).toBeCloseTo(blocks[2].start + blocks[2].duration);
  });
  it("respects minimum durations and estimates unvoiced scenes", () => {
    const { blocks } = planTimeline([scene({ narration: "short", duration_override: 6 })]);
    expect(blocks[0].duration).toBe(6);
    expect(blocks[0].estimated).toBe(true);
  });
});

describe("form validation", () => {
  it("requires strong passwords", () => {
    expect(registerSchema.safeParse({ display_name: "A", email: "a@b.co", password: "short" }).success).toBe(false);
    expect(registerSchema.safeParse({ display_name: "A", email: "a@b.co", password: "alllowercaseletters" }).success).toBe(false);
    expect(registerSchema.safeParse({ display_name: "A", email: "a@b.co", password: "Good-Password-1" }).success).toBe(true);
  });
});

describe("composer", () => {
  it("treats long text as the creator's own story and short text as an idea", () => {
    expect(wordCount("  A shy robot   who dances ")).toBe(5);
    expect(wordCount("")).toBe(0);
    const story = Array.from({ length: STORY_MIN_WORDS }, (_, i) => `word${i}`).join(" ");
    expect(wordCount(story)).toBe(STORY_MIN_WORDS);
  });
  it("estimates narration length at the voice's pace", () => {
    expect(narrationSeconds(245)).toBe(100);
  });
  it("starts made-up stories animated and true stories cinematic", () => {
    expect(DEFAULT_LOOK.fiction).toBe("animation_3d");
    expect(DEFAULT_LOOK.factual).toBe("cinematic_documentary");
  });
});
