// Structured data for search engines (schema.org). Only facts that a page also shows.
export const SITE = "https://mohammediris.com";
const me = { "@id": `${SITE}/#me` };
export const person = {
  "@type": "Person", ...me, name: "Mohammed Iris", url: `${SITE}/`, jobTitle: "Senior network engineer",
  address: { "@type": "PostalAddress", addressLocality: "Abu Dhabi", addressCountry: "AE" },
  sameAs: ["https://www.linkedin.com/in/mohammediris/", "https://github.com/mohammed-iris"],
};
export const website = { "@type": "WebSite", "@id": `${SITE}/#site`, url: `${SITE}/`, name: "Mohammed Iris", alternateName: "Resonant Curiosity", publisher: me };
export const profile = { "@type": "ProfilePage", url: `${SITE}/about/`, mainEntity: me };
export const crumbs = (list: [string, string][]) => ({ "@type": "BreadcrumbList", itemListElement: [["Home", "/"], ...list].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })) });
export const lesson = (name: string, description: string, path: string, kind: string) => ({ "@type": "LearningResource", url: SITE + path, name, description, learningResourceType: kind, inLanguage: "en", isAccessibleForFree: true, author: me });
export const software = (name: string, description: string, path: string, source: string) => ({ "@type": "SoftwareSourceCode", url: SITE + path, name, description, codeRepository: source, author: me });
