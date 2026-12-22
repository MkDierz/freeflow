"use client"

import { useRef, useState, type ChangeEvent } from "react"
import { UploadIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { uploadCoverImageAction } from "@/lib/actions/uploads"

/**
 * Uploads a cover image beside the cover URL input (post + offering
 * forms). The server action crops to 16:9 and converts to WebP before
 * storing; this component only reports the resulting URL back to the form.
 */
export function UploadCoverButton({
  domain,
  onUploaded,
}: {
  domain: "posts" | "offerings"
  onUploaded: (url: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    // Reset so picking the same file again still fires onChange.
    event.currentTarget.value = ""
    if (!file) return

    setError(null)
    setIsUploading(true)
    try {
      const formData = new FormData()
      formData.set("domain", domain)
      formData.set("file", file)
      const result = await uploadCoverImageAction(formData)
      if (result.ok) {
        onUploaded(result.url)
      } else {
        setError(result.error)
      }
    } catch {
      setError("Upload failed. Try again.")
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        onChange={handleFile}
        aria-label="Cover image file"
      />
      <Button
        type="button"
        variant="outline"
        disabled={isUploading}
        onClick={() => inputRef.current?.click()}
      >
        <UploadIcon aria-hidden="true" data-icon="inline-start" />
        {isUploading ? "Uploading…" : "Upload"}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
