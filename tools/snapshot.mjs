// node tools/snapshot.mjs [out.json]: what the level is made of. The newest commits on the
// default branch of every public cobolverse repository, whether CI passed for each, and the
// organization's public events (stars, releases, issues, pull requests, new repositories).
// GITHUB_TOKEN is used when it is set; the data is all public either way.
import { writeFile } from "node:fs/promises";
import { kindOf } from "../app/kinds.js";

const ORG = process.env.ORG || "cobolverse", KEEP = +(process.env.KEEP || 260), PER_REPO = 60;
const token = process.env.GITHUB_TOKEN;
// Words to keep out of the level, so that a surprise stays a surprise: a commit, event or repository whose
// text has a word whose SHA-256 starts with one of these is left out. HIDE adds more words, comma-separated.
import { createHash } from "node:crypto";
const SECRET = new Set(["69402542d835755c", "572e31f55b6ac1b1", "02ab7f6930e18ab2"]);
const HIDE = (process.env.HIDE ?? "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
const sha = (w) => createHash("sha256").update(w).digest("hex").slice(0, 16);
const hidden = (...texts) => texts.some((t) => {
  const low = String(t ?? "").toLowerCase(), words = low.split(/[^a-z0-9-]+/).filter(Boolean);
  return HIDE.some((w) => low.includes(w)) || words.some((w) => SECRET.has(sha(w)) || w.split("-").some((p) => SECRET.has(sha(p))));
});
async function api(path) {
  for (let tries = 0; ; tries++) {
    const r = await fetch(`https://api.github.com/${path}`, {
      headers: { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "star-cob-snapshot", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    });
    if (r.ok) return r.json();
    if (r.status === 409 || r.status === 404) return [];          // an empty repository, or no Actions
    if (tries < 2 && r.status >= 500) { await new Promise((d) => setTimeout(d, 1500)); continue; }
    throw new Error(`${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  }
}
/** At most `n` at a time. */
async function each(list, n, f) {
  const out = [], queue = [...list.entries()];
  await Promise.all(Array.from({ length: n }, async () => { for (let next; (next = queue.shift());) out[next[0]] = await f(next[1]); }));
  return out;
}
const line = (s, n = 72) => { const l = String(s ?? "").split("\n")[0].replace(/\s+/g, " ").trim(); return l.length > n ? `${l.slice(0, n - 1)}…` : l; };

const repos = [];
for (let page = 1; page < 5; page++) {
  const some = await api(`orgs/${ORG}/repos?type=public&per_page=100&page=${page}`);
  repos.push(...some);
  if (some.length < 100) break;
}
const open = repos.filter((r) => !r.private && !r.archived && !r.fork && r.size > 0 && !hidden(r.name, r.description));

const perRepo = await each(open, 6, async (repo) => {
  const branch = repo.default_branch;
  const [commits, runs] = await Promise.all([
    api(`repos/${ORG}/${repo.name}/commits?sha=${encodeURIComponent(branch)}&per_page=${PER_REPO}`),
    api(`repos/${ORG}/${repo.name}/actions/runs?branch=${encodeURIComponent(branch)}&per_page=100&exclude_pull_requests=true`),
  ]);
  // A commit's CI: failed if any run on it failed, passed if they all passed.
  const ci = new Map();
  for (const run of runs.workflow_runs ?? []) {
    const was = ci.get(run.head_sha), now = run.status !== "completed" ? "run" : ["success", "skipped", "neutral"].includes(run.conclusion) ? "pass" : run.conclusion === "cancelled" ? null : "fail";
    if (!now) continue;
    ci.set(run.head_sha, was === "fail" || now === "fail" ? "fail" : was === "run" || now === "run" ? "run" : "pass");
  }
  return (Array.isArray(commits) ? commits : []).map((c) => {
    const msg = c.commit.message;
    return { repo: repo.name, sha: c.sha.slice(0, 7), at: c.commit.committer?.date ?? c.commit.author?.date, msg: line(msg), kind: kindOf(msg, c.parents?.length ?? 1), ci: ci.get(c.sha) ?? "none" };
  });
});

const commits = perRepo.flat().filter((c) => c.at && !hidden(c.msg)).sort((a, b) => a.at.localeCompare(b.at)).slice(-KEEP);
const since = commits[0]?.at ?? "";

const events = [];
for (let page = 1; page <= 3; page++) {
  const some = await api(`orgs/${ORG}/events?per_page=100&page=${page}`).catch(() => []);
  for (const e of some) {
    const repo = (e.repo?.name ?? "").replace(`${ORG}/`, ""), at = e.created_at, p = e.payload ?? {};
    if (!repo || at < since || !open.some((r) => r.name === repo)) continue;
    if (e.type === "WatchEvent") events.push({ type: "star", repo, at });
    else if (e.type === "ForkEvent") events.push({ type: "fork", repo, at });
    else if (e.type === "ReleaseEvent" && p.action === "published") events.push({ type: "release", repo, at, title: line(p.release?.tag_name, 24) });
    else if (e.type === "CreateEvent" && p.ref_type === "tag") events.push({ type: "release", repo, at, title: line(p.ref, 24) });
    else if (e.type === "CreateEvent" && p.ref_type === "repository") events.push({ type: "repo", repo, at });
    else if (e.type === "IssuesEvent" && p.action === "opened") events.push({ type: "issue", repo, at, n: p.issue?.number, title: line(p.issue?.title, 48) });
    else if (e.type === "PullRequestEvent" && p.action === "opened") events.push({ type: "pr", repo, at, n: p.pull_request?.number ?? p.number, title: line(p.pull_request?.title, 48) });
  }
  if (some.length < 100) break;
}
// Releases that came before the events window still make gates.
const seen = new Set(events.filter((e) => e.type === "release").map((e) => `${e.repo} ${e.title}`));
await each(open, 6, async (repo) => {
  for (const r of (await api(`repos/${ORG}/${repo.name}/releases?per_page=5`)) ?? []) {
    const at = r.published_at ?? r.created_at;
    if (!at || at < since || seen.has(`${repo.name} ${line(r.tag_name, 24)}`)) continue;
    events.push({ type: "release", repo: repo.name, at, title: line(r.tag_name, 24) });
  }
});
for (const repo of open) if (repo.created_at >= since && !events.some((e) => e.type === "repo" && e.repo === repo.name)) events.push({ type: "repo", repo: repo.name, at: repo.created_at });
events.splice(0, events.length, ...events.filter((e) => !hidden(e.title, e.repo)));
events.sort((a, b) => a.at.localeCompare(b.at));

const level = {
  org: ORG, made: new Date().toISOString(),
  repos: open.map((r) => ({ name: r.name, stars: r.stargazers_count, created: r.created_at })).sort((a, b) => a.name.localeCompare(b.name)),
  commits, events,
};
const out = process.argv[2];
const text = JSON.stringify(level, null, 0).replace(/\},\{/g, "},\n{");
if (out) await writeFile(out, `${text}\n`); else process.stdout.write(`${text}\n`);
console.error(`snapshot: ${open.length} repositories, ${commits.length} commits (${commits.filter((c) => c.ci === "fail").length} failed CI), ${events.length} events`);
