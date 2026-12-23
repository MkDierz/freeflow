"use client"

import { useState } from "react"
import Link from "next/link"
import { useActionState } from "react"
import { useFormStatus } from "react-dom"

import { createPostForm } from "@/lib/actions/posts"
import { updatePostForm } from "@/lib/actions/posts"
import type { ActionResult } from "@/lib/posts/mutations"
import { slugify } from "@/lib/content"
import { RichTextEditor } from "@/components/shared/rich-text-editor"
import { UploadCoverButton } from "@/components/shared/upload-cover-button"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

type PostFormTag = { name: string; slug?: string }

export type PostFormInitialValue = {
  id?: string
  title?: string
  slug?: string
  content?: string
  excerpt?: string
  tags?: PostFormTag[] | string[]
  published?: boolean
  noIndex?: boolean
  seoTitle?: string | null
  seoDescription?: string | null
  coverImage?: string | null
  coverImageAlt?: string | null
  canonicalUrl?: string | null
  /** Read-only byline derived from the author's profile; never submitted. */
  authorDisplayName?: string | null
}

function tagNames(value: PostFormInitialValue["tags"]) {
  if (!value) return ""
  return value
    .map((item) => (typeof item === "string" ? item : item.name))
    .join(", ")
}

function fieldErrors(state: ActionResult, name: string) {
  if (state.ok) return undefined
  return state.fieldErrors?.[name]?.join(" ")
}

function SubmitButton({ mode }: { mode: "create" | "edit" }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : mode === "create" ? "Create Post" : "Save Post"}
    </Button>
  )
}

