"use server"

import { createPost as createPostMutation } from "@/lib/posts/mutations"
import { updatePost as updatePostMutation } from "@/lib/posts/mutations"
import { deletePost as deletePostMutation } from "@/lib/posts/mutations"
import type { ActionResult } from "@/lib/posts/mutations"

export async function deletePost(id: string): Promise<ActionResult> {
  return deletePostMutation(id)
}

function value(formData: FormData, key: string) {
  const result = formData.get(key)
  return typeof result === "string" ? result : ""
}

function checked(formData: FormData, key: string) {
  const result = formData.get(key)
  return result === "on" || result === "true" || result === "1"
}

function postInputFromFormData(formData: FormData) {
  return {
    title: value(formData, "title"),
    slug: value(formData, "slug"),
    content: value(formData, "content"),
    excerpt: value(formData, "excerpt"),
    tags: value(formData, "tags"),
    published: checked(formData, "published"),
    noIndex: checked(formData, "noIndex"),
    seoTitle: value(formData, "seoTitle"),
    seoDescription: value(formData, "seoDescription"),
    coverImage: value(formData, "coverImage"),
    coverImageAlt: value(formData, "coverImageAlt"),
    canonicalUrl: value(formData, "canonicalUrl"),
  }
}

function failure(error: unknown): ActionResult {
  if (error && typeof error === "object" && "issues" in error) {
    return { ok: false, formError: "Please check the form." }
  }
  return { ok: false, formError: "Something went wrong. Please try again." }
}

export async function createPostForm(
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    return await createPostMutation(postInputFromFormData(formData))
  } catch (error) {
    return failure(error)
  }
}

export async function updatePostForm(
  id: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    return await updatePostMutation(id, postInputFromFormData(formData))
  } catch (error) {
    return failure(error)
  }
}
