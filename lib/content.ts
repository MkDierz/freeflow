import sanitizeHtml from "sanitize-html"

export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
}

export function sanitizeRichText(html: string) {
  return sanitizeHtml(html, {
    allowedTags: [
      "h2",
      "h3",
      "p",
      "br",
      "strong",
      "em",
      "ul",
      "ol",
      "li",
      "a",
      "blockquote",
      "code",
      "pre",
    ],
    allowedAttributes: {
      a: ["href", "title", "rel", "target"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesAppliedToAttributes: ["href"],
    transformTags: {
      a: (_tagName, attribs) => {
        const rel = new Set((attribs.rel ?? "").split(/\s+/).filter(Boolean))
        rel.add("noopener")
        rel.add("noreferrer")
        return {
          tagName: "a",
          attribs: { ...attribs, rel: [...rel].join(" ") },
        }
      },
    },
  }).trim()
}
