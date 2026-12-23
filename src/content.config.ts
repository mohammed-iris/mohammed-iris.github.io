import { defineCollection, reference } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const sections = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/sections" }),
  schema: z.object({
    title: z.string(),
    order: z.number(),
    summary: z.string(),
    line: z.string().max(40), // shown on the home page: suggests, never explains or gives steps
    lead: reference("items"),
  }).strict(),
});

const items = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/items" }),
  schema: ({ image }) => z.object({
    title: z.string(),
    section: reference("sections"),
    group: z.string(),
    kind: z.string(),
    order: z.number(),
    summary: z.string().max(140),
    status: z.enum(["draft", "published", "archived"]).default("draft"),
    updated: z.coerce.date(),
    /** Where the item opens. Leave out when the item has a page of its own (body text or `embed`). */
    open: z.string().optional(),
    /** A page shown inside the site frame. */
    embed: z.string().optional(),
    source: z.string().url().optional(),
    download: z.string().url().optional(),
    image: image().optional(),
    alt: z.string().optional(),
    related: z.array(reference("items")).default([]),
    keywords: z.array(z.string()).default([]),
  }).strict()
    .refine((x) => !x.image || x.alt, "an image needs alt text"),
});

export const collections = { sections, items };
