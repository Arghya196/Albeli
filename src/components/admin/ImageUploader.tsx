"use client";

import { useCallback, useRef, useState } from "react";
import {
  Check,
  Clipboard,
  FolderOpen,
  Camera,
  Image as ImageIcon,
  Loader2,
  Link2,
  Search,
  Trash2,
  X,
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Star,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { prepareImageFile, type PreparedImage } from "@/lib/image-utils";
import { MAX_IMAGE_FILES, ALLOWED_IMAGE_LABEL } from "@/lib/image-validation";
import type { MediaAssetRecord } from "@/lib/media-registry";

type ImageValue = string | string[] | undefined;

type ImageUploaderProps = {
  value?: ImageValue;
  onChange: (value: string | string[]) => void;
  alt?: string;
  onAltChange?: (alt: string) => void;
  label?: string;
  required?: boolean;
  allowSvg?: boolean;
  multiple?: boolean;
  className?: string;
};

type UploadStatus = "preparing" | "signing" | "uploading" | "finalizing" | "done" | "error";

type UploadItem = {
  id: string;
  name: string;
  progress: number;
  status: UploadStatus;
  message?: string;
  preview?: string;
  sourceFile?: File;
};

function valuesOf(value: ImageValue) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

export default function ImageUploader({
  value,
  onChange,
  alt = "",
  onAltChange,
  label = "Image",
  required = false,
  allowSvg = false,
  multiple = false,
  className = "",
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [isOver, setIsOver] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [urlLoading, setUrlLoading] = useState(false);
  const [librarySearch, setLibrarySearch] = useState("");
  const [library, setLibrary] = useState<MediaAssetRecord[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [items, setItems] = useState<UploadItem[]>([]);
  const [error, setError] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const currentValues = valuesOf(value);
  const valueRef = useRef(value);
  valueRef.current = value;

  const updateValue = useCallback(
    (next: string) => {
      if (multiple) {
        const nextArr = [...valuesOf(valueRef.current), next];
        valueRef.current = nextArr;
        onChange(nextArr);
      } else {
        valueRef.current = next;
        onChange(next);
      }
    },
    [multiple, onChange]
  );

  // ─── Upload a single file ────────────────────────

  const uploadOne = useCallback(
    async (source: File) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const shortName = source.name.length > 24 ? source.name.slice(0, 20) + "…" + source.name.slice(-4) : source.name;
      setItems((prev) => [...prev, { id, name: shortName, progress: 5, status: "preparing", sourceFile: source }]);

      try {
        // Step 1: Client-side processing (resize, compress, HEIC convert)
        let prepared: PreparedImage;
        try {
          prepared = await prepareImageFile(source, allowSvg);
        } catch (prepErr) {
          throw new Error(prepErr instanceof Error ? prepErr.message : "Could not process this image.");
        }
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, progress: 25, status: "signing", preview: prepared.previewUrl } : item
          )
        );

        // Step 2: Get signed upload URL from server
        const signResponse = await fetch("/api/media/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: prepared.file.name,
            size: prepared.file.size,
            sha256: prepared.sha256,
          }),
        });
        const signed = await signResponse.json().catch(() => ({}));
        if (!signResponse.ok) {
          throw new Error(signed.error || `Upload authorization failed (${signResponse.status}).`);
        }

        if (signed.duplicate && signed.asset?.url) {
          updateValue(signed.asset.url);
          setItems((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, progress: 100, status: "done", message: "Using existing copy" } : item
            )
          );
          setTimeout(() => {
            setItems((prev) => prev.filter((item) => item.id !== id));
          }, 3000);
          return;
        }

        setItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, progress: 40, status: "uploading" } : item))
        );

        // Step 3: Upload directly to Supabase Storage via signed URL
        const supabase = getSupabaseBrowserClient();
        if (!supabase) throw new Error("Supabase Storage is not configured for this site.");

        const upload = await supabase.storage
          .from(signed.bucket)
          .uploadToSignedUrl(signed.path, signed.token, prepared.file, {
            contentType: prepared.file.type,
            upsert: false,
          });
        if (upload.error) {
          throw new Error(upload.error.message);
        }

        setItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, progress: 70, status: "finalizing" } : item))
        );

        // Step 4: Server-side finalization (magic byte check, variants, DB)
        const completeResponse = await fetch("/api/media/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: signed.path,
            name: source.name,
            alt,
            allowSvg,
          }),
        });
        const completed = await completeResponse.json().catch(() => ({}));
        if (!completeResponse.ok) {
          throw new Error(completed.error || "Server-side image validation failed.");
        }

        // Success
        const finalUrl = completed.asset?.url;
        if (finalUrl) updateValue(finalUrl);

        setItems((prev) =>
          prev.map((item) =>
            item.id === id
              ? { ...item, progress: 100, status: "done", message: completed.duplicate ? "Using existing copy" : undefined }
              : item
          )
        );

        // Auto-remove completed items after 3s
        setTimeout(() => {
          setItems((prev) => prev.filter((item) => item.id !== id));
        }, 3000);
      } catch (uploadError) {
        const message = uploadError instanceof Error ? uploadError.message : "Upload failed.";
        setItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, status: "error", message } : item))
        );
      }
    },
    [allowSvg, alt, updateValue]
  );

  // ─── Receive files from any source ────────────────

  const receiveFiles = useCallback(
    async (files: File[]) => {
      setError("");
      if (files.length === 0) return;
      if (files.length > MAX_IMAGE_FILES) {
        setError(`Choose up to ${MAX_IMAGE_FILES} images at once.`);
        files = files.slice(0, MAX_IMAGE_FILES);
      }
      // Upload sequentially to avoid overloading
      for (const file of files) {
        await uploadOne(file);
      }
    },
    [uploadOne]
  );

  // ─── Import from URL ─────────────────────────────

  const importUrl = useCallback(
    async (imageUrl: string) => {
      setError("");
      setUrlLoading(true);
      try {
        const response = await fetch("/api/media/from-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: imageUrl, alt, allowSvg }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not import that image URL.");
        updateValue(data.asset.url);
        setUrl("");
      } catch (importError) {
        setError(importError instanceof Error ? importError.message : "Could not import URL.");
      } finally {
        setUrlLoading(false);
      }
    },
    [allowSvg, alt, updateValue]
  );

  // ─── Paste handler ────────────────────────────────

  const handlePaste = useCallback(
    async (event: React.ClipboardEvent<HTMLDivElement>) => {
      const files = Array.from(event.clipboardData.files).filter(
        (file) => file.type.startsWith("image/") || file.name.toLowerCase().endsWith(".heic")
      );
      if (files.length) {
        event.preventDefault();
        await receiveFiles(files);
        return;
      }
      const text = event.clipboardData.getData("text/plain") || event.clipboardData.getData("text/html");
      const match = text.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || text.trim();
      if (/^(https?:\/\/|data:image\/)/i.test(match)) {
        event.preventDefault();
        try {
          if (/^data:image\//i.test(match)) {
            const response = await fetch(match);
            await receiveFiles([
              new File([await response.blob()], "pasted-image.png", { type: response.type || "image/png" }),
            ]);
          } else {
            await importUrl(match);
          }
        } catch (pasteError) {
          setError(pasteError instanceof Error ? pasteError.message : "Could not paste this image.");
        }
      }
    },
    [importUrl, receiveFiles]
  );

  // ─── Clipboard read (button) ──────────────────────

  const readClipboard = async () => {
    try {
      if (!navigator.clipboard?.read) {
        throw new Error("Clipboard image access is not available in this browser. Use Cmd/Ctrl+V instead.");
      }
      const clipItems = await navigator.clipboard.read();
      const files: File[] = [];
      for (const item of clipItems) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type)
          files.push(
            new File([await item.getType(type)], `pasted-${Date.now()}.${type.split("/")[1] || "png"}`, { type })
          );
      }
      if (!files.length) throw new Error("No image was found in the clipboard.");
      await receiveFiles(files);
    } catch (clipErr) {
      setError(clipErr instanceof Error ? clipErr.message : "Could not read the clipboard.");
    }
  };

  // ─── Media library ────────────────────────────────

  const loadLibrary = async () => {
    setLibraryLoading(true);
    try {
      const response = await fetch(`/api/media?q=${encodeURIComponent(librarySearch)}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setLibrary([]);
        // Don't show error if table doesn't exist — just show empty
      } else {
        setLibrary(Array.isArray(data.assets) ? data.assets : []);
      }
    } catch {
      setLibrary([]);
    } finally {
      setLibraryLoading(false);
    }
  };

  const removeValue = (index: number) => {
    const next = currentValues.filter((_, i) => i !== index);
    valueRef.current = multiple ? next : "";
    onChange(multiple ? next : "");
  };

  const moveValue = (from: number, to: number) => {
    if (!multiple || to < 0 || to >= currentValues.length || from === to) return;
    const next = [...currentValues];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    valueRef.current = next;
    onChange(next);
  };

  const setAsCover = (index: number) => {
    moveValue(index, 0);
  };

  const removeUploadItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const retryUploadItem = async (item: UploadItem) => {
    const file = item.sourceFile;
    removeUploadItem(item.id);
    if (file) await uploadOne(file);
  };

  // ─── Status label helper ──────────────────────────

  const statusLabel = (status: UploadStatus) => {
    switch (status) {
      case "preparing": return "Compressing…";
      case "signing": return "Authorizing…";
      case "uploading": return "Uploading…";
      case "finalizing": return "Processing…";
      case "done": return "Done";
      case "error": return "Failed";
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Label row */}
      <div className="flex items-center justify-between gap-3">
        <label className="block text-xs font-semibold text-[#1E1A1A] font-sans">
          {label}
          {required ? " *" : ""}
        </label>
        <span className="text-[10px] text-[#1E1A1A]/50 font-sans">
          {ALLOWED_IMAGE_LABEL}
          {allowSvg ? ", SVG" : ""} · 10 MB max
        </span>
      </div>

      {/* Drop zone */}
      <div
        tabIndex={0}
        role="button"
        aria-label={`${label}: drop, paste, or choose an image`}
        onPaste={handlePaste}
        onDragOver={(e) => {
          e.preventDefault();
          setIsOver(true);
        }}
        onDragLeave={() => setIsOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsOver(false);
          void receiveFiles(Array.from(e.dataTransfer.files));
        }}
        className={`rounded-sm border-2 border-dashed p-4 transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B1F2E]/40 ${
          isOver ? "border-[#6B1F2E] bg-[#FCEDEA]" : "border-[#4A0612]/20 bg-[#FBF6EE]/30"
        }`}
      >
        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-10 items-center gap-2 rounded-sm bg-[#4A0612] px-3 py-2 text-xs font-semibold text-white hover:bg-[#6B1F2E] transition-colors"
          >
            <FolderOpen className="h-4 w-4" /> Choose file
          </button>
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="inline-flex min-h-10 items-center gap-2 rounded-sm border border-[#4A0612]/20 bg-white px-3 py-2 text-xs font-medium text-[#4A0612] hover:bg-[#FBF6EE] transition-colors"
          >
            <Camera className="h-4 w-4" /> Take photo
          </button>
          <button
            type="button"
            onClick={() => void readClipboard()}
            className="inline-flex min-h-10 items-center gap-2 rounded-sm border border-[#4A0612]/20 bg-white px-3 py-2 text-xs font-medium text-[#4A0612] hover:bg-[#FBF6EE] transition-colors"
          >
            <Clipboard className="h-4 w-4" /> Paste image
          </button>
          <button
            type="button"
            onClick={() => {
              setIsOpen(true);
              void loadLibrary();
            }}
            className="inline-flex min-h-10 items-center gap-2 rounded-sm border border-[#4A0612]/20 bg-white px-3 py-2 text-xs font-medium text-[#4A0612] hover:bg-[#FBF6EE] transition-colors"
          >
            <ImageIcon className="h-4 w-4" /> Media library
          </button>
        </div>

        {/* Help text */}
        <p className="mt-2 text-[11px] text-[#1E1A1A]/50 font-sans">
          Drop files here or focus this area and press Cmd/Ctrl+V. Uploads are compressed, verified, and stored securely.
        </p>

        {/* URL import */}
        <div className="mt-3 flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Link2 className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#1E1A1A]/30 pointer-events-none" />
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && url.trim()) {
                  e.preventDefault();
                  void importUrl(url.trim());
                }
              }}
              placeholder="Paste an image URL to re-host it"
              aria-label="Paste image URL"
              className="w-full rounded-sm border border-[#4A0612]/15 bg-white pl-8 pr-3 py-2 text-xs focus:outline-none focus:border-[#6B1F2E]"
            />
          </div>
          <button
            type="button"
            disabled={!url.trim() || urlLoading}
            onClick={() => void importUrl(url.trim())}
            className="rounded-sm border border-[#4A0612]/20 bg-white px-3 py-2 text-xs font-medium hover:bg-[#FBF6EE] transition-colors disabled:opacity-40"
          >
            {urlLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Import"}
          </button>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={inputRef}
          type="file"
          multiple={multiple}
          accept={allowSvg ? "image/*,.svg" : "image/*,.heic,.heif"}
          className="hidden"
          onChange={(e) => {
            void receiveFiles(Array.from(e.target.files || []));
            e.currentTarget.value = "";
          }}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void receiveFiles(Array.from(e.target.files || []));
            e.currentTarget.value = "";
          }}
        />
      </div>

      {/* Error message */}
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-sm bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} className="ml-auto shrink-0 p-0.5 hover:text-red-900">
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Upload queue */}
      {items.length > 0 && (
        <div className="space-y-1">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2 rounded-sm border border-[#4A0612]/10 bg-white px-2.5 py-2 text-xs font-sans"
            >
              {/* Preview */}
              {item.preview && (
                <img
                  src={item.preview}
                  alt=""
                  className="h-8 w-8 rounded-xs object-cover border border-[#4A0612]/10 shrink-0"
                />
              )}

              {/* Name */}
              <span className="min-w-0 flex-1 truncate text-[#1E1A1A]">{item.name}</span>

              {/* Status */}
              {item.status === "done" ? (
                <span className="flex items-center gap-1 text-emerald-600 shrink-0">
                  <Check className="h-3.5 w-3.5" />
                  {item.message || "Done"}
                </span>
              ) : item.status === "error" ? (
                <span className="flex items-center gap-1.5 text-red-600 shrink-0 max-w-[240px]" title={item.message}>
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.message || "Failed"}</span>
                  {item.sourceFile && (
                    <button
                      type="button"
                      onClick={() => void retryUploadItem(item)}
                      className="inline-flex items-center gap-0.5 rounded-xs border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700 hover:bg-red-100 shrink-0"
                      aria-label={`Retry ${item.name}`}
                    >
                      <RefreshCw className="h-2.5 w-2.5" />
                      Retry
                    </button>
                  )}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-[#6B1F2E] shrink-0">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{statusLabel(item.status)}</span>
                </span>
              )}

              {/* Remove button */}
              <button
                type="button"
                onClick={() => removeUploadItem(item.id)}
                className="p-0.5 text-[#1E1A1A]/40 hover:text-red-600 shrink-0"
                aria-label="Remove"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Current images */}
      {currentValues.length > 0 && (
        <div className="space-y-1.5">
          {multiple && currentValues.length > 1 && (
            <p className="text-[11px] text-[#1E1A1A]/60 font-sans">
              Drag photos or use the arrows to arrange the sequence. Photo #1 is the main cover; #2 is the hover photo.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {currentValues.map((image, index) => (
              <div
                key={`${image}-${index}`}
                draggable={multiple && currentValues.length > 1}
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => {
                  if (multiple && dragIndex !== null) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (multiple && dragIndex !== null) {
                    e.preventDefault();
                    e.stopPropagation();
                    moveValue(dragIndex, index);
                    setDragIndex(null);
                  }
                }}
                onDragEnd={() => setDragIndex(null)}
                className={`group relative aspect-square overflow-hidden rounded-sm border bg-[#FBF6EE] ${
                  index === 0
                    ? "border-[#4A0612] ring-1 ring-[#4A0612]/30"
                    : "border-[#4A0612]/15"
                } ${multiple && currentValues.length > 1 ? "cursor-grab active:cursor-grabbing" : ""} ${
                  dragIndex === index ? "opacity-50" : ""
                }`}
              >
                <img
                  src={image}
                  alt={alt || `${label} ${index + 1}`}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = "";
                    (e.target as HTMLImageElement).alt = "Image not found";
                  }}
                />
                <span
                  className={`absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold shadow-sm ${
                    index === 0
                      ? "bg-[#4A0612] text-white"
                      : index === 1 && multiple
                      ? "bg-[#6B1F2E] text-white"
                      : "bg-black/65 text-white"
                  }`}
                >
                  {index === 0 ? "Cover" : index === 1 && multiple ? "2 · Hover" : `#${index + 1}`}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${label} ${index + 1}`}
                  onClick={() => removeValue(index)}
                  className="absolute right-1.5 top-1.5 rounded-full bg-white/95 p-1 text-red-700 shadow-sm hover:bg-red-50 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>

                {multiple && currentValues.length > 1 && (
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-black/65 px-1.5 py-1 text-white">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveValue(index, index - 1)}
                        aria-label={`Move photo ${index + 1} left`}
                        className="rounded-xs p-0.5 hover:bg-white/20 disabled:opacity-30"
                      >
                        <ArrowLeft className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={index === currentValues.length - 1}
                        onClick={() => moveValue(index, index + 1)}
                        aria-label={`Move photo ${index + 1} right`}
                        className="rounded-xs p-0.5 hover:bg-white/20 disabled:opacity-30"
                      >
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                    {index > 0 && (
                      <button
                        type="button"
                        onClick={() => setAsCover(index)}
                        className="inline-flex items-center gap-0.5 rounded-xs bg-white/15 px-1.5 py-0.5 text-[9px] font-medium hover:bg-white/30"
                        title="Make main cover photo"
                      >
                        <Star className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />
                        <span>Set Cover</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Alt text */}
      {(currentValues.length > 0 || required) && onAltChange && (
        <div>
          <label className="mb-1 block text-[11px] text-[#1E1A1A]/70 font-sans">
            Alt text{required ? " (required before publishing)" : ""}
          </label>
          <input
            value={alt}
            onChange={(e) => onAltChange?.(e.target.value)}
            required={required}
            placeholder="Describe the image for screen readers and SEO"
            className="w-full rounded-sm border border-[#4A0612]/15 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#6B1F2E]"
          />
        </div>
      )}

      {/* Media library modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-xs p-3 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Media library"
            className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-sm bg-[#FBF6EE] shadow-xl flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#4A0612]/10 px-4 py-3 shrink-0">
              <h3 className="font-display text-xl text-[#1E1A1A]">Media Library</h3>
              <button
                type="button"
                aria-label="Close media library"
                onClick={() => setIsOpen(false)}
                className="p-1 text-[#1E1A1A]/60 hover:text-[#1E1A1A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Search */}
            <div className="flex gap-2 border-b border-[#4A0612]/10 p-3 shrink-0">
              <div className="flex flex-1 items-center gap-2 rounded-sm border border-[#4A0612]/15 bg-white px-3">
                <Search className="h-4 w-4 text-[#1E1A1A]/40" />
                <input
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void loadLibrary();
                  }}
                  placeholder="Search filename or alt text…"
                  className="w-full py-2 text-xs outline-none bg-transparent"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadLibrary()}
                className="rounded-sm bg-[#4A0612] px-3 text-xs text-white hover:bg-[#6B1F2E] transition-colors"
              >
                {libraryLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Search"}
              </button>
            </div>

            {/* Grid */}
            <div className="overflow-y-auto p-4 flex-1">
              {libraryLoading ? (
                <div className="flex items-center justify-center py-12 text-[#1E1A1A]/50">
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  <span className="text-xs font-sans">Loading…</span>
                </div>
              ) : library.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {library.map((asset) => (
                    <div
                      key={asset.id}
                      className="overflow-hidden rounded-sm border border-[#4A0612]/15 bg-white text-left hover:border-[#6B1F2E] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          updateValue(asset.url);
                          setIsOpen(false);
                        }}
                        className="block w-full text-left"
                      >
                        <div className="aspect-square bg-[#FBF6EE]">
                          <img
                            src={asset.url}
                            alt={asset.alt || asset.filename}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="truncate px-2 py-1.5 text-[10px] font-sans">
                          {asset.filename}
                          <span className="block text-[#1E1A1A]/50">
                            {asset.width && asset.height ? `${asset.width}×${asset.height}` : ""}
                            {asset.size_bytes ? ` · ${(asset.size_bytes / 1024).toFixed(0)} KB` : ""}
                          </span>
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center">
                  <ImageIcon className="h-8 w-8 mx-auto text-[#1E1A1A]/20 mb-2" />
                  <p className="text-xs text-[#1E1A1A]/60 font-sans">
                    No images found. Upload some images first using the uploader above.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
