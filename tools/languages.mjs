// Generates assets/languages-{dark,light}.svg from every repository the owner has on GitHub,
// public and private (forks are left out). Only language totals go into the image; no repository names.
//
// Weighting follows github-readme-stats (size_weight=0.5, count_weight=0.5):
//   score(language) = sqrt(bytes of that language) * sqrt(number of repositories that use it)
// so a handful of huge vendored C++ trees does not hide the languages used across many projects.
//
// Usage: node tools/languages.mjs [user]    (needs the GitHub CLI logged in with access to the private repositories)
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const user = process.argv[2] || "kaiquebsl";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOP = 10;

// Linguist colors (github-linguist languages.yml).
const COLORS = {
  "C++": "#f34b7d", C: "#555555", "C#": "#178600", TypeScript: "#3178c6", JavaScript: "#f1e05a",
  Python: "#3572A5", Java: "#b07219", GDScript: "#355570", Lua: "#000080", Luau: "#00A2FF", CSS: "#663399",
  SCSS: "#c6538c", HTML: "#e34c26", PHP: "#4F5D95", Rust: "#dea584", Shell: "#89e051", Swift: "#F05138",
  Tcl: "#e4cc98", Assembly: "#6E4C13", "Objective-C++": "#6866fb", GLSL: "#5686a5", Perl: "#0298c3",
  Makefile: "#427819", CMake: "#DA3434", PowerShell: "#012456", Dockerfile: "#384d54", Go: "#00ADD8",
};
const OTHER = "#8b949e";

const repos = JSON.parse(execFileSync("gh", ["repo", "list", user, "--limit", "1000", "--json", "isFork,isPrivate,languages"],
  { encoding: "utf8", maxBuffer: 64 << 20 }));
const own = repos.filter((r) => !r.isFork && r.languages.length);
const bytes = new Map();
const count = new Map();
for (const repo of own) {
  for (const { size, node } of repo.languages) {
    bytes.set(node.name, (bytes.get(node.name) || 0) + size);
    count.set(node.name, (count.get(node.name) || 0) + 1);
  }
}
const scored = [...bytes.keys()].map((name) => ({ name, score: Math.sqrt(bytes.get(name)) * Math.sqrt(count.get(name)) }))
  .sort((a, b) => b.score - a.score);
const total = scored.reduce((s, l) => s + l.score, 0);
const top = scored.slice(0, TOP).map((l) => ({ ...l, pct: (100 * l.score) / total }));
const rest = scored.slice(TOP).reduce((s, l) => s + l.score, 0);
if (rest > 0) top.push({ name: "Other", score: rest, pct: (100 * rest) / total });

const privateCount = own.filter((r) => r.isPrivate).length;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function card(theme) {
  const t = theme === "dark"
    ? { bg: "#0d1117", border: "#30363d", title: "#e6edf3", text: "#c9d1d9", muted: "#8b949e" }
    : { bg: "#ffffff", border: "#d0d7de", title: "#1f2328", text: "#1f2328", muted: "#656d76" };
  const W = 480, pad = 24, barY = 72, barH = 10, barW = W - 2 * pad;
  const rows = Math.ceil(top.length / 2);
  const H = barY + barH + 24 + rows * 26 + 14;
  let x = pad;
  const segs = top.map((l, i) => {
    const w = i === top.length - 1 ? pad + barW - x : (barW * l.pct) / 100;
    const s = `<rect x="${x.toFixed(2)}" y="${barY}" width="${Math.max(w, 0).toFixed(2)}" height="${barH}" fill="${l.name === "Other" ? OTHER : COLORS[l.name] || OTHER}"/>`;
    x += w;
    return s;
  }).join("");
  const legend = top.map((l, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const lx = pad + col * (barW / 2), ly = barY + barH + 30 + row * 26;
    const color = l.name === "Other" ? OTHER : COLORS[l.name] || OTHER;
    return `<g transform="translate(${lx},${ly})"><circle cx="5" cy="-4" r="5" fill="${color}"/>` +
      `<text x="18" y="0" class="lang">${esc(l.name)}</text>` +
      `<text x="${barW / 2 - 16}" y="0" class="pct" text-anchor="end">${l.pct.toFixed(1)}%</text></g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">
<title id="t">Most used languages</title>
<desc id="d">${top.map((l) => `${esc(l.name)} ${l.pct.toFixed(1)}%`).join(", ")}</desc>
<style>
text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}
.title{font-size:17px;font-weight:600;fill:${t.title}}
.sub{font-size:12px;fill:${t.muted}}
.lang{font-size:13px;fill:${t.text}}
.pct{font-size:13px;fill:${t.muted};font-variant-numeric:tabular-nums}
</style>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="8" fill="${t.bg}" stroke="${t.border}"/>
<text x="${pad}" y="36" class="title">Most used languages</text>
<text x="${pad}" y="56" class="sub">${own.length} repositories (${privateCount} private) · weighted by size and repo count</text>
<clipPath id="bar"><rect x="${pad}" y="${barY}" width="${barW}" height="${barH}" rx="5"/></clipPath>
<g clip-path="url(#bar)">${segs}</g>
${legend}
</svg>
`;
}

mkdirSync(join(root, "assets"), { recursive: true });
for (const theme of ["dark", "light"]) writeFileSync(join(root, "assets", `languages-${theme}.svg`), card(theme));
console.log(`${own.length} repositories (${privateCount} private):`);
for (const l of top) console.log(`  ${l.name.padEnd(12)} ${l.pct.toFixed(1)}%`);
