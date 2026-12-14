import { SKILLS, type Skill } from "./skills";

/** How often a skill should come up in the drill rotation. Set weekly by the parent. */
export type FocusLevel = "off" | "maintenance" | "normal" | "heavy";

export const FOCUS_LEVELS: FocusLevel[] = ["off", "maintenance", "normal", "heavy"];

export const FOCUS_MULTIPLIER: Record<FocusLevel, number> = {
  off: 0,
  maintenance: 0.2,
  normal: 1,
  heavy: 3,
};

export const FOCUS_LABEL: Record<FocusLevel, string> = {
  off: "Off",
  maintenance: "Maintain",
  normal: "Normal",
  heavy: "Heavy",
};

export const FOCUS_BLURB: Record<FocusLevel, string> = {
  off: "never comes up",
  maintenance: "roughly 1 question in 15",
  normal: "regular rotation",
  heavy: "about 3× a normal skill",
};

export type FocusWeights = Record<string, FocusLevel>;

/**
 * Until the parent sets weights, fall back to the priority baked into the
 * original error log so behaviour matches what the app did before.
 */
export function defaultWeight(skill: Skill): FocusLevel {
  if (skill.priority <= 1) return "heavy";
  if (skill.priority <= 3) return "normal";
  return "maintenance";
}

export function defaultWeights(): FocusWeights {
  return Object.fromEntries(SKILLS.map((s) => [s.id, defaultWeight(s)]));
}

export function levelOf(weights: FocusWeights, skill: Skill): FocusLevel {
  return weights[skill.id] ?? defaultWeight(skill);
}

/** Drop unknown ids, fill in missing ones, coerce anything invalid. */
export function normalizeWeights(input: unknown): FocusWeights {
  const raw = (input ?? {}) as Record<string, unknown>;
  const out: FocusWeights = {};
  for (const s of SKILLS) {
    const v = raw[s.id];
    out[s.id] = FOCUS_LEVELS.includes(v as FocusLevel) ? (v as FocusLevel) : defaultWeight(s);
  }
  // Everything off would leave the drill with nothing to serve.
  if (SKILLS.every((s) => out[s.id] === "off")) return defaultWeights();
  return out;
}
