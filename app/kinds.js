// What kind of change a commit is, from its message. The kind picks the enemy's shape and
// the power it gives when it is merged into your history.
export const KINDS = ["feat", "fix", "perf", "test", "docs", "ci", "refactor", "merge", "chore"];

export function kindOf(message, parents = 1) {
  const m = String(message ?? "").split("\n")[0].trim(), low = m.toLowerCase();
  if (parents > 1 || /^merge (pull request|branch|remote)/i.test(m)) return "merge";
  const head = /^(\w+)(\([^)]*\))?!?:/.exec(low)?.[1];
  const named = { feat: "feat", feature: "feat", fix: "fix", bugfix: "fix", hotfix: "fix", perf: "perf", test: "test", tests: "test", docs: "docs", doc: "docs",
    ci: "ci", build: "ci", refactor: "refactor", style: "refactor", chore: "chore", revert: "fix" }[head];
  if (named) return named;
  if (/\b(fix|fixes|fixed|bug|repair|correct)\b/.test(low)) return "fix";
  if (/\b(faster|speed|perf|optimi[sz]e|cache)\b/.test(low)) return "perf";
  if (/\b(test|tests|check|checks|spec)\b/.test(low)) return "test";
  if (/\b(readme|docs?|documentation|guide|explain|typo)\b/.test(low)) return "docs";
  if (/\b(ci|workflow|actions|pipeline|build|release|deploy|pages)\b/.test(low)) return "ci";
  if (/\b(refactor|rename|move|clean|tidy|simplify|split)\b/.test(low)) return "refactor";
  if (/\b(add|adds|added|new|support|implement|introduce|make|let)\b/.test(low)) return "feat";
  return "chore";
}

/** A commit message as the game shows it: a merge says which pull request, and not the branch. */
export function pretty(message) {
  const m = /^Merge pull request #(\d+) from \S+/i.exec(message);
  return m ? `Merge pull request #${m[1]}` : message;
}
