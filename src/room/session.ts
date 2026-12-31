import { calibration } from "../calibration.ts";
import type { Question } from "../pipeline/types.ts";

/** One row of the closing concept map. `name` sits on the seam, so each phone shows half of it. */
export interface Concept { name: string; left: string; right: string }
export interface Session { title: string; items: { question: Question; concept: Concept }[] }

const pick = (name: string, concept: Concept) => ({ question: calibration.find((c) => c.name === name && c.shouldPass)!.question, concept });

/** Three questions that passed the one-sided test, so a demo never waits for the AI. */
export const demoSession: Session = {
  title: "Demo",
  items: [
    pick("2NF, trial 4", { name: "2NF", left: "Kunci gabungan", right: "Aturan bisnis" }),
    pick("elasticity, trial 2", { name: "LABA", left: "Harga dan biaya", right: "Jumlah terjual" }),
    pick("TCP loss, trial 4", { name: "ACK", left: "Ukuran segmen", right: "Segmen hilang" }),
  ],
};
