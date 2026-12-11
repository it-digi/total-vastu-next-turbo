"use client"

import { useEffect, useRef } from "react"
import { fileLink, startFileUpload } from "../../app/consultant_form/actions"
import { createClient } from "../../lib/supabase/client"
import { ATTACHMENT_TYPES, attachmentError, type Attachment } from "./rules"

const UPLOAD_FAILED = "Sorry, we could not upload your file. Please try again, or send it to us on WhatsApp."

/** An attached file (photo, resume, PAN or Aadhaar card): uploaded as soon as it is chosen, so Send can open WhatsApp straight away. */
export type Upload = { name: string; state: "uploading" | "ready" | "error"; error?: string; path?: string; url?: string; preview?: string }

const EXTENSIONS: Record<string, string[]> = { pdf: [".pdf"], jpg: [".jpg", ".jpeg"], png: [".png"], webp: [".webp"] }

export function AttachmentField({
  kind,
  required = false,
  label,
  hint,
  formKey,
  upload,
  note,
  onChange,
  onClearNote,
}: {
  kind: Attachment
  required?: boolean
  label: string
  hint: string
  formKey: string
  upload: Upload | null
  /** Shown when Send was pressed while this file was not ready. */
  note: string
  onChange: (upload: Upload | null) => void
  onClearNote: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const uploadId = useRef(0)
  const id = `cf-${kind}`
  const types = ATTACHMENT_TYPES[kind]
  const accept = [...Object.values(types).flatMap((ext) => EXTENSIONS[ext] ?? []), ...Object.keys(types)].join(",")
  const preview = upload?.preview

  // Free the photo preview once it is replaced or removed.
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  async function attach(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "" // so choosing the same file again still triggers a change
    onClearNote()
    if (!file) return
    const run = ++uploadId.current
    const base = { name: file.name, preview: kind === "photo" && types[file.type] ? URL.createObjectURL(file) : undefined }
    const done = (u: Upload) => {
      if (run !== uploadId.current) return // a newer file was chosen, or this one was removed
      onChange(u)
      if (u.state === "ready") onClearNote()
    }
    const error = attachmentError(kind, file)
    if (error) return done({ ...base, state: "error", error })
    done({ ...base, state: "uploading" })
    try {
      const slot = await startFileUpload({ kind, type: file.type, size: file.size, key: formKey })
      if (!slot.ok) return done({ ...base, state: "error", error: slot.error })
      const up = await createClient().storage.from("order-files").uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type })
      if (up.error) return done({ ...base, state: "error", error: UPLOAD_FAILED })
      const link = await fileLink({ kind, path: slot.path, key: formKey })
      if (!link.ok) return done({ ...base, state: "error", error: link.error })
      done({ ...base, state: "ready", path: slot.path, url: link.url })
    } catch {
      done({ ...base, state: "error", error: "Could not reach the server. Check your internet and try again." })
    }
  }

  return (
    <div className="sm:col-span-2">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
        {label} {required ? <span className="text-orange-600" aria-hidden="true">*</span> : <span className="font-normal text-slate-500">(optional)</span>}
      </label>
      <input
        ref={inputRef}
        id={id}
        name={kind}
        type="file"
        accept={accept}
        className="sr-only"
        aria-describedby={`${id}-hint ${id}-err`}
        aria-required={required || undefined}
        onChange={(e) => attach(e.target.files?.[0])}
      />
      {!upload ? (
        <label
          htmlFor={id}
          className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-dashed border-[#cfcfd4] bg-white px-4 py-4 text-sm text-slate-600 hover:border-orange-600 hover:bg-orange-50/40"
        >
          <i className={`ph ${kind === "photo" ? "ph-user" : "ph-upload-simple"} text-[22px] text-orange-600`} aria-hidden="true"></i>
          <span>
            <span className="font-semibold text-slate-900">{kind === "photo" ? "Choose a photo" : "Choose a file"}</span>
            <span className="block text-xs text-slate-500" id={`${id}-hint`}>{hint}</span>
          </span>
        </label>
      ) : (
        <div
          id={`${id}-box`}
          tabIndex={-1}
          className={`flex items-center gap-3 rounded-[10px] border bg-white px-4 py-3 text-sm outline-none ${upload.state === "error" ? "border-orange-600" : "border-[#e2e2e4]"}`}
        >
          {upload.preview && upload.state !== "error" ? (
            <img src={upload.preview} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-[#e2e2e4]" />
          ) : null}
          <i
            aria-hidden="true"
            className={`ph text-[22px] ${
              upload.state === "uploading" ? "ph-circle-notch animate-spin text-slate-400" : upload.state === "ready" ? "ph-check-circle text-green-600" : "ph-warning-circle text-orange-600"
            }`}
          ></i>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-slate-900">{upload.name}</span>
            <span className="block text-xs text-slate-500" role="status" aria-live="polite">
              {upload.state === "uploading" ? "Uploading..." : upload.state === "ready" ? "Attached. A link to it is added to your WhatsApp message." : ""}
            </span>
          </span>
          {upload.state !== "uploading" && (
            <>
              <label htmlFor={id} className="cursor-pointer text-sm font-medium text-orange-600 hover:underline">
                {upload.state === "error" ? "Try another" : "Change"}
              </label>
              <button
                type="button"
                className="text-sm font-medium text-slate-500 hover:text-slate-900 hover:underline"
                onClick={() => {
                  uploadId.current++
                  onChange(null)
                  onClearNote()
                }}
              >
                Remove
              </button>
            </>
          )}
        </div>
      )}
      <p id={`${id}-err`} role="alert" className="mt-1 text-xs font-medium text-orange-600 empty:hidden">
        {upload?.state === "error" ? upload.error : note}
      </p>
    </div>
  )
}
