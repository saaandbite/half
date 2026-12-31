export type Kind = "concept" | "calculation" | "process";
export type PartType = "number" | "set" | "choice" | "yesno";
export type Side = "A" | "B" | "AB";

export interface Fact {
  id: string;
  text: string;
  /** A fact that breaks the memorised or common-sense answer (the ★ facts). */
  twist: boolean;
}

export interface Part {
  id: string;
  label: string;
  type: PartType;
  /** Candidates shown on both phones. Empty for numbers. */
  options: string[];
  /** One value, except for sets. */
  key: string[];
}

export interface Question {
  kind: Kind;
  prompt: string;
  cardA: Fact[];
  cardB: Fact[];
  parts: Part[];
  explanation: string;
  /** Facts the key depends on; must include both cards. */
  keyFacts: string[];
  /** Sentence copied from the student's material that this question practises. */
  sourceQuote: string;
  /** Labels for the closing picture. Written by the generator; the ready-made set has its own. */
  name?: string;
  leftLabel?: string;
  rightLabel?: string;
}

export interface PartAnswer { id: string; value: string[] }

export interface Run {
  side: Side;
  round: number;
  answers: PartAnswer[];
  /** Ids of the parts answered correctly. */
  correct: string[];
  share: number;
}

export interface Verdict {
  passed: boolean;
  reason: string;
  runs: Run[];
  /** As tested; its key may differ from the draft if `keyChanged`. */
  question: Question;
  keyChanged: boolean;
}
