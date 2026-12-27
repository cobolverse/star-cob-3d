// The panel on the left: your history, newest first, drawn as git log --graph draws it.
// Commits you shot are on main. Commits that got past you wait on a side branch, and a
// click cherry-picks one. A merged commit whose CI failed is red, and a click reverts it.
import { KINDS } from "./kinds.js";

const NS = "http://www.w3.org/2000/svg";
const BLURB = { feat: "power", fix: "repair, shield", perf: "fire rate", test: "recharge", docs: "score", ci: "agility", refactor: "hull", merge: "guns", chore: "score" };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function node(row) {
  const e = row.entry, svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 34 38"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true");
  const side = row.type === "commit" && !e.merged || row.type === "commit" && e.how === "pick";
  const parts = ['<line class="lane-main" x1="11" y1="0" x2="11" y2="38"/>'];
  if (side) parts.push('<path class="lane-side" d="M11 38 C11 30 25 30 25 22 L25 0"/>', `<circle class="${e.merged ? "dot-off" : "dot-side"}" cx="25" cy="19" r="5"/>`);
  else if (row.type === "revert") parts.push('<rect class="dot-revert" x="6" y="14" width="10" height="10"/>');
  else parts.push(`<circle class="${e.reverted ? "dot-off" : e.ci === "fail" ? "dot-bad" : "dot-ok"}" cx="11" cy="19" r="${e.kind === "merge" ? 6.5 : 5}"/>`);
  svg.innerHTML = parts.join("");
  return svg;
}

export function createHistory(list, { onPick, onRevert }) {
  let shown = 0;
  return {
    clear() { list.replaceChildren(); shown = 0; },
    draw(history, fresh = false) {
      const rows = history.rows;
      const items = rows.map((row, i) => {
        const e = row.entry, li = document.createElement("li"), b = document.createElement("button");
        b.type = "button";
        let hint = "", cls = [], click = null;
        if (row.type === "revert") { cls.push("revert"); hint = "reverted"; }
        else if (row.type === "pick" || (row.type === "commit" && e.merged && e.how !== "pick")) {
          if (e.reverted) cls.push("reverted");
          else if (e.ci === "fail") { cls.push("fail"); hint = "CI failed · revert"; click = () => onRevert(e.id); }
          else hint = row.type === "pick" ? "picked" : BLURB[e.kind] ?? "";
        } else { cls.push("side"); hint = e.merged ? "picked" : "cherry-pick"; if (!e.merged) click = () => onPick(e.id); if (e.merged) cls.push("done"); }
        if (e.ci === "fail" && !cls.includes("fail") && row.type !== "revert") cls.push("was-fail");
        li.className = cls.join(" ");
        if (fresh && i >= shown) li.classList.add("new");
        const msg = row.type === "revert" ? `Revert "${e.msg}"` : e.msg;
        b.innerHTML = `<span class="text"><span class="top"><span class="sha">${esc(row.type === "revert" ? "revert" : e.sha)}</span><span class="repo">${esc(e.repo)}</span><span class="hint">${esc(hint)}</span></span><span class="msg" title="${esc(msg)}">${esc(msg)}</span></span>`;
        b.prepend(node(row));
        if (click) { b.classList.add("can"); b.onclick = click; b.setAttribute("aria-label", `${hint}: ${e.sha} ${e.repo} ${msg}`); } else b.tabIndex = -1;
        li.append(b);
        return li;
      });
      shown = rows.length;
      list.replaceChildren(...items.reverse());
    },
  };
}

/** The ship's numbers, next to what they were before anything was merged. */
export function drawStats(dl, stats, base) {
  if (!stats) { dl.replaceChildren(); return; }
  const show = [["Power", stats.power, base?.power, 0], ["Guns", stats.guns, base?.guns, 0], ["Fire", stats.fireRate, base?.fireRate, 1],
    ["Shield", stats.maxShield, base?.maxShield, 0], ["Hull", stats.maxHull, base?.maxHull, 0], ["Agility", stats.agility, base?.agility, 0]];
  dl.innerHTML = show.map(([n, v, b, d]) => `<div><dt>${n}</dt><dd class="${b === undefined ? "" : v > b + 1e-6 ? "up" : v < b - 1e-6 ? "down" : ""}">${(+v).toFixed(d)}</dd></div>`).join("");
}
export { KINDS };
