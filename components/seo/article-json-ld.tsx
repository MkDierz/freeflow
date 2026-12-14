export type ArticleJsonLdData = Record<string, unknown>

export function serializeJsonLd(data: ArticleJsonLdData) {
  return JSON.stringify(data)
    .replace(/&/g, "\\u0026")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
}

export function ArticleJsonLd({ data }: { data: ArticleJsonLdData }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  )
}
