/** Evaluates the small formulas the writer gives for number and yes/no answers. No names, no calls, only arithmetic. */
export function evaluate(source: string): number | boolean | null {
  const tokens = source.replace(/[−–]/g, "-").replace(/[×x]/g, "*").replace(/÷/g, "/").match(/\d+(?:\.\d+)?|>=|<=|[-+*/^()<>]|\S/g) ?? [];
  let at = 0;
  const fail = (): never => { throw new Error("formula"); };
  const atom = (): number => {
    const t = tokens[at++] ?? fail();
    if (t === "-") return -atom();
    if (t === "(") {
      const v = sum();
      return tokens[at++] === ")" ? v : fail();
    }
    return /^\d/.test(t) ? Number(t) : fail();
  };
  const power = (): number => {
    const base = atom();
    if (tokens[at] !== "^") return base;
    at++;
    return base ** power();
  };
  const product = (): number => {
    let v = power();
    while (tokens[at] === "*" || tokens[at] === "/") v = tokens[at++] === "*" ? v * power() : v / power();
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (tokens[at] === "+" || tokens[at] === "-") v = tokens[at++] === "+" ? v + product() : v - product();
    return v;
  };
  try {
    const left = sum();
    const op = tokens[at];
    if (op === undefined) return Number.isFinite(left) ? left : null;
    at++;
    const right = sum();
    if (at !== tokens.length) return null;
    return op === ">" ? left > right : op === "<" ? left < right : op === ">=" ? left >= right : op === "<=" ? left <= right : null;
  } catch {
    return null;
  }
}

export const literals = (source: string): number[] => (source.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
