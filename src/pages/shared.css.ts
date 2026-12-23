// The site's colours and fonts for pages that are not built by Astro (public/labs, /aluvahome/).
import type { APIRoute } from "astro";
import sans400 from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url";
import sans500 from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2?url";
import sans600 from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2?url";
import serif from "@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2?url";
import { tokenCss } from "../lib/tokens";

const face = (family: string, url: string, weight: string) => `@font-face{font-family:"${family}";src:url(${url}) format("woff2");font-weight:${weight};font-display:swap}`;
export const GET: APIRoute = () => new Response([
  tokenCss,
  `:root{--serif:"Newsreader Variable",Charter,Georgia,serif;--sans:"IBM Plex Sans",system-ui,"Segoe UI",sans-serif;--r1:8px;--r2:12px}`,
  face("IBM Plex Sans", sans400, "400"), face("IBM Plex Sans", sans500, "500"), face("IBM Plex Sans", sans600, "600"),
  face("Newsreader Variable", serif, "200 800"),
].join("\n"), { headers: { "Content-Type": "text/css" } });
