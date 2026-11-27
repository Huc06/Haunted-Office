export interface DecisionFileEntry {
  guard: string;
  reason: string;
  line: number;
}

export class DecisionFileError extends Error {
  constructor(
    public readonly line: number,
    message: string,
  ) {
    super(`Decision file line ${line}: ${message}`);
    this.name = "DecisionFileError";
  }
}

/** Parses non-comment `guard | reason` lines while preserving their source lines. */
export function parseDecisionFile(contents: string): DecisionFileEntry[] {
  const decisions: DecisionFileEntry[] = [];

  for (const [index, rawLine] of contents.split(/\r?\n/u).entries()) {
    const line = index + 1;
    const trimmed = rawLine.trim();
    if (trimmed.length === 0 || trimmed.startsWith("#")) continue;

    const delimiter = rawLine.indexOf("|");
    if (delimiter === -1) {
      throw new DecisionFileError(line, "expected a `guard | reason` entry.");
    }

    const guard = rawLine.slice(0, delimiter).trim();
    const reason = rawLine.slice(delimiter + 1).trim();
    if (guard.length === 0 || reason.length === 0) {
      throw new DecisionFileError(line, "guard and reason must both be non-empty.");
    }

    decisions.push({ guard, reason, line });
  }

  return decisions;
}