export function PostForm({
  mode,
  initialValue = {},
  id,
}: {
  mode: "create" | "edit"
  initialValue?: PostFormInitialValue
  id?: string
}) {
  const [title, setTitle] = useState(initialValue.title ?? "")
  const [slug, setSlug] = useState(initialValue.slug ?? "")
  const [slugTouched, setSlugTouched] = useState(Boolean(initialValue.slug))
  const [content, setContent] = useState(initialValue.content ?? "<p></p>")
  const [excerpt, setExcerpt] = useState(initialValue.excerpt ?? "")
  const [tags, setTags] = useState(tagNames(initialValue.tags))
  const [published, setPublished] = useState(Boolean(initialValue.published))
  const [noIndex, setNoIndex] = useState(Boolean(initialValue.noIndex))
  const [seoTitle, setSeoTitle] = useState(initialValue.seoTitle ?? "")
  const [seoDescription, setSeoDescription] = useState(
    initialValue.seoDescription ?? ""
  )
  const [coverImage, setCoverImage] = useState(initialValue.coverImage ?? "")
  const [coverImageAlt, setCoverImageAlt] = useState(
    initialValue.coverImageAlt ?? ""
  )
  const [canonicalUrl, setCanonicalUrl] = useState(
    initialValue.canonicalUrl ?? ""
  )

  const action =
    mode === "create"
      ? createPostForm
      : updatePostForm.bind(null, id ?? initialValue.id ?? "")
  const [state, formAction, isPending] = useActionState<ActionResult, FormData>(
    action,
    {
      ok: false,
    }
  )

  const errorMessage = state.ok ? undefined : state.formError
  const generatedSlug = slugify(slugTouched ? slug : title)
  const seoTitleCount = seoTitle.length
  const seoDescriptionCount = seoDescription.length

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Content</CardTitle>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="title">Title</FieldLabel>
                  <Input
                    id="title"
                    name="title"
                    value={title}
                    onChange={(event) => {
                      setTitle(event.currentTarget.value)
                      if (!slugTouched)
                        setSlug(slugify(event.currentTarget.value))
                    }}
                    required
                    maxLength={180}
                    aria-invalid={!!fieldErrors(state, "title")}
                    aria-describedby={
                      fieldErrors(state, "title") ? "title-error" : undefined
                    }
                  />
                  {fieldErrors(state, "title") ? (
                    <FieldDescription id="title-error">
                      {fieldErrors(state, "title")}
                    </FieldDescription>
                  ) : null}
                </Field>
                <Field>
                  <FieldLabel htmlFor="slug">Slug</FieldLabel>
                  <Input
                    id="slug"
                    name="slug"
                    value={slugTouched ? slug : generatedSlug}
                    onChange={(event) => {
                      setSlug(event.currentTarget.value)
                      setSlugTouched(true)
                    }}
                    maxLength={180}
                    aria-invalid={!!fieldErrors(state, "slug")}
                  />
                  <FieldDescription>
                    URL-safe slug. Leave blank to generate from title on save.
                  </FieldDescription>
                  {fieldErrors(state, "slug") ? (
                    <FieldDescription>
                      {fieldErrors(state, "slug")}
                    </FieldDescription>
                  ) : null}
                </Field>
                <Field>
                  <FieldLabel htmlFor="excerpt">Excerpt</FieldLabel>
                  <Textarea
                    id="excerpt"
                    name="excerpt"
                    value={excerpt}
                    onChange={(event) => setExcerpt(event.currentTarget.value)}
                    required
                    maxLength={300}
                    aria-invalid={!!fieldErrors(state, "excerpt")}
                  />
                  {fieldErrors(state, "excerpt") ? (
                    <FieldDescription>
                      {fieldErrors(state, "excerpt")}
                    </FieldDescription>
                  ) : null}
                </Field>
                <Field>
                  <FieldLabel>Content</FieldLabel>
                  <RichTextEditor value={content} onChange={setContent} />
                  <input
                    type="hidden"
                    name="content"
                    value={content}
                    readOnly
                  />
                  {fieldErrors(state, "content") ? (
                    <FieldDescription>
                      {fieldErrors(state, "content")}
                    </FieldDescription>
                  ) : null}
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Metadata</CardTitle>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field orientation="horizontal">
                  <FieldLabel htmlFor="published">Published</FieldLabel>
                  <Switch
                    id="published"
                    name="published"
                    checked={published}
                    onCheckedChange={setPublished}
                  />
                </Field>
                <Field orientation="horizontal">
                  <FieldLabel htmlFor="noIndex">No index</FieldLabel>
                  <Switch
                    id="noIndex"
                    name="noIndex"
                    checked={noIndex}
                    onCheckedChange={setNoIndex}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="tags">Tags</FieldLabel>
                  <Input
                    id="tags"
                    name="tags"
                    value={tags}
                    onChange={(event) => setTags(event.currentTarget.value)}
                    placeholder="CMS, Next.js, SEO"
                  />
                  <FieldDescription>
                    Comma-separated tag names.
                  </FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="coverImage">Cover image</FieldLabel>
                  <div className="flex flex-wrap items-start gap-2">
                    <Input
                      id="coverImage"
                      name="coverImage"
                      // text, not url: uploaded covers are app-relative
                      // /uploads/... paths, which native URL validation
                      // rejects; zod enforces http(s) or /uploads shapes.
                      type="text"
                      value={coverImage}
                      onChange={(event) =>
                        setCoverImage(event.currentTarget.value)
                      }
                      aria-invalid={!!fieldErrors(state, "coverImage")}
                      className="min-w-0 flex-1"
                    />
                    <UploadCoverButton
                      domain="posts"
                      onUploaded={setCoverImage}
                    />
                  </div>
                  {fieldErrors(state, "coverImage") ? (
                    <FieldDescription>
                      {fieldErrors(state, "coverImage")}
                    </FieldDescription>
                  ) : null}
                  <FieldDescription>
                    Paste a URL or upload an image — uploads are cropped to 16:9
                    and saved as optimized WebP.
                  </FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="coverImageAlt">
                    Cover image alt
                  </FieldLabel>
                  <Input
                    id="coverImageAlt"
                    name="coverImageAlt"
                    value={coverImageAlt}
                    onChange={(event) =>
                      setCoverImageAlt(event.currentTarget.value)
                    }
                    aria-invalid={!!fieldErrors(state, "coverImageAlt")}
                  />
                  {fieldErrors(state, "coverImageAlt") ? (
                    <FieldDescription>
                      {fieldErrors(state, "coverImageAlt")}
                    </FieldDescription>
                  ) : null}
                </Field>
                <Field>
                  <FieldLabel>Author</FieldLabel>
                  <p className="text-sm">
                    {initialValue.authorDisplayName?.trim() ||
                      "Your profile name"}
                  </p>
                  <FieldDescription>
                    The public byline is derived from the user profile (public
                    name, falling back to full name) and cannot be edited per
                    post.
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>SEO overrides</CardTitle>
            </CardHeader>
            <CardContent>
              <Accordion>
                <AccordionItem value="seo">
                  <AccordionTrigger>SEO overrides</AccordionTrigger>
                  <AccordionContent>
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="seoTitle">SEO title</FieldLabel>
                        <Input
                          id="seoTitle"
                          name="seoTitle"
                          value={seoTitle}
                          onChange={(event) =>
                            setSeoTitle(event.currentTarget.value)
                          }
                          maxLength={60}
                          aria-invalid={!!fieldErrors(state, "seoTitle")}
                        />
                        <FieldDescription>
                          {seoTitleCount}/60 characters
                        </FieldDescription>
                        {fieldErrors(state, "seoTitle") ? (
                          <FieldDescription>
                            {fieldErrors(state, "seoTitle")}
                          </FieldDescription>
                        ) : null}
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="seoDescription">
                          SEO description
                        </FieldLabel>
                        <Textarea
                          id="seoDescription"
                          name="seoDescription"
                          value={seoDescription}
                          onChange={(event) =>
                            setSeoDescription(event.currentTarget.value)
                          }
                          maxLength={160}
                          aria-invalid={!!fieldErrors(state, "seoDescription")}
                        />
                        <FieldDescription>
                          {seoDescriptionCount}/160 characters
                        </FieldDescription>
                        {fieldErrors(state, "seoDescription") ? (
                          <FieldDescription>
                            {fieldErrors(state, "seoDescription")}
                          </FieldDescription>
                        ) : null}
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="canonicalUrl">
                          Canonical URL
                        </FieldLabel>
                        <Input
                          id="canonicalUrl"
                          name="canonicalUrl"
                          type="url"
                          value={canonicalUrl}
                          onChange={(event) =>
                            setCanonicalUrl(event.currentTarget.value)
                          }
                          aria-invalid={!!fieldErrors(state, "canonicalUrl")}
                        />
                        {fieldErrors(state, "canonicalUrl") ? (
                          <FieldDescription>
                            {fieldErrors(state, "canonicalUrl")}
                          </FieldDescription>
                        ) : null}
                      </Field>
                    </FieldGroup>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>

          {errorMessage ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage}
            </p>
          ) : null}
          {state.ok ? (
            <p role="status" className="text-sm text-muted-foreground">
              Saved.{" "}
              <Link href="/admin/posts" className="underline">
                Back to posts
              </Link>
            </p>
          ) : null}
          <SubmitButton mode={mode} />
          {/* Pending state is exposed by React; this hidden field keeps progressive enhancement simple. */}
          {isPending ? <span className="sr-only">Saving…</span> : null}
          <Button
            type="button"
            variant="outline"
            render={<Link href="/admin/posts" />}
            nativeButton={false}
          >
            Cancel
          </Button>
        </div>
      </div>
    </form>
  )
}
