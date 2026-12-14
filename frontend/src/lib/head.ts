export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — RestauAI` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — RestauAI` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}
