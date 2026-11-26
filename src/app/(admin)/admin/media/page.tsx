"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Image as ImageIcon,
  Search,
  Trash2,
  X,
  CheckCircle2,
  Loader2,
  Copy,
  Upload,
  Grid3X3,
  List,
  AlertCircle,
} from "lucide-react";
import ImageUploader from "@/components/admin/ImageUploader";
import { cn } from "@/lib/utils";
import type { MediaAssetRecord } from "@/lib/media-registry";

export default function AdminMediaPage() {
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [showUploader, setShowUploader] = useState(false);
  const [tableExists, setTableExists] = useState(true);
  const [editingAsset, setEditingAsset] = useState<MediaAssetRecord | null>(null);
  const [editAlt, setEditAlt] = useState("");
  const [confirmDeleteAsset, setConfirmDeleteAsset] = useState<MediaAssetRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), type === "error" ? 5000 : 3000);
  };

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/media?q=${encodeURIComponent(search)}`, {
        cache: "no-store",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error?.includes("media_assets") || data.error?.includes("schema cache")) {
          setTableExists(false);
          setAssets([]);
        } else if (data.error) {
          showToast(data.error, "error");
        }
        return;
      }
      setTableExists(true);
      setAssets(Array.isArray(data.assets) ? data.assets : []);
    } catch {
      setAssets([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAssets();
  }, [loadAssets]);

  const handleDelete = async (asset: MediaAssetRecord) => {
    setDeletingId(asset.id);
    try {
      const res = await fetch(`/api/media?id=${encodeURIComponent(asset.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Could not delete this image.", "error");
        return;
      }
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      setConfirmDeleteAsset(null);
      if (editingAsset?.id === asset.id) setEditingAsset(null);
      showToast(`Deleted "${asset.filename}"`);
    } catch {
      showToast("Could not delete this image.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    showToast("URL copied to clipboard");
  };

  const totalSizeKB = assets.reduce((sum, a) => sum + (a.size_bytes || 0), 0) / 1024;

  return (
    <div className="space-y-8">
      {/* Toast */}
      {toast && (
        <div
          className={cn(
            "fixed top-6 right-6 z-50 px-4 py-2.5 rounded-sm shadow-xl flex items-center gap-2 text-xs font-sans animate-in slide-in-from-top duration-200",
            toast.type === "error"
              ? "bg-red-900 text-white"
              : "bg-[#4A0612] text-[#FCEDEA]"
          )}
        >
          {toast.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-red-200 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#25D366] shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#4A0612]/10">
        <div>
          <div className="flex items-center gap-2 text-[#6B1F2E] text-xs font-sans font-medium uppercase tracking-widest mb-1">
            <ImageIcon className="w-4 h-4" />
            <span>Media Library</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl text-[#1E1A1A] font-normal tracking-tight">
            Media Library
          </h1>
          <p className="font-sans text-xs text-[#1E1A1A]/60 mt-1 max-w-2xl">
            Upload, manage, and organise all images used across your store — products, banners, journal covers, and more.
          </p>
        </div>
        <button
          onClick={() => setShowUploader(!showUploader)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-sm transition-colors shadow-xs"
        >
          <Upload className="w-4 h-4" />
          <span>{showUploader ? "Hide Uploader" : "Upload Images"}</span>
        </button>
      </div>

      {/* Migration notice */}
      {!tableExists && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs font-sans text-amber-800">
            <p className="font-semibold mb-1">Database migration required</p>
            <p className="text-amber-700">
              The <code className="bg-amber-100 px-1 rounded">media_assets</code> table doesn&apos;t exist yet.
              Run the SQL in <code className="bg-amber-100 px-1 rounded">supabase/media-setup.sql</code> in your
              Supabase SQL Editor to enable the full media library. Images can still be uploaded — they&apos;ll be
              stored in Supabase Storage and their URLs returned directly.
            </p>
          </div>
        </div>
      )}

      {/* Upload area */}
      {showUploader && (
        <div className="bg-white p-5 rounded-sm border border-[#4A0612]/10 shadow-xs">
          <ImageUploader
            value={[]}
            onChange={(urls) => {
              // Refresh asset list after upload
              void loadAssets();
            }}
            label="Upload new images"
            multiple
          />
        </div>
      )}

      {/* Stats */}
      {tableExists && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 font-sans">
          <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10 shadow-xs">
            <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 block font-medium">Total Images</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-display text-[#1E1A1A]">{assets.length}</span>
              <span className="text-[11px] text-[#6B1F2E]">uploaded</span>
            </div>
          </div>
          <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10 shadow-xs">
            <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 block font-medium">Total Size</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-display text-[#1E1A1A]">
                {totalSizeKB > 1024 ? `${(totalSizeKB / 1024).toFixed(1)} MB` : `${totalSizeKB.toFixed(0)} KB`}
              </span>
            </div>
          </div>
          <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10 shadow-xs">
            <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 block font-medium">JPEG/PNG</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-display text-[#1E1A1A]">
                {assets.filter((a) => ["image/jpeg", "image/png"].includes(a.mime_type)).length}
              </span>
            </div>
          </div>
          <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10 shadow-xs">
            <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 block font-medium">WebP/AVIF</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-display text-[#1E1A1A]">
                {assets.filter((a) => ["image/webp", "image/avif"].includes(a.mime_type)).length}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-4 bg-white p-3.5 rounded-sm border border-[#4A0612]/10">
        <div className="relative w-full sm:w-80">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void loadAssets();
            }}
            placeholder="Search by filename or alt text…"
            className="w-full pl-9 pr-3.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
          />
          <Search className="w-4 h-4 text-[#1E1A1A]/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          {search && (
            <button
              onClick={() => {
                setSearch("");
                // Will trigger reload via useEffect
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1E1A1A]/40 hover:text-[#1E1A1A]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewMode("grid")}
            className={cn(
              "p-2 rounded-sm transition-colors",
              viewMode === "grid" ? "bg-[#4A0612] text-white" : "text-[#1E1A1A]/60 hover:bg-[#FBF6EE]"
            )}
          >
            <Grid3X3 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode("list")}
            className={cn(
              "p-2 rounded-sm transition-colors",
              viewMode === "list" ? "bg-[#4A0612] text-white" : "text-[#1E1A1A]/60 hover:bg-[#FBF6EE]"
            )}
          >
            <List className="w-4 h-4" />
          </button>
          <span className="text-xs font-sans text-[#1E1A1A]/50 hidden sm:inline">{assets.length} images</span>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[#6B1F2E]" />
          <span className="ml-2 text-xs font-sans text-[#1E1A1A]/60">Loading media…</span>
        </div>
      ) : assets.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-[#4A0612]/15 rounded-sm">
          <ImageIcon className="w-10 h-10 mx-auto text-[#1E1A1A]/15 mb-3" />
          <p className="text-sm text-[#1E1A1A]/60 font-sans">No images uploaded yet.</p>
          <button
            onClick={() => setShowUploader(true)}
            className="mt-3 text-xs text-[#6B1F2E] font-semibold uppercase tracking-wider hover:underline"
          >
            + Upload your first image
          </button>
        </div>
      ) : viewMode === "grid" ? (
        /* Grid view */
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="group bg-white rounded-sm border border-[#4A0612]/10 overflow-hidden shadow-xs hover:border-[#6B1F2E]/40 transition-colors"
            >
              <div className="aspect-square bg-[#FBF6EE] relative overflow-hidden">
                <img
                  src={asset.url}
                  alt={asset.alt || asset.filename}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
                {/* Hover overlay */}
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <button
                    onClick={() => copyUrl(asset.url)}
                    className="p-2 bg-white/90 rounded-full text-[#1E1A1A] hover:bg-white"
                    title="Copy URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setEditingAsset(asset);
                      setEditAlt(asset.alt || "");
                    }}
                    className="p-2 bg-white/90 rounded-full text-[#1E1A1A] hover:bg-white"
                    title="Edit"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setConfirmDeleteAsset(asset)}
                    disabled={deletingId === asset.id}
                    className="p-2 bg-white/90 rounded-full text-red-700 hover:bg-white disabled:opacity-50"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="p-2.5 text-[10px] font-sans">
                <p className="truncate text-[#1E1A1A] font-medium">{asset.filename}</p>
                <p className="text-[#1E1A1A]/50 mt-0.5">
                  {asset.width && asset.height ? `${asset.width}×${asset.height}` : ""}
                  {asset.size_bytes ? ` · ${(asset.size_bytes / 1024).toFixed(0)} KB` : ""}
                  {asset.mime_type ? ` · ${asset.mime_type.split("/")[1]?.toUpperCase()}` : ""}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* List view */
        <div className="bg-white rounded-sm border border-[#4A0612]/10 overflow-x-auto">
          <table className="w-full text-xs font-sans">
            <thead>
              <tr className="border-b border-[#4A0612]/10 text-[#1E1A1A]/60 text-left">
                <th className="px-3 py-2.5 font-medium"></th>
                <th className="px-3 py-2.5 font-medium">Filename</th>
                <th className="px-3 py-2.5 font-medium hidden sm:table-cell">Dimensions</th>
                <th className="px-3 py-2.5 font-medium hidden sm:table-cell">Size</th>
                <th className="px-3 py-2.5 font-medium hidden md:table-cell">Type</th>
                <th className="px-3 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => (
                <tr key={asset.id} className="border-b border-[#4A0612]/5 hover:bg-[#FBF6EE]/30">
                  <td className="px-3 py-2">
                    <img
                      src={asset.url}
                      alt=""
                      className="w-8 h-8 rounded-xs object-cover border border-[#4A0612]/10"
                      loading="lazy"
                    />
                  </td>
                  <td className="px-3 py-2 max-w-[200px] truncate text-[#1E1A1A] font-medium">
                    {asset.filename}
                    {asset.alt && <span className="block text-[#1E1A1A]/40 truncate">{asset.alt}</span>}
                  </td>
                  <td className="px-3 py-2 text-[#1E1A1A]/60 hidden sm:table-cell">
                    {asset.width && asset.height ? `${asset.width}×${asset.height}` : "—"}
                  </td>
                  <td className="px-3 py-2 text-[#1E1A1A]/60 hidden sm:table-cell">
                    {asset.size_bytes ? `${(asset.size_bytes / 1024).toFixed(0)} KB` : "—"}
                  </td>
                  <td className="px-3 py-2 hidden md:table-cell">
                    <span className="inline-block px-1.5 py-0.5 bg-[#4A0612]/5 text-[#6B1F2E] text-[10px] rounded-xs font-medium">
                      {asset.mime_type?.split("/")[1]?.toUpperCase() || "—"}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => copyUrl(asset.url)}
                        className="p-1.5 text-[#1E1A1A]/50 hover:text-[#6B1F2E]"
                        title="Copy URL"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setConfirmDeleteAsset(asset)}
                        disabled={deletingId === asset.id}
                        className="p-1.5 text-red-500 hover:text-red-700 disabled:opacity-50"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit modal */}
      {editingAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-xs" onClick={() => setEditingAsset(null)} />
          <div className="relative w-full max-w-lg bg-white rounded-sm shadow-2xl p-6 z-10 border border-[#4A0612]/10">
            <div className="flex items-center justify-between pb-3 border-b border-[#4A0612]/10 mb-4">
              <h2 className="font-display text-2xl text-[#1E1A1A]">Image Details</h2>
              <button onClick={() => setEditingAsset(null)} className="p-1 text-[#1E1A1A]/60 hover:text-[#1E1A1A]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-video bg-[#FBF6EE] rounded-sm overflow-hidden border border-[#4A0612]/10 mb-4">
              <img
                src={editingAsset.url}
                alt={editingAsset.alt || editingAsset.filename}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="space-y-3 font-sans text-xs">
              <div className="flex items-center justify-between p-2 bg-[#FBF6EE]/50 rounded-sm">
                <span className="text-[#1E1A1A]/60">Filename</span>
                <span className="text-[#1E1A1A] font-medium">{editingAsset.filename}</span>
              </div>
              <div className="flex items-center justify-between p-2 bg-[#FBF6EE]/50 rounded-sm">
                <span className="text-[#1E1A1A]/60">Dimensions</span>
                <span className="text-[#1E1A1A]">
                  {editingAsset.width && editingAsset.height
                    ? `${editingAsset.width} × ${editingAsset.height} px`
                    : "Unknown"}
                </span>
              </div>
              <div className="flex items-center justify-between p-2 bg-[#FBF6EE]/50 rounded-sm">
                <span className="text-[#1E1A1A]/60">Size</span>
                <span className="text-[#1E1A1A]">
                  {editingAsset.size_bytes ? `${(editingAsset.size_bytes / 1024).toFixed(0)} KB` : "Unknown"}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E1A1A] mb-1">URL</label>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={editingAsset.url}
                    className="flex-1 px-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm text-[11px] font-mono"
                  />
                  <button
                    onClick={() => copyUrl(editingAsset.url)}
                    className="px-3 py-2 bg-[#4A0612] text-white text-xs rounded-sm hover:bg-[#6B1F2E]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-[#4A0612]/10 flex justify-between">
              <button
                onClick={() => setConfirmDeleteAsset(editingAsset)}
                disabled={deletingId === editingAsset.id}
                className="px-3 py-2 text-xs text-red-700 border border-red-200 rounded-sm hover:bg-red-50 disabled:opacity-50"
              >
                Delete Image
              </button>
              <button
                onClick={() => setEditingAsset(null)}
                className="px-4 py-2 bg-[#4A0612] text-white text-xs rounded-sm hover:bg-[#6B1F2E]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {confirmDeleteAsset && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => {
              if (!deletingId) setConfirmDeleteAsset(null);
            }}
          />
          <div className="relative w-full max-w-sm bg-white rounded-sm shadow-2xl p-5 z-10 border border-[#4A0612]/15 font-sans">
            <h3 className="font-display text-xl text-[#1E1A1A] mb-1.5">Delete Image?</h3>
            <p className="text-xs text-[#1E1A1A]/70 mb-4">
              Are you sure you want to permanently delete{" "}
              <span className="font-semibold text-[#1E1A1A]">{confirmDeleteAsset.filename}</span>? This cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteAsset(null)}
                disabled={deletingId === confirmDeleteAsset.id}
                className="px-3.5 py-2 text-xs text-[#1E1A1A]/70 border border-[#4A0612]/15 rounded-sm hover:bg-[#FBF6EE] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleDelete(confirmDeleteAsset)}
                disabled={deletingId === confirmDeleteAsset.id}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-700 hover:bg-red-800 text-white text-xs font-medium rounded-sm disabled:opacity-50"
              >
                {deletingId === confirmDeleteAsset.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{deletingId === confirmDeleteAsset.id ? "Deleting…" : "Delete"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

