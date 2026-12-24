// This repo's pages. RF Academy publishes its own list at /rf-academy/sitemap.xml; public/robots.txt names both.
import type { APIRoute } from "astro";
import { getItems, getSections, hasPage, itemHref } from "../lib/site";
export const GET: APIRoute = async ({ site }) => {
  const items = (await getItems()).filter(hasPage), sections = await getSections();
  const day = (d: Date) => `<lastmod>${d.toISOString().slice(0, 10)}</lastmod>`;
  const urls: [string, string][] = [["/", ""], ...sections.map((s): [string, string] => [`/${s.id}/`, ""]), ...items.map((i): [string, string] => [itemHref(i), day(i.data.updated)]), ["/map/", ""], ["/about/", ""]];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([p, d]) => `<url><loc>${new URL(p, site)}</loc>${d}</url>`).join("\n")}\n</urlset>\n`, { headers: { "Content-Type": "application/xml" } });
};
