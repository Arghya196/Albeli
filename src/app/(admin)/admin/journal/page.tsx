"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  BookOpen,
  Plus,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
  CheckCircle2,
  Clock,
  Sparkles,
  ExternalLink,
  Save,
  X,
  FileText,
} from "lucide-react";
import type { BlogPostItem } from "@/lib/journal-types";
import { slugify } from "@/lib/utils";
import ImageUploader from "@/components/admin/ImageUploader";

const FALLBACK_BLOG_POSTS: BlogPostItem[] = [];

export default function AdminJournalPage() {
  const [posts, setPosts] = useState<BlogPostItem[]>([]);
  const [trashPosts, setTrashPosts] = useState<BlogPostItem[]>([]);
  const [viewMode, setViewMode] = useState<"all" | "published" | "drafts" | "trash">("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState("");

  // Editor Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<BlogPostItem | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formCategory, setFormCategory] = useState("Styling Guide");
  const [formAuthor, setFormAuthor] = useState("Albeli Editorial");
  const [formExcerpt, setFormExcerpt] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formCoverImage, setFormCoverImage] = useState("/images/hero-1.jpg");
  const [formCoverAlt, setFormCoverAlt] = useState("");
  const [inlineImage, setInlineImage] = useState("");
  const [formReadingTime, setFormReadingTime] = useState(4);
  const [formPublished, setFormPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3000);
  };

  const loadPosts = useCallback(async () => {
    try {
      setLoading(true);
      const [allRes, trashRes] = await Promise.all([
        fetch("/api/journal?all=true"),
        fetch("/api/journal?trash=true"),
      ]);

      if (allRes.ok) {
        const data = await allRes.json();
        setPosts(Array.isArray(data.posts) ? data.posts : FALLBACK_BLOG_POSTS);
      }
      if (trashRes.ok) {
        const tData = await trashRes.json();
        setTrashPosts(Array.isArray(tData.posts) ? tData.posts : []);
      }
    } catch {
      setPosts(FALLBACK_BLOG_POSTS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // This fetch hydrates the admin list after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPosts();
  }, [loadPosts]);

  const handleOpenAdd = () => {
    setEditingPost(null);
    setFormTitle("");
    setFormSlug("");
    setFormCategory("Styling Guide");
    setFormAuthor("Albeli Editorial");
    setFormExcerpt("");
    setFormContent("");
    setFormCoverImage("/images/hero-1.jpg");
    setFormCoverAlt("");
    setInlineImage("");
    setFormReadingTime(4);
    setFormPublished(true);
    setModalOpen(true);
  };

  const handleOpenEdit = (p: BlogPostItem) => {
    setEditingPost(p);
    setFormTitle(p.title);
    setFormSlug(p.slug);
    setFormCategory(p.category);
    setFormAuthor(p.author);
    setFormExcerpt(p.excerpt);
    setFormContent(p.content);
    setFormCoverImage(p.coverImageUrl);
    setFormCoverAlt("");
    setInlineImage("");
    setFormReadingTime(p.readingTimeMinutes);
    setFormPublished(p.isPublished);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;

    setSaving(true);
    const postPayload = {
      id: editingPost?.id,
      title: formTitle.trim(),
      slug: formSlug.trim() || slugify(formTitle.trim()),
      category: formCategory,
      author: formAuthor,
      excerpt: formExcerpt,
      content: formContent,
      coverImageUrl: formCoverImage,
      readingTimeMinutes: Number(formReadingTime) || 4,
      isPublished: formPublished,
    };

    try {
      const res = await fetch("/api/journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(postPayload),
      });

      if (res.ok) {
        showToast(editingPost ? "Story updated successfully" : "New story published to Journal");
        setModalOpen(false);
        loadPosts();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to save story");
      }
    } catch {
      alert("Network error saving story");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (post: BlogPostItem) => {
    try {
      const res = await fetch("/api/journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...post, isPublished: !post.isPublished }),
      });
      if (res.ok) {
        showToast(post.isPublished ? "Story unpublished (moved to drafts)" : "Story published to storefront");
        loadPosts();
      }
    } catch {
      alert("Error toggling publish state");
    }
  };

  const handleSoftDelete = async (id: string, title: string) => {
    if (!confirm(`Move "${title}" to Trash?`)) return;
    try {
      const res = await fetch(`/api/journal?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        showToast("Story moved to Trash");
        loadPosts();
      }
    } catch {
      alert("Error deleting story");
    }
  };

  const handleRestore = async (id: string) => {
    try {
      const res = await fetch("/api/journal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "restore" }),
      });
      if (res.ok) {
        showToast("Story restored successfully");
        loadPosts();
      }
    } catch {
      alert("Error restoring story");
    }
  };

  const handlePermanentDelete = async (id: string, title: string) => {
    if (!confirm(`Permanently delete "${title}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/journal?id=${id}&permanent=true`, { method: "DELETE" });
      if (res.ok) {
        showToast("Story permanently deleted");
        loadPosts();
      }
    } catch {
      alert("Error permanently deleting story");
    }
  };

  const filteredPosts = useMemo(() => {
    const list = viewMode === "trash" ? trashPosts : posts;
    return list.filter((p) => {
      const q = search.toLowerCase();
      const matchesSearch =
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q);

      if (!matchesSearch) return false;
      if (viewMode === "published") return p.isPublished;
      if (viewMode === "drafts") return !p.isPublished;
      return true;
    });
  }, [posts, trashPosts, viewMode, search]);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#4A0612] text-[#FCEDEA] px-4 py-2.5 rounded-sm shadow-lg text-xs font-sans flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-[#B8923A]" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-baseline justify-between gap-4 pb-6 border-b border-[#4A0612]/10">
        <div>
          <h1 className="font-display text-3xl text-[#1E1A1A] font-normal tracking-tight">
            Journal & Editorial CMS
          </h1>
          <p className="font-sans text-xs text-[#1E1A1A]/60 mt-1">
            Publish artisan stories, styling guides, and karigar notes with SEO structured metadata.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-sm transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Write New Story</span>
        </button>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-sm border border-[#4A0612]/10">
        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setViewMode("all")}
            className={`px-3 py-1.5 rounded-xs text-xs font-sans font-medium transition-colors ${
              viewMode === "all"
                ? "bg-[#4A0612] text-[#FCEDEA]"
                : "text-[#1E1A1A]/60 hover:text-[#1E1A1A] hover:bg-[#FBF6EE]"
            }`}
          >
            All Stories ({posts.length})
          </button>
          <button
            onClick={() => setViewMode("published")}
            className={`px-3 py-1.5 rounded-xs text-xs font-sans font-medium transition-colors ${
              viewMode === "published"
                ? "bg-[#4A0612] text-[#FCEDEA]"
                : "text-[#1E1A1A]/60 hover:text-[#1E1A1A] hover:bg-[#FBF6EE]"
            }`}
          >
            Published ({posts.filter((p) => p.isPublished).length})
          </button>
          <button
            onClick={() => setViewMode("drafts")}
            className={`px-3 py-1.5 rounded-xs text-xs font-sans font-medium transition-colors ${
              viewMode === "drafts"
                ? "bg-[#4A0612] text-[#FCEDEA]"
                : "text-[#1E1A1A]/60 hover:text-[#1E1A1A] hover:bg-[#FBF6EE]"
            }`}
          >
            Drafts ({posts.filter((p) => !p.isPublished).length})
          </button>
          <button
            onClick={() => setViewMode("trash")}
            className={`px-3 py-1.5 rounded-xs text-xs font-sans font-medium transition-colors ${
              viewMode === "trash"
                ? "bg-red-800 text-white"
                : "text-red-700/70 hover:text-red-800 hover:bg-red-50"
            }`}
          >
            Trash ({trashPosts.length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search stories..."
            className="w-full pl-8 pr-3 py-1.5 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
          />
          <Search className="w-3.5 h-3.5 text-[#1E1A1A]/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* Stories Table / List */}
      <div className="bg-white rounded-sm border border-[#4A0612]/10 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-12 text-center text-xs text-[#1E1A1A]/60 font-sans">
            Loading stories...
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#1E1A1A]/50 font-sans">
            {viewMode === "trash" ? "Trash is empty." : "No stories match your criteria."}
          </div>
        ) : (
          <div className="divide-y divide-[#4A0612]/5">
            {filteredPosts.map((post) => (
              <div
                key={post.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-[#FBF6EE]/20 transition-colors"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-16 h-12 rounded-xs overflow-hidden bg-[#FBF6EE] shrink-0 border border-[#4A0612]/10">
                    <img
                      src={post.coverImageUrl}
                      alt={post.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[#6B1F2E] px-1.5 py-0.5 bg-[#4A0612]/5 rounded-2xs">
                        {post.category}
                      </span>
                      {post.isPublished ? (
                        <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-2xs font-medium">
                          Published
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-2xs font-medium">
                          Draft
                        </span>
                      )}
                      <span className="text-[11px] text-[#1E1A1A]/40 font-sans">
                        {post.readingTimeMinutes} min read
                      </span>
                    </div>

                    <h3 className="font-display text-base text-[#1E1A1A] font-medium truncate">
                      {post.title}
                    </h3>

                    <p className="text-xs text-[#1E1A1A]/60 truncate max-w-xl font-sans mt-0.5">
                      {post.excerpt}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end border-t sm:border-t-0 pt-2 sm:pt-0 border-[#4A0612]/5">
                  {viewMode === "trash" ? (
                    <>
                      <button
                        onClick={() => handleRestore(post.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xs text-xs font-sans font-medium transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                      <button
                        onClick={() => handlePermanentDelete(post.id, post.title)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-xs text-xs font-sans font-medium transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Permanently</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <Link
                        href={`/journal/${post.slug}`}
                        target="_blank"
                        className="p-2 text-[#1E1A1A]/60 hover:text-[#4A0612] hover:bg-[#FBF6EE] rounded-xs transition-colors"
                        title="View Public Story"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </Link>

                      <button
                        onClick={() => handleTogglePublish(post)}
                        className={`p-2 rounded-xs transition-colors ${
                          post.isPublished
                            ? "text-emerald-700 hover:bg-emerald-50"
                            : "text-[#1E1A1A]/40 hover:text-[#1E1A1A] hover:bg-[#FBF6EE]"
                        }`}
                        title={post.isPublished ? "Unpublish Story" : "Publish Story"}
                      >
                        {post.isPublished ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>

                      <button
                        onClick={() => handleOpenEdit(post)}
                        className="p-2 text-[#1E1A1A]/70 hover:text-[#6B1F2E] hover:bg-[#FBF6EE] rounded-xs transition-colors"
                        title="Edit Story"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleSoftDelete(post.id, post.title)}
                        className="p-2 text-red-600/70 hover:text-red-700 hover:bg-red-50 rounded-xs transition-colors"
                        title="Move to Trash"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Editor Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-sm border border-[#4A0612]/20 shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-[#4A0612]/10 flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl text-[#1E1A1A]">
                  {editingPost ? "Edit Journal Story" : "Write New Journal Story"}
                </h2>
                <p className="text-[11px] text-[#1E1A1A]/50 font-sans">
                  Articles are automatically formatted into readable editorial chapters.
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#1E1A1A]/40 hover:text-[#1E1A1A] rounded-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-medium text-[#1E1A1A]/70 uppercase tracking-wider mb-1 font-sans">
                  Story Title *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => {
                    setFormTitle(e.target.value);
                    if (!editingPost) setFormSlug(slugify(e.target.value));
                  }}
                  placeholder="e.g. The Lost Art of Old Delhi Meenakari Enamelling"
                  required
                  className="w-full px-3 py-2 bg-[#FBF6EE]/30 border border-[#4A0612]/20 rounded-xs text-sm font-sans focus:outline-none focus:border-[#6B1F2E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1E1A1A]/70 uppercase tracking-wider mb-1 font-sans">
                    URL Slug
                  </label>
                  <input
                    type="text"
                    value={formSlug}
                    onChange={(e) => setFormSlug(slugify(e.target.value))}
                    required
                    className="w-full px-3 py-2 bg-[#FBF6EE]/30 border border-[#4A0612]/20 rounded-xs text-xs font-mono focus:outline-none focus:border-[#6B1F2E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1E1A1A]/70 uppercase tracking-wider mb-1 font-sans">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FBF6EE]/30 border border-[#4A0612]/20 rounded-xs text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                  >
                    <option value="Styling Guide">Styling Guide</option>
                    <option value="Artisan Craft">Artisan Craft</option>
                    <option value="Curations">Curations</option>
                    <option value="Karigar Stories">Karigar Stories</option>
                    <option value="Editorial">Editorial</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1E1A1A]/70 uppercase tracking-wider mb-1 font-sans">
                    Author
                  </label>
                  <input
                    type="text"
                    value={formAuthor}
                    onChange={(e) => setFormAuthor(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FBF6EE]/30 border border-[#4A0612]/20 rounded-xs text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1E1A1A]/70 uppercase tracking-wider mb-1 font-sans">
                    Reading Time (Minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={formReadingTime}
                    onChange={(e) => setFormReadingTime(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#FBF6EE]/30 border border-[#4A0612]/20 rounded-xs text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                  />
                </div>
              </div>

              <ImageUploader
                label="Cover image"
                value={formCoverImage}
                onChange={(next) => setFormCoverImage(String(next))}
                alt={formCoverAlt}
                onAltChange={setFormCoverAlt}
              />

              <div>
                <label className="block text-xs font-medium text-[#1E1A1A]/70 uppercase tracking-wider mb-1 font-sans">
                  Excerpt (Summary / Meta description) *
                </label>
                <textarea
                  rows={2}
                  value={formExcerpt}
                  onChange={(e) => setFormExcerpt(e.target.value)}
                  placeholder="Short introductory summary for cards and search engine results..."
                  required
                  className="w-full px-3 py-2 bg-[#FBF6EE]/30 border border-[#4A0612]/20 rounded-xs text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                />
                <div className="mt-3 rounded-sm border border-[#4A0612]/10 bg-[#FBF6EE]/40 p-3">
                  <ImageUploader
                    label="Add an inline story image"
                    value={inlineImage}
                    onChange={(next) => {
                      const image = String(next);
                      setInlineImage(image);
                      if (image) setFormContent((current) => `${current}\n\n![Story image](${image})`);
                    }}
                  />
                  <p className="mt-1 text-[10px] text-[#1E1A1A]/50">Pasted or dropped images are uploaded to Albeli Storage and inserted as Markdown, never kept as base64.</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E1A1A]/70 uppercase tracking-wider mb-1 font-sans">
                  Story Content (Markdown supported) *
                </label>
                <textarea
                  rows={7}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="Write story text. Use ### Chapter Title for section headings and double newlines for paragraphs."
                  required
                  className="w-full px-3 py-2 bg-[#FBF6EE]/30 border border-[#4A0612]/20 rounded-xs text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="publishedToggle"
                  checked={formPublished}
                  onChange={(e) => setFormPublished(e.target.checked)}
                  className="rounded-xs text-[#4A0612] focus:ring-[#6B1F2E]"
                />
                <label htmlFor="publishedToggle" className="text-xs font-sans text-[#1E1A1A]/80 cursor-pointer">
                  Publish to storefront immediately (uncheck to save as draft)
                </label>
              </div>

              <div className="pt-4 border-t border-[#4A0612]/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-[#4A0612]/20 text-[#1E1A1A] text-xs font-sans rounded-xs hover:bg-[#FBF6EE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-xs transition-colors flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? "Saving..." : "Save Story"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
