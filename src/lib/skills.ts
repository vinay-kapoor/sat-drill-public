export type Section = "rw" | "math";

export type Skill = {
  id: string;
  label: string;
  section: Section;
  /** 1 = highest priority. Used to weight recommendations. */
  priority: number;
  /** Shown to the student on the skill picker. */
  blurb: string;
  /**
   * What the student tends to get wrong in this skill — fed to the question generator so
   * distractors target those mistakes. The defaults are common SAT errors; replace them with
   * your student's actual mistakes (see "Personalizing" in the README).
   */
  knownPattern: string;
  /** Instructions for generating questions in this skill. */
  generation: string;
};

export const SKILLS: Skill[] = [
  {
    id: "coord-geometry",
    label: "Coordinate geometry",
    section: "math",
    priority: 1,
    blurb: "Intercepts, slopes, parallel lines, intersections, shifts",
    knownPattern:
      "Common errors: takes the constant term as the x-intercept instead of setting y=0; mixes up which coordinate is zero at an intercept; shifts a graph the wrong direction (f(x)+k vs f(x+k)); has no method for 'no solution' systems (parallel lines, equal slopes); doesn't recognize that 'points of intersection' means solving the system.",
    generation:
      "Linear equations and lines in the xy-plane: finding x- and y-intercepts (including from exponential forms like f(x)=12(1/4)^x - 3), slope from two points or a table, parallel/perpendicular slopes, systems with no solution or infinitely many, number of intersection points between a line and a curve, vertical shifts of a graph (y=f(x)+k), and reading a line's equation from described intercepts. Never require a figure; describe all points and lines in words.",
  },
  {
    id: "answer-the-question",
    label: "Answer the question asked",
    section: "math",
    priority: 2,
    blurb: "Multi-step algebra where the last step is easy to skip",
    knownPattern:
      "Common errors: solves correctly, then reports the wrong quantity, such as x when asked for y, the maximum value f(x) when asked for the x where it occurs, or an intermediate constant instead of the final one.",
    generation:
      "Algebra and functions where the question asks for a quantity that is one step past the natural stopping point: 'what is the y-value', 'for what x does f reach its maximum', 'what is the value of 3(a-2)' after solving for a, 'what is c' where a factoring step reveals c. Make the distractors include the intermediate quantity the student would get if they stopped early.",
  },
  {
    id: "geometry-formulas",
    label: "Geometry formulas and scaling",
    section: "math",
    priority: 3,
    blurb: "Volume, circles, similar figures, right triangles",
    knownPattern:
      "Common errors: skips volume questions when the formula isn't remembered; sets up proportional scaling backwards (decrease instead of increase); misreads a described graph (speed vs time, distance vs time).",
    generation:
      "Cylinder/cone/sphere volume solving for a dimension, circle arc length and sector area from a central angle, similar triangles and proportional scaling of dimensions, 30-60-90 and 45-45-90 triangles, perimeter with radicals. Describe every figure completely in words; never say 'the figure shows'.",
  },
  {
    id: "modeling",
    label: "Word problems and modeling",
    section: "math",
    priority: 4,
    blurb: "Piecewise rates, mean/median, percent change",
    knownPattern:
      "Common errors: forgets to account for the overlap in a piecewise rate (e.g. one hourly rate for the first 40 hours, a higher one after); arithmetic slips in mean/median setups.",
    generation:
      "Build a linear or piecewise function from a real-world description, mean/median/data-set reasoning with a missing value, percent change and exponential growth/decay models, interpreting a coefficient or constant in context.",
  },
  {
    id: "vocab-in-context",
    label: "Words in context",
    section: "rw",
    priority: 1,
    blurb: "Fill-in-the-blank vocabulary in short passages",
    knownPattern:
      "Common errors: picks the word that matches the passage's topic or mood instead of the sentence's logical clue; misses contrast cues and parallel structure; picks a look-alike word (mending vs merging).",
    generation:
      "A 2-4 sentence passage (literary or informational) with one blank. The correct answer must be determined by a specific logical clue in the sentence — a contrast word, a parallel structure, a definition-in-context, or a cause/effect. Include one distractor that matches the passage's mood or topic but not the sentence logic, and one that is a near-synonym that is slightly wrong in register or precision. Hard-module difficulty: words like 'epicenter', 'tedious', 'conjectures', 'prudent'.",
  },
  {
    id: "function-purpose",
    label: "Function of a sentence",
    section: "rw",
    priority: 2,
    blurb: "What a sentence does in the passage, not what it says",
    knownPattern:
      "Common errors: describes what the sentence says instead of the job it does in the passage's structure; goes beyond the text; picks the choice that restates the sentence's content rather than its role relative to the main claim.",
    generation:
      "A short passage (3-5 sentences) where one sentence is marked with [[ ]] brackets. Ask 'Which choice best describes the function of the bracketed sentence in the text as a whole?' Correct answer names the sentence's role (supports the main idea with an example, introduces a counterpoint, qualifies an earlier claim, transitions to a new subject). Distractors: one that accurately restates the sentence's content but not its function, one that overreaches beyond the text, one that describes a different sentence's role.",
  },
  {
    id: "claim-evidence",
    label: "Support a claim",
    section: "rw",
    priority: 3,
    blurb: "Which finding supports the hypothesis; logical completion",
    knownPattern:
      "Common errors: doesn't lock onto exactly which claim needs support (supports one party when the question asks about another's objection); ignores a pivot like 'Even so...'; falls for absolute words ('all', 'only') on data questions.",
    generation:
      "A short passage stating a researcher's or group's claim, sometimes with a competing claim, ending in 'Which finding, if true, would most directly support [X's] claim?' or 'Which choice most logically completes the text?' Make one distractor support the opposing party's claim, one contain an absolute word ('all', 'only', 'never') not warranted by the text, and one that is related but doesn't bear on the claim. Occasionally include a small data table described in text.",
  },
  {
    id: "transitions",
    label: "Transitions",
    section: "rw",
    priority: 4,
    blurb: "Addition vs contrast vs restatement vs cause",
    knownPattern:
      "Common errors: picks a contrast transition where ideas are being stacked (needs 'Furthermore'); picks an example transition where the sentence restates the previous one (needs 'In other words').",
    generation:
      "A 2-3 sentence passage with a blank at the start of the last sentence. Ask which transition is most logical. Vary the relationship: addition, contrast, restatement, cause/effect, example, sequence. Distractors should each represent a clearly different relationship.",
  },
  {
    id: "synthesis",
    label: "Rhetorical synthesis",
    section: "rw",
    priority: 5,
    blurb: "Use the notes to accomplish a stated goal",
    knownPattern:
      "Common errors: includes accurate but irrelevant information that doesn't serve the stated goal.",
    generation:
      "A bulleted set of 5-6 student notes on a topic, then 'The student wants to [specific goal]. Which choice most effectively uses relevant information from the notes to accomplish this goal?' Distractors: accurate sentences that serve a different goal, or that mix in an irrelevant note.",
  },
];

export const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s]));

export const SECTION_LABEL: Record<Section, string> = {
  rw: "Reading & Writing",
  math: "Math",
};
