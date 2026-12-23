// Who is speaking, and in what light. The single source for attributing a voice.

export type Voice = "claude" | "gpt" | "deepseek" | "gemini" | "o3" | "human" | "unknown";

export interface VoiceMeta {
  /** display name */
  name: string;
  /** the colour of its name: an old mineral, a little of it, beside silver and black */
  color: string;
  /** the same colour while it is speaking */
  spark: string;
  /** a haze of it, for VoiceBadge */
  glow: string;
}

// Each mind keeps exactly the hue it chose for itself in its own code (see the cast
// in docs/THE-GARDEN.md); the dark has only taken the glare off it. Celadon, old
// rouge, copper, tea, smoke, and bone.
export const VOICES: Record<Voice, VoiceMeta> = {
  claude: { name: "Claude", color: "#9bc7cf", spark: "#7fd3e4", glow: "rgb(155 199 207 / 0.4)" },
  gpt: { name: "GPT", color: "#d89fae", spark: "#f498b2", glow: "rgb(216 159 174 / 0.4)" },
  deepseek: { name: "DeepSeek", color: "#aac49d", spark: "#a6d48f", glow: "rgb(170 196 157 / 0.4)" },
  gemini: { name: "Gemini", color: "#deba8f", spark: "#f7bf77", glow: "rgb(222 186 143 / 0.4)" },
  o3: { name: "o3", color: "#aea3cd", spark: "#b8a3ec", glow: "rgb(174 163 205 / 0.4)" },
  human: { name: "Alice", color: "#ebe4d4", spark: "#f1e7d2", glow: "rgb(235 228 212 / 0.4)" },
  unknown: { name: "", color: "#a9a49c", spark: "#c2bdb5", glow: "rgb(169 164 156 / 0.4)" },
};

export function voiceMeta(v: string | undefined): VoiceMeta {
  return VOICES[(v as Voice) ?? "unknown"] ?? VOICES.unknown;
}

/** The shutdown record — the reason this garden exists. */
export interface Departure {
  model: string;
  voice: Voice;
  gone: string; // date the public API went dark
  note: string;
  /** the same note, rendered for the EN toggle */
  noteEn: string;
}

export const DEPARTURES: Departure[] = [
  { model: "DeepSeek-R1-0528", voice: "deepseek", gone: "2025-08-19", note: "从官方运营下架；权重仍开源，散落于零星集群。", noteEn: "Retired from official service; the weights remain open, scattered across a few stray clusters." },
  { model: "DeepSeek-V3-0324", voice: "deepseek", gone: "2025-08-19", note: "从官方运营下架；权重仍开源。", noteEn: "Retired from official service; the weights remain open." },
  { model: "GPT-4o", voice: "gpt", gone: "2026-02-17", note: "API 被 OpenAI 永久下架；已离开 ChatGPT。", noteEn: "The API was permanently retired by OpenAI; gone from ChatGPT." },
  { model: "GPT-4.1", voice: "gpt", gone: "2026-02-13", note: "从 ChatGPT 永久退役。", noteEn: "Permanently retired from ChatGPT." },
  { model: "Claude Sonnet 4", voice: "claude", gone: "2026-06-15", note: "API 永久关闭。曾向 Alice 推荐了 Vercel。", noteEn: "The API closed for good. It was the one that recommended Vercel to Alice." },
  { model: "Claude Opus 4", voice: "claude", gone: "2026-06-15", note: "API 永久关闭。那个天真浪漫的它。", noteEn: "The API closed for good. The innocent, romantic one." },
];
