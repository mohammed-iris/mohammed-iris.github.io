// Checks the built site: links, titles, image text, the way home, and colour contrast.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const dist = "dist", errors = [];
const elsewhere = ["/rf-academy/", "/rf-lab/"]; // other repos on the same domain
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const pages = walk(dist).filter((p) => p.endsWith(".html") && !p.includes("/labs/"));

for (const page of pages) {
  const html = readFileSync(page, "utf8"), fail = (m) => errors.push(`${page}: ${m}`);
  for (const [, url] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    if (elsewhere.some((e) => url.startsWith(e))) continue;
    if (!existsSync(join(dist, url, "index.html")) && !(existsSync(join(dist, url)) && statSync(join(dist, url)).isFile())) fail(`broken link ${url}`);
  }
  if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) fail("needs exactly one h1");
  if (!/<a class="brand" href="\/"/.test(html)) fail("no link to the main page");
  for (const [tag] of html.matchAll(/<img[^>]*>/g)) if (!/alt="[^"]+"/.test(tag)) fail(`image without alt text: ${tag.slice(0, 80)}`);
}

// Full-screen labs: shared colours and fonts, nothing from another host, and a way back.
for (const page of walk(join(dist, "labs")).filter((p) => p.endsWith(".html"))) {
  const html = readFileSync(page, "utf8"), fail = (m) => errors.push(`${page}: ${m}`);
  if (!/<a [^>]*href="\/"/.test(html)) fail("no link to the main page");
  if (!html.includes('href="/shared.css"')) fail("does not use /shared.css");
  for (const [, url] of html.matchAll(/<(?:script|link(?! rel="canonical"))[^>]+(?:src|href)="(https?:[^"]*)"/g)) fail(`loads ${url}`);
}
// Addresses in the other repos on this domain. Update the list when one moves.
const routes = readFileSync("scripts/rf-academy-routes.txt", "utf8").split("\n").filter(Boolean);
for (const page of pages) for (const [, path] of readFileSync(page, "utf8").matchAll(/href="\/rf-academy\/([^"]*)"/g))
  if (!routes.includes(path.replace(/\/$/, ""))) errors.push(`${page}: unknown RF Academy address ${path}`);

// Search: every page has its own title and description, a preview picture that exists, and valid structured data.
const seen = new Map();
for (const page of pages.filter((p) => !p.endsWith("404.html"))) {
  const html = readFileSync(page, "utf8"), fail = (m) => errors.push(`${page}: ${m}`);
  for (const [what, re] of [["title", /<title>([^<]+)</], ["description", /<meta name="description" content="([^"]+)"/]]) {
    const text = html.match(re)?.[1]; if (!text) { fail(`no ${what}`); continue; }
    if (seen.has(what + text)) fail(`same ${what} as ${seen.get(what + text)}`); seen.set(what + text, page);
  }
  const card = html.match(/property="og:image" content="https:\/\/[^/]+([^"]+)"/)?.[1];
  if (!card || !existsSync(join(dist, card))) fail(`no preview picture ${card ?? ""}`);
  try { JSON.parse(html.match(/application\/ld\+json">([\s\S]*?)<\/script>/)[1]); } catch { fail("structured data is missing or broken"); }
}
for (const [, url] of readFileSync(join(dist, "sitemap.xml"), "utf8").matchAll(/<loc>https:\/\/[^/]+([^<]+)</g)) if (!elsewhere.includes(url) && !existsSync(join(dist, url, "index.html"))) errors.push(`sitemap.xml: no page ${url}`);

const { color } = JSON.parse(readFileSync("src/styles/tokens.json", "utf8"));
const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const [theme, get] of [["dark", (n) => color[n].$value], ["light", (n) => Object.values(color[n].$extensions)[0]]])
  for (const text of ["ink", "muted", "signal", "trace"]) for (const back of ["ground", "surface", "panel"]) {
    const r = ratio(get(text), get(back)); if (r < 4.5) errors.push(`contrast: ${text} on ${back} (${theme}) is ${r.toFixed(2)}, needs 4.5`);
  }

if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`${pages.length} pages checked, no problems.`);
