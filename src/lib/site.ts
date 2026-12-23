import { getCollection, type CollectionEntry } from "astro:content";

export type Item = CollectionEntry<"items">;
export type Section = CollectionEntry<"sections">;

export const getSections = async () => (await getCollection("sections")).sort((a, b) => a.data.order - b.data.order);
export const getItems = async () => (await getCollection("items", (i) => i.data.status === "published")).sort((a, b) => a.data.order - b.data.order);
export const inSection = (items: Item[], id: string) => items.filter((i) => i.data.section.id === id);

/** An item has a page here when it has text or an embedded page; otherwise it links straight to where it opens. */
export const hasPage = (i: Item) => Boolean(i.data.embed || i.body?.trim());
export const itemHref = (i: Item) => (hasPage(i) ? `/${i.data.section.id}/${i.id}/` : i.data.open!);

export const groupsOf = (items: Item[]) => {
  const g = new Map<string, Item[]>();
  for (const i of items) g.set(i.data.group, [...(g.get(i.data.group) ?? []), i]);
  return [...g];
};
export const dateText = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
