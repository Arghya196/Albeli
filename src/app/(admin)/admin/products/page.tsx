"use client";

import { useState, useEffect, Suspense, useCallback, Fragment } from "react";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Trash2,
  Edit2,
  Copy,
  Search,
  SlidersHorizontal,
  X,
  Package,
  Image as ImageIcon,
  Check,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Archive,
  ArchiveRestore,
  ArrowUpDown,
} from "lucide-react";
import { useAdminStore } from "@/lib/store/adminStore";
import { formatPrice, slugify } from "@/lib/utils";
import { isSaleActive } from "@/lib/sale-utils";
import type { PlaceholderProduct } from "@/lib/placeholder-data";
import ImageUploader from "@/components/admin/ImageUploader";

function AdminProductsContent() {
  const searchParams = useSearchParams();
  const {
    products,
    categories,
    addProduct,
    updateProduct,
    deleteProduct,
    archiveProduct,
    unarchiveProduct,
    restoreProduct,
    permanentDeleteProduct,
    deleteAllPlaceholders,
    restoreDefaultVariety,
  } = useAdminStore();

  const [toastMsg, setToastMsg] = useState("");
  const [viewMode, setViewMode] = useState<"catalog" | "archived" | "trash">("catalog");
  const [archivedProducts, setArchivedProducts] = useState<PlaceholderProduct[]>([]);
  const [trashProducts, setTrashProducts] = useState<PlaceholderProduct[]>([]);
  const [sortBy, setSortBy] = useState<
    "category" | "name" | "sku" | "price_asc" | "price_desc" | "stock_asc"
  >("category");

  const loadArchived = useCallback(async () => {
    try {
      const res = await fetch("/api/products?archived=true");
      if (res.ok) {
        const data = await res.json();
        setArchivedProducts(Array.isArray(data.products) ? data.products : []);
      }
    } catch {}
  }, []);

  const loadTrash = useCallback(async () => {
    try {
      const res = await fetch("/api/products?trash=true");
      if (res.ok) {
        const data = await res.json();
        setTrashProducts(Array.isArray(data.products) ? data.products : []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    // This fetch hydrates archived and trash views after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadArchived();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadTrash();
  }, [loadArchived, loadTrash]);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedSubcategory, setSelectedSubcategory] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<PlaceholderProduct | null>(null);
  const [formStep, setFormStep] = useState<1 | 2 | 3>(1);

  // Categories & Subcategories helpers
  const rootCategories = categories.filter((c) => !c.parentId);
  const subcategoriesForCategory = (catNameOrSlug: string) => {
    const parent = categories.find(
      (c) =>
        !c.parentId &&
        (c.name.toLowerCase() === catNameOrSlug.toLowerCase() ||
          c.slug.toLowerCase() === catNameOrSlug.toLowerCase())
    );
    if (!parent) return [];
    return categories.filter((c) => c.parentId === parent.id);
  };

  // Form State for Add / Edit
  const [formData, setFormData] = useState({
    name: "",
    slug: "",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Chandbalis",
    subcategorySlug: "chandbalis",
    price: 1999,
    compareAtPrice: 2499,
    costPrice: 850,
    packagingCost: 65,
    lowStockThreshold: 3,
    stock: 5,
    sku: "ALB-NEW-01",
    description: "",
    materialsCare: "Brass base with 22k antique gold plating.",
    shippingInfo: "Dispatches within 24-48 hours from Delhi.",
    primaryImage: "/images/product-1-a.jpg",
    secondaryImage: "/images/product-1-b.jpg",
    images: ["/images/product-1-a.jpg", "/images/product-1-b.jpg"] as string[],
    primaryAlt: "",
    secondaryAlt: "",
    videoUrl: "",
    badges: ["new_arrival"] as string[],
    outfitPairings: ["Saree", "Kurta Set"],
    saleEnabled: false,
    salePrice: 0,
    saleStartDate: "",
    saleEndDate: "",
    saleLabel: "",
  });
  const [previewImageIdx, setPreviewImageIdx] = useState(0);
  const [customBadgeInput, setCustomBadgeInput] = useState("");

  const toggleBadge = (badge: string) => {
    setFormData((prev) => {
      const exists = prev.badges.includes(badge);
      return {
        ...prev,
        badges: exists
          ? prev.badges.filter((b) => b !== badge)
          : [...prev.badges, badge],
      };
    });
  };

  const handleAddCustomBadge = () => {
    const clean = customBadgeInput.trim();
    if (!clean) return;
    if (!formData.badges.some((b) => b.toLowerCase() === clean.toLowerCase())) {
      setFormData((prev) => ({
        ...prev,
        badges: [...prev.badges, clean],
      }));
    }
    setCustomBadgeInput("");
  };

  const handleOpenAdd = (defaultCat?: string, defaultSub?: string) => {
    setEditingProduct(null);
    setFormStep(1);

    const chosenCatName =
      defaultCat ||
      (selectedCategory !== "all"
        ? rootCategories.find((c) => c.slug === selectedCategory)?.name || "Earrings"
        : "Earrings");

    const subs = subcategoriesForCategory(chosenCatName);
    const chosenSubObj = defaultSub
      ? subs.find(
          (s) =>
            s.slug === defaultSub ||
            s.name.toLowerCase() === defaultSub.toLowerCase()
        )
      : selectedSubcategory !== "all"
      ? subs.find((s) => s.slug === selectedSubcategory)
      : subs[0];

    const chosenSubName = chosenSubObj?.name || subs[0]?.name || "";
    const chosenSubSlug = chosenSubObj?.slug || subs[0]?.slug || "";

    setFormData({
      name: chosenSubName ? `New ${chosenSubName} Design` : "",
      slug: "",
      category: chosenCatName,
      categorySlug: slugify(chosenCatName),
      subcategory: chosenSubName,
      subcategorySlug: chosenSubSlug,
      price: 1999,
      compareAtPrice: 2499,
      costPrice: 850,
      packagingCost: 65,
      lowStockThreshold: 3,
      stock: 6,
      sku: `ALB-${Date.now().toString().slice(-4)}`,
      description: `Handcrafted artisanal ${chosenSubName || "jewellery"} piece designed in Delhi with intricate royal motifs.`,
      materialsCare: "Brass base with 22k antique gold plating. Store in airtight pouch.",
      shippingInfo: "Dispatches within 24-48 hours from Delhi.",
      primaryImage: "/images/product-4-a.jpg",
      secondaryImage: "/images/product-1-b.jpg",
      images: ["/images/product-4-a.jpg", "/images/product-1-b.jpg"],
      primaryAlt: "",
      secondaryAlt: "",
      videoUrl: "",
      badges: ["new_arrival"],
      outfitPairings: ["Festive Kurta", "Saree", "Sharara"],
      saleEnabled: false,
      salePrice: 0,
      saleStartDate: "",
      saleEndDate: "",
      saleLabel: "",
    });
    setPreviewImageIdx(0);
    setModalOpen(true);
  };

  // Listen to incoming search params (e.g. from Categories "Add Jhumka Variety")
  useEffect(() => {
    const cat = searchParams.get("category");
    const sub = searchParams.get("subcategory");
    const isNew = searchParams.get("new") === "true";

    const timer = setTimeout(() => {
      if (cat && cat !== "all") {
        setSelectedCategory(cat);
      }
      if (sub && sub !== "all") {
        setSelectedSubcategory(sub);
      }
      if (isNew) {
        handleOpenAdd(cat || undefined, sub || undefined);
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [searchParams]);

  const handleOpenEdit = (p: PlaceholderProduct) => {
    setEditingProduct(p);
    setFormStep(1);
    setFormData({
      name: p.name,
      slug: p.slug,
      category: p.category,
      categorySlug: p.categorySlug,
      subcategory: p.subcategory || "",
      subcategorySlug: p.subcategorySlug || "",
      price: p.price / 100,
      compareAtPrice: p.compareAtPrice ? p.compareAtPrice / 100 : 0,
      costPrice: p.costPrice ? p.costPrice / 100 : 0,
      packagingCost: p.packagingCost ? p.packagingCost / 100 : 0,
      lowStockThreshold: p.lowStockThreshold ?? 3,
      stock: p.stock,
      sku: p.sku,
      description: p.description,
      materialsCare: p.materialsCare,
      shippingInfo: p.shippingInfo,
      primaryImage: p.primaryImage,
      secondaryImage: p.secondaryImage,
      images:
        p.images && p.images.length > 0
          ? p.images
          : Array.from(new Set([p.primaryImage, p.secondaryImage].filter(Boolean))),
      primaryAlt: "",
      secondaryAlt: "",
      videoUrl: p.videoUrl || "",
      badges: p.badges,
      outfitPairings: p.outfitPairings,
      saleEnabled: p.sale?.enabled || false,
      salePrice: p.sale?.salePricePaise ? p.sale.salePricePaise / 100 : 0,
      saleStartDate: p.sale?.startDate || "",
      saleEndDate: p.sale?.endDate || "",
      saleLabel: p.sale?.label || "",
    });
    setPreviewImageIdx(0);
    setModalOpen(true);
  };

  const handleDuplicate = (p: PlaceholderProduct) => {
    const newTitle = `${p.name} (Variety)`;
    addProduct({
      name: newTitle,
      slug: `${p.slug}-var-${Date.now().toString().slice(-4)}`,
      category: p.category,
      categorySlug: p.categorySlug,
      subcategory: p.subcategory,
      subcategorySlug: p.subcategorySlug,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      stock: p.stock,
      sku: `${p.sku}-V${Date.now().toString().slice(-2)}`,
      description: p.description,
      materialsCare: p.materialsCare,
      shippingInfo: p.shippingInfo,
      primaryImage: p.primaryImage,
      secondaryImage: p.secondaryImage,
      videoUrl: p.videoUrl,
      badges: p.badges,
      sale: undefined,
      outfitPairings: p.outfitPairings,
      isPlaceholder: false,
    });
    setToastMsg(`Created new variety: "${newTitle}" under ${p.subcategory || p.category}`);
    setTimeout(() => setToastMsg(""), 3000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const priceInPaise = Math.round(Number(formData.price) * 100);
    const compareAtInPaise = formData.compareAtPrice ? Math.round(Number(formData.compareAtPrice) * 100) : null;
    const autoSlug = formData.slug ? slugify(formData.slug) : slugify(formData.name);

    const cleanImages = formData.images.filter(Boolean);
    const primaryImg = cleanImages[0] || formData.primaryImage || "/images/product-1-a.jpg";
    const secondaryImg = cleanImages[1] || formData.secondaryImage || primaryImg;
    const finalImages = cleanImages.length > 0 ? cleanImages : Array.from(new Set([primaryImg, secondaryImg].filter(Boolean)));

    if (editingProduct) {
      updateProduct(editingProduct.id, {
        name: formData.name,
        slug: autoSlug,
        category: formData.category,
        categorySlug: slugify(formData.category),
        subcategory: formData.subcategory || undefined,
        subcategorySlug: formData.subcategory ? slugify(formData.subcategory) : undefined,
        price: priceInPaise,
        compareAtPrice: compareAtInPaise,
        costPrice: Math.max(0, Math.round(Number(formData.costPrice || 0) * 100)),
        packagingCost: Math.max(0, Math.round(Number(formData.packagingCost || 0) * 100)),
        lowStockThreshold: Math.max(0, Math.round(Number(formData.lowStockThreshold ?? 3))),
        stock: Number(formData.stock),
        sku: formData.sku,
        description: formData.description,
        materialsCare: formData.materialsCare,
        shippingInfo: formData.shippingInfo,
        primaryImage: primaryImg,
        secondaryImage: secondaryImg,
        images: finalImages,
        videoUrl: formData.videoUrl || undefined,
        badges: formData.badges,
        outfitPairings: formData.outfitPairings,
        sale: formData.saleEnabled ? {
          enabled: true,
          salePricePaise: Math.round(Number(formData.salePrice) * 100),
          startDate: formData.saleStartDate,
          endDate: formData.saleEndDate,
          label: formData.saleLabel || undefined,
        } : undefined,
        status: editingProduct.status || "published",
      });
      if (editingProduct.status === "archived") {
        setArchivedProducts((prev) =>
          prev.map((item) =>
            item.id === editingProduct.id
              ? {
                  ...item,
                  name: formData.name,
                  slug: autoSlug,
                  category: formData.category,
                  categorySlug: slugify(formData.category),
                  subcategory: formData.subcategory || undefined,
                  subcategorySlug: formData.subcategory ? slugify(formData.subcategory) : undefined,
                  price: priceInPaise,
                  compareAtPrice: compareAtInPaise,
                  stock: Number(formData.stock),
                  sku: formData.sku,
                  description: formData.description,
                  materialsCare: formData.materialsCare,
                  shippingInfo: formData.shippingInfo,
                  primaryImage: primaryImg,
                  secondaryImage: secondaryImg,
                  images: finalImages,
                  videoUrl: formData.videoUrl || undefined,
                  badges: formData.badges,
                  outfitPairings: formData.outfitPairings,
                }
              : item
          )
        );
      }
    } else {
      addProduct({
        name: formData.name,
        slug: autoSlug,
        category: formData.category,
        categorySlug: slugify(formData.category),
        subcategory: formData.subcategory || undefined,
        subcategorySlug: formData.subcategory ? slugify(formData.subcategory) : undefined,
        price: priceInPaise,
        compareAtPrice: compareAtInPaise,
        costPrice: Math.max(0, Math.round(Number(formData.costPrice || 0) * 100)),
        packagingCost: Math.max(0, Math.round(Number(formData.packagingCost || 0) * 100)),
        lowStockThreshold: Math.max(0, Math.round(Number(formData.lowStockThreshold ?? 3))),
        stock: Number(formData.stock),
        sku: formData.sku,
        description: formData.description,
        materialsCare: formData.materialsCare,
        shippingInfo: formData.shippingInfo,
        primaryImage: primaryImg,
        secondaryImage: secondaryImg,
        images: finalImages,
        videoUrl: formData.videoUrl || undefined,
        badges: formData.badges,
        outfitPairings: formData.outfitPairings,
        sale: formData.saleEnabled ? {
          enabled: true,
          salePricePaise: Math.round(Number(formData.salePrice) * 100),
          startDate: formData.saleStartDate,
          endDate: formData.saleEndDate,
          label: formData.saleLabel || undefined,
        } : undefined,
        isPlaceholder: false,
      });
    }

    setModalOpen(false);
  };

  // Filter and sort products
  const sourceProducts =
    viewMode === "trash"
      ? trashProducts
      : viewMode === "archived"
      ? archivedProducts
      : products;

  const filteredProducts = sourceProducts
    .filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase()) ||
        (p.subcategory && p.subcategory.toLowerCase().includes(search.toLowerCase()));
      const matchesCategory =
        selectedCategory === "all" || p.categorySlug === selectedCategory;
      const matchesSubcategory =
        selectedSubcategory === "all" || p.subcategorySlug === selectedSubcategory;
      return matchesSearch && matchesCategory && matchesSubcategory;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case "category": {
          const catCmp = (a.category || "").localeCompare(b.category || "");
          if (catCmp !== 0) return catCmp;
          const subCmp = (a.subcategory || "").localeCompare(b.subcategory || "");
          if (subCmp !== 0) return subCmp;
          return a.name.localeCompare(b.name);
        }
        case "name":
          return a.name.localeCompare(b.name);
        case "sku":
          return (a.sku || "").localeCompare(b.sku || "");
        case "price_asc":
          return a.price - b.price;
        case "price_desc":
          return b.price - a.price;
        case "stock_asc":
          return a.stock - b.stock;
        default:
          return 0;
      }
    });

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-6 right-6 z-50 bg-[#4A0612] text-[#FCEDEA] px-4 py-2.5 rounded-sm shadow-xl flex items-center gap-2 text-xs font-sans animate-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4 text-[#25D366]" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-baseline justify-between gap-4 pb-6 border-b border-[#4A0612]/10">
        <div>
          <h1 className="font-display text-3xl text-[#1E1A1A] font-normal tracking-tight">
            Jewellery Designs ({products.length})
          </h1>
          <p className="font-sans text-xs text-[#1E1A1A]/60 mt-1">
            Organize multiple varieties of designs under subcategories (e.g. Jhumkas, Chandbalis, Chokers).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              restoreDefaultVariety();
              setToastMsg("Catalogue refreshed! 20 designs loaded with full multi-item Jhumka varieties.");
              setTimeout(() => setToastMsg(""), 3500);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#FBF6EE] hover:bg-[#6B1F2E] hover:text-[#FCEDEA] text-[#6B1F2E] border border-[#6B1F2E]/30 text-xs font-semibold uppercase tracking-wider rounded-sm transition-colors shadow-2xs"
            title="Restore default multi-item variety for all subcategories"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Sync Catalogue Variety</span>
          </button>

          <button
            onClick={() => handleOpenAdd()}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-sm transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Design</span>
          </button>
        </div>
      </div>

      {/* View Mode Tabs (Active vs Archived vs Trash) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#4A0612]/10 pb-3">
        <button
          onClick={() => setViewMode("catalog")}
          className={`px-3 py-1.5 rounded-xs text-xs font-sans font-medium transition-colors ${
            viewMode === "catalog"
              ? "bg-[#4A0612] text-[#FCEDEA]"
              : "text-[#1E1A1A]/60 hover:text-[#1E1A1A] hover:bg-[#FBF6EE]"
          }`}
        >
          Active Designs ({products.length})
        </button>
        <button
          onClick={() => {
            setViewMode("archived");
            loadArchived();
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs font-sans font-medium transition-colors ${
            viewMode === "archived"
              ? "bg-amber-800 text-white"
              : "text-amber-800/80 hover:text-amber-900 hover:bg-amber-50"
          }`}
        >
          <Archive className="w-3.5 h-3.5" />
          <span>Archived ({archivedProducts.length})</span>
        </button>
        <button
          onClick={() => {
            setViewMode("trash");
            loadTrash();
          }}
          className={`px-3 py-1.5 rounded-xs text-xs font-sans font-medium transition-colors ${
            viewMode === "trash"
              ? "bg-red-800 text-white"
              : "text-red-700/70 hover:text-red-800 hover:bg-red-50"
          }`}
        >
          Trash ({trashProducts.length})
        </button>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-sm border border-[#4A0612]/10">
        <div className="relative w-full sm:w-72">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, SKU, or subcategory..."
            className="w-full pl-9 pr-3.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
          />
          <Search className="w-4 h-4 text-[#1E1A1A]/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
          <div className="flex items-center gap-1.5 px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm text-xs font-sans text-[#1E1A1A]">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#6B1F2E]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Arrange products by"
              className="bg-transparent text-xs font-sans text-[#1E1A1A] focus:outline-none cursor-pointer"
            >
              <option value="category">Arrange: By Category</option>
              <option value="name">Arrange: Name (A–Z)</option>
              <option value="sku">Arrange: SKU</option>
              <option value="price_asc">Arrange: Price (Low → High)</option>
              <option value="price_desc">Arrange: Price (High → Low)</option>
              <option value="stock_asc">Arrange: Stock (Low → High)</option>
            </select>
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setSelectedSubcategory("all");
            }}
            className="px-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm text-xs font-sans text-[#1E1A1A] focus:outline-none focus:border-[#6B1F2E]"
          >
            <option value="all">All Categories ({products.length})</option>
            {rootCategories.map((c) => {
              const catCount = products.filter(
                (p) => p.categorySlug === c.slug || slugify(p.category || "") === c.slug
              ).length;
              return (
                <option key={c.id} value={c.slug}>
                  {c.name} ({catCount})
                </option>
              );
            })}
          </select>

          {selectedCategory !== "all" && subcategoriesForCategory(selectedCategory).length > 0 && (
            <select
              value={selectedSubcategory}
              onChange={(e) => setSelectedSubcategory(e.target.value)}
              className="px-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans text-[#6B1F2E] font-medium focus:outline-none focus:border-[#6B1F2E] animate-in fade-in duration-150"
            >
              <option value="all">All Subcategories</option>
              {subcategoriesForCategory(selectedCategory).map((s) => {
                const subCount = products.filter(
                  (p) =>
                    (p.categorySlug === selectedCategory ||
                      slugify(p.category || "") === selectedCategory) &&
                    (p.subcategorySlug === s.slug || slugify(p.subcategory || "") === s.slug)
                ).length;
                return (
                  <option key={s.id} value={s.slug}>
                    {s.name} ({subCount} {subCount === 1 ? "variety" : "varieties"})
                  </option>
                );
              })}
            </select>
          )}
        </div>
      </div>

      {/* Active Subcategory Context Banner */}
      {selectedCategory !== "all" && (
        <div className="bg-gradient-to-r from-[#FBF6EE] via-white to-[#FBF6EE] p-3.5 sm:p-4 rounded-sm border border-[#4A0612]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-sans shadow-2xs">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#6B1F2E] shrink-0" />
            <div>
              <span>
                Filtered by:{" "}
                <strong className="text-[#1E1A1A]">
                  {rootCategories.find((c) => c.slug === selectedCategory)?.name || selectedCategory}
                </strong>
                {selectedSubcategory !== "all" && (
                  <>
                    {" "}
                    ›{" "}
                    <span className="text-[#6B1F2E] font-bold">
                      {subcategoriesForCategory(selectedCategory).find(
                        (s) => s.slug === selectedSubcategory
                      )?.name || selectedSubcategory}
                    </span>
                  </>
                )}{" "}
                ({filteredProducts.length} {filteredProducts.length === 1 ? "design" : "designs"})
              </span>
              <span className="block text-[11px] text-[#1E1A1A]/55 mt-0.5">
                Every design here belongs to this subcategory. You can add more varieties or duplicate designs below.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() =>
                handleOpenAdd(
                  selectedCategory,
                  selectedSubcategory !== "all" ? selectedSubcategory : undefined
                )
              }
              className="px-3 py-1.5 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-[11px] font-semibold uppercase tracking-wider rounded-xs flex items-center gap-1 shadow-2xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                Add{" "}
                {selectedSubcategory !== "all"
                  ? `${
                      subcategoriesForCategory(selectedCategory).find(
                        (s) => s.slug === selectedSubcategory
                      )?.name || selectedSubcategory
                    } Variety`
                  : "Design"}
              </span>
            </button>

            <button
              onClick={() => {
                setSelectedCategory("all");
                setSelectedSubcategory("all");
              }}
              className="px-2.5 py-1.5 bg-white hover:bg-[#FBF6EE] text-[#1E1A1A]/70 border border-[#4A0612]/15 rounded-xs text-[11px] font-medium"
            >
              View All
            </button>
          </div>
        </div>
      )}

      {/* Mobile Cards List (sm:hidden) */}
      <div className="block sm:hidden space-y-3">
        {filteredProducts.length > 0 ? (
          filteredProducts.map((p) => (
            <div
              key={p.id}
              className="bg-white p-3.5 rounded-sm border border-[#4A0612]/10 shadow-xs flex flex-col gap-3"
            >
              <div className="flex items-center gap-3">
                <img
                  src={p.primaryImage}
                  alt=""
                  className="w-14 h-14 object-cover rounded-sm border border-[#4A0612]/10 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[#1E1A1A]/50 uppercase tracking-wider font-mono">
                      {p.sku}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        p.stock <= 3
                          ? "bg-red-100 text-red-700"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {p.stock} units
                    </span>
                  </div>
                  <h3 className="font-display text-base text-[#1E1A1A] truncate font-medium mt-0.5">
                    {p.name}
                  </h3>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-xs font-semibold text-[#1E1A1A]">
                      {formatPrice(p.price)}
                    </span>
                    {p.compareAtPrice && (
                      <span className="text-[10px] text-[#1E1A1A]/40 line-through">
                        {formatPrice(p.compareAtPrice)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#4A0612]/5 flex items-center justify-between">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-medium text-[#1E1A1A]/80 font-sans">
                    {p.category}
                  </span>
                  {p.subcategory && (
                    <span className="text-[10px] text-[#6B1F2E] bg-[#4A0612]/5 px-1.5 py-0.5 rounded-xs font-sans font-medium">
                      › {p.subcategory}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenEdit(p)}
                    className="touch-target px-3 py-1.5 bg-[#FBF6EE] hover:bg-[#4A0612]/10 text-xs font-medium rounded-xs flex items-center gap-1 text-[#6B1F2E]"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  {viewMode === "archived" ? (
                    <button
                      onClick={async () => {
                        await unarchiveProduct(p.id);
                        setArchivedProducts((prev) => prev.filter((item) => item.id !== p.id));
                        setToastMsg(`"${p.name}" is now visible on the website.`);
                        setTimeout(() => setToastMsg(""), 3000);
                      }}
                      className="touch-target px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium rounded-xs flex items-center gap-1"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => handleDuplicate(p)}
                        aria-label="Duplicate design"
                        className="touch-target p-2 text-[#1E1A1A]/60 hover:text-[#1E1A1A]"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        onClick={async () => {
                          await archiveProduct(p.id);
                          setArchivedProducts((prev) => [{ ...p, status: "archived" }, ...prev]);
                          setToastMsg(`"${p.name}" archived — hidden from website, data saved.`);
                          setTimeout(() => setToastMsg(""), 3000);
                        }}
                        aria-label="Archive design"
                        title="Archive (hide from website, keep all data)"
                        className="touch-target p-2 text-amber-700 hover:text-amber-900"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => {
                      if (confirm(`Delete ${p.name}?`)) {
                        deleteProduct(p.id);
                        setArchivedProducts((prev) => prev.filter((item) => item.id !== p.id));
                      }
                    }}
                    aria-label="Delete design"
                    className="touch-target p-2 text-red-500 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-10 bg-white rounded-sm border border-[#4A0612]/10 p-4">
            <p className="text-xs text-[#1E1A1A]/60">No designs match your search.</p>
          </div>
        )}
      </div>

      {/* Desktop Products Table (hidden sm:block) */}
      <div className="hidden sm:block bg-white rounded-sm border border-[#4A0612]/10 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-sans">
            <thead>
              <tr className="bg-[#FBF6EE] border-b border-[#4A0612]/10 text-[11px] uppercase tracking-wider text-[#1E1A1A]/60">
                <th className="py-3.5 px-4 font-semibold">Design</th>
                <th className="py-3.5 px-4 font-semibold">SKU</th>
                <th className="py-3.5 px-4 font-semibold">Category</th>
                <th className="py-3.5 px-4 font-semibold">Price</th>
                <th className="py-3.5 px-4 font-semibold">Stock</th>
                <th className="py-3.5 px-4 font-semibold">Badges</th>
                <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4A0612]/5">
              {filteredProducts.map((p, idx) => {
                const prev = idx > 0 ? filteredProducts[idx - 1] : null;
                const showCategoryDivider =
                  sortBy === "category" &&
                  selectedCategory === "all" &&
                  (!prev || prev.category !== p.category);
                const categoryCount = showCategoryDivider
                  ? filteredProducts.filter((item) => item.category === p.category).length
                  : 0;

                return (
                  <Fragment key={p.id}>
                    {showCategoryDivider && (
                      <tr className="bg-[#FBF6EE]/70 border-y border-[#4A0612]/10">
                        <td colSpan={7} className="py-2 px-4 text-[11px] font-sans font-semibold uppercase tracking-wider text-[#4A0612]">
                          {p.category} ({categoryCount})
                        </td>
                      </tr>
                    )}
                    <tr className="hover:bg-[#FBF6EE]/40 transition-colors">
                  {/* Photo & Name */}
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={p.primaryImage}
                        alt=""
                        className="w-10 h-10 object-cover rounded-xs border border-[#4A0612]/10 shrink-0"
                      />
                      <div>
                        <span className="font-medium text-[#1E1A1A] block leading-snug">
                          {p.name}
                        </span>
                        {p.isPlaceholder && (
                          <span className="text-[9px] uppercase tracking-widest font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded-xs">
                            Demo
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* SKU */}
                  <td className="py-3 px-4 font-mono text-[11px] text-[#1E1A1A]/60">
                    {p.sku}
                  </td>

                  {/* Category & Subcategory */}
                  <td className="py-3 px-4">
                    <span className="text-[#1E1A1A]/90 font-medium block">
                      {p.category}
                    </span>
                    {p.subcategory ? (
                      <span className="inline-flex items-center gap-1 text-[10px] text-[#6B1F2E] bg-[#4A0612]/5 px-1.5 py-0.5 rounded-xs mt-0.5 font-sans font-medium">
                        <span>›</span>
                        <span>{p.subcategory}</span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#1E1A1A]/40 font-sans">General</span>
                    )}
                  </td>

                  {/* Price */}
                  <td className="py-3 px-4">
                    <span className="font-medium text-[#1E1A1A]">
                      {formatPrice(isSaleActive(p.sale) && p.sale ? p.sale.salePricePaise : p.price)}
                    </span>
                    {isSaleActive(p.sale) && p.sale ? (
                      <>
                        <span className="text-[10px] text-[#1E1A1A]/40 line-through block">
                          {formatPrice(p.price)}
                        </span>
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 bg-amber-100 text-amber-900 text-[9px] font-semibold uppercase rounded-xs">
                          {p.sale.label || "Sale"} till {p.sale.endDate}
                        </span>
                      </>
                    ) : (
                      <>
                        {p.compareAtPrice && (
                          <span className="text-[10px] text-[#1E1A1A]/40 line-through block">
                            {formatPrice(p.compareAtPrice)}
                          </span>
                        )}
                        {p.sale?.enabled && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 bg-[#FBF6EE] text-[#6B1F2E] border border-[#4A0612]/15 text-[9px] font-medium rounded-xs">
                            Scheduled: {p.sale.startDate} → {p.sale.endDate}
                          </span>
                        )}
                      </>
                    )}
                  </td>

                  {/* Stock (- / + and direct typing) */}
                  <td className="py-3 px-4">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() => {
                          const next = Math.max(0, p.stock - 1);
                          updateProduct(p.id, { stock: next });
                          fetch("/api/finance/inventory", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "adjust",
                              product_id: p.id,
                              change: -1,
                              reason: "correction",
                              note: "Quick -1 in Products table",
                            }),
                          }).catch(() => {});
                        }}
                        aria-label={`Decrease stock for ${p.name}`}
                        className="w-6 h-6 border border-[#4A0612]/20 rounded-xs text-xs hover:bg-[#FBF6EE] disabled:opacity-40"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={0}
                        key={`${p.id}-stk-${p.stock}`}
                        defaultValue={p.stock}
                        onBlur={(e) => {
                          const next = Math.max(0, Math.round(Number(e.target.value)));
                          const diff = next - p.stock;
                          if (!Number.isNaN(next) && diff !== 0) {
                            updateProduct(p.id, { stock: next });
                            fetch("/api/finance/inventory", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "adjust",
                                product_id: p.id,
                                change: diff,
                                reason: "correction",
                                note: "Direct edit in Products table",
                              }),
                            }).catch(() => {});
                          }
                        }}
                        className={`w-12 text-center py-0.5 border rounded-xs text-[11px] font-mono font-semibold ${
                          p.stock <= 0
                            ? "border-red-300 bg-red-50 text-red-700"
                            : p.stock <= (p.lowStockThreshold ?? 3)
                            ? "border-amber-300 bg-amber-50 text-amber-800"
                            : "border-[#4A0612]/20 bg-white text-emerald-800"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = p.stock + 1;
                          updateProduct(p.id, { stock: next });
                          fetch("/api/finance/inventory", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "adjust",
                              product_id: p.id,
                              change: 1,
                              reason: "restock",
                              note: "Quick +1 in Products table",
                            }),
                          }).catch(() => {});
                        }}
                        aria-label={`Increase stock for ${p.name}`}
                        className="w-6 h-6 border border-[#4A0612]/20 rounded-xs text-xs hover:bg-[#FBF6EE]"
                      >
                        +
                      </button>
                    </div>
                  </td>

                  {/* Badges */}
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1">
                      {p.badges.map((b) => (
                        <span
                          key={b}
                          className="px-1.5 py-0.5 bg-[#4A0612]/5 text-[#6B1F2E] text-[9px] font-medium rounded-xs uppercase tracking-wider"
                        >
                          {b.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        onClick={() => handleOpenEdit(p)}
                        aria-label="Edit design"
                        className="p-1.5 text-[#1E1A1A]/60 hover:text-[#6B1F2E] hover:bg-[#FBF6EE] rounded-sm transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {viewMode === "archived" ? (
                        <button
                          onClick={async () => {
                            await unarchiveProduct(p.id);
                            setArchivedProducts((prev) => prev.filter((item) => item.id !== p.id));
                            setToastMsg(`"${p.name}" restored to website.`);
                            setTimeout(() => setToastMsg(""), 3000);
                          }}
                          title="Restore to website"
                          className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xs text-[11px] font-medium transition-colors"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => handleDuplicate(p)}
                            aria-label="Duplicate design"
                            title="Duplicate"
                            className="p-1.5 text-[#1E1A1A]/60 hover:text-[#1E1A1A] hover:bg-[#FBF6EE] rounded-sm transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              await archiveProduct(p.id);
                              setArchivedProducts((prev) => [{ ...p, status: "archived" }, ...prev]);
                              setToastMsg(`"${p.name}" archived — hidden from website, data saved.`);
                              setTimeout(() => setToastMsg(""), 3000);
                            }}
                            aria-label="Archive design"
                            title="Archive (hide from website, keep all data)"
                            className="p-1.5 text-amber-700 hover:text-amber-900 hover:bg-amber-50 rounded-sm transition-colors"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => {
                          if (confirm(`Delete ${p.name}?`)) {
                            deleteProduct(p.id);
                            setArchivedProducts((prev) => prev.filter((item) => item.id !== p.id));
                          }
                        }}
                        aria-label="Delete design"
                        title="Delete"
                        className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-sm transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal Drawer */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative w-full max-w-2xl bg-white rounded-sm shadow-2xl p-5 sm:p-8 max-h-[90vh] overflow-y-auto z-10 border border-[#4A0612]/10">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#4A0612]/10 mb-4">
              <div>
                <h2 className="font-display text-2xl text-[#1E1A1A]">
                  {editingProduct ? "Edit Jewellery Design" : "Add New Design"}
                </h2>
                <p className="text-[11px] font-sans text-[#1E1A1A]/60">
                  Step {formStep} of 3 • {formStep === 1 ? "Photos & Angles" : formStep === 2 ? "Name, Category & Pricing" : "Stock, Care & Publishing"}
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="touch-target p-1 text-[#1E1A1A]/60 hover:text-[#1E1A1A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Progress Indicators */}
            <div className="grid grid-cols-3 gap-2 mb-6">
              <button
                type="button"
                onClick={() => setFormStep(1)}
                className={`py-2 text-[10px] sm:text-xs uppercase font-sans font-semibold rounded-xs border transition-colors ${
                  formStep === 1
                    ? "bg-[#4A0612] text-[#FCEDEA] border-[#4A0612]"
                    : "bg-[#FBF6EE] text-[#1E1A1A]/70 border-[#4A0612]/15"
                }`}
              >
                1. Photos
              </button>
              <button
                type="button"
                onClick={() => setFormStep(2)}
                className={`py-2 text-[10px] sm:text-xs uppercase font-sans font-semibold rounded-xs border transition-colors ${
                  formStep === 2
                    ? "bg-[#4A0612] text-[#FCEDEA] border-[#4A0612]"
                    : "bg-[#FBF6EE] text-[#1E1A1A]/70 border-[#4A0612]/15"
                }`}
              >
                2. Essentials & Price
              </button>
              <button
                type="button"
                onClick={() => setFormStep(3)}
                className={`py-2 text-[10px] sm:text-xs uppercase font-sans font-semibold rounded-xs border transition-colors ${
                  formStep === 3
                    ? "bg-[#4A0612] text-[#FCEDEA] border-[#4A0612]"
                    : "bg-[#FBF6EE] text-[#1E1A1A]/70 border-[#4A0612]/15"
                }`}
              >
                3. Stock & Details
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* STEP 1: Photos */}
              {formStep === 1 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <ImageUploader
                    label="Product photos (1st is Main Cover, 2nd is Hover)"
                    multiple
                    value={formData.images}
                    onChange={(next) => {
                      const arr = Array.isArray(next) ? next : next ? [next] : [];
                      setFormData((prev) => ({
                        ...prev,
                        images: arr,
                        primaryImage: arr[0] || "",
                        secondaryImage: arr[1] || arr[0] || "",
                      }));
                      setPreviewImageIdx((idx) => (idx >= arr.length ? 0 : idx));
                    }}
                    alt={formData.primaryAlt}
                    onAltChange={(primaryAlt) => setFormData((prev) => ({ ...prev, primaryAlt }))}
                    required
                  />

                  {/* Live Website Product Page Preview */}
                  {formData.images.length > 0 && (
                    <div className="rounded-sm border border-[#4A0612]/15 bg-[#FBF6EE] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-[#6B1F2E]">
                          Website Preview (when clicked)
                        </span>
                        <span className="text-[10px] font-sans text-[#1E1A1A]/55">
                          Click thumbnails to preview sequence ({formData.images.length} {formData.images.length === 1 ? "photo" : "photos"})
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-white p-3 rounded-sm border border-[#4A0612]/10">
                        {/* Gallery preview (left) */}
                        <div className="sm:col-span-7 flex flex-col-reverse sm:flex-row gap-2">
                          {formData.images.length > 1 && (
                            <div className="flex sm:flex-col gap-1.5 overflow-x-auto sm:overflow-y-auto sm:max-h-56 shrink-0">
                              {formData.images.map((img, i) => {
                                const safeIdx = previewImageIdx < formData.images.length ? previewImageIdx : 0;
                                return (
                                  <button
                                    key={`${img}-preview-${i}`}
                                    type="button"
                                    onClick={() => setPreviewImageIdx(i)}
                                    className={`relative w-11 h-11 rounded-xs overflow-hidden border shrink-0 transition-all ${
                                      safeIdx === i
                                        ? "border-[#4A0612] ring-1 ring-[#4A0612]"
                                        : "border-[#4A0612]/15 opacity-70 hover:opacity-100"
                                    }`}
                                  >
                                    <img src={img} alt="" className="w-full h-full object-cover" />
                                    {i === 0 && (
                                      <span className="absolute bottom-0 inset-x-0 bg-[#4A0612]/85 text-white text-[8px] text-center leading-tight py-0.5">
                                        Cover
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="relative flex-1 aspect-[4/5] sm:aspect-square rounded-xs overflow-hidden bg-[#FBF6EE] border border-[#4A0612]/10">
                            <img
                              src={formData.images[previewImageIdx < formData.images.length ? previewImageIdx : 0]}
                              alt={formData.primaryAlt || formData.name || "Product preview"}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute left-2 top-2 rounded-full bg-[#4A0612]/85 px-2 py-0.5 text-[9px] font-sans text-white">
                              {(previewImageIdx < formData.images.length ? previewImageIdx : 0) === 0
                                ? "Main Cover"
                                : `Photo #${(previewImageIdx < formData.images.length ? previewImageIdx : 0) + 1}`}
                            </span>
                          </div>
                        </div>

                        {/* Product info preview (right) */}
                        <div className="sm:col-span-5 flex flex-col justify-between space-y-2 py-1">
                          <div className="space-y-1">
                            <span className="text-[9px] font-sans uppercase tracking-wider text-[#6B1F2E]">
                              {formData.category}{formData.subcategory ? ` / ${formData.subcategory}` : ""}
                            </span>
                            <h4 className="font-display text-lg text-[#1E1A1A] leading-snug">
                              {formData.name || "New Jewellery Design"}
                            </h4>
                            <div className="flex items-baseline gap-2">
                              <span className="font-sans text-sm font-semibold text-[#4A0612]">
                                {formatPrice(Math.round(Number(formData.price || 0) * 100))}
                              </span>
                              {Number(formData.compareAtPrice) > Number(formData.price) && (
                                <span className="font-sans text-[11px] line-through text-[#1E1A1A]/40">
                                  {formatPrice(Math.round(Number(formData.compareAtPrice) * 100))}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] font-sans text-[#1E1A1A]/60 line-clamp-3">
                              {formData.description || "Handcrafted in Delhi with traditional artisan detailing."}
                            </p>
                          </div>

                          <div className="pt-2 border-t border-[#4A0612]/10 space-y-1.5">
                            <div className="text-center py-1.5 bg-[#4A0612] text-[#FCEDEA] text-[10px] font-sans font-semibold uppercase tracking-wider rounded-xs">
                              Order via Instagram / WhatsApp
                            </div>
                            <p className="text-[9px] font-sans text-[#1E1A1A]/50 text-center">
                              Shop grid shows Cover (#1) and swaps to #2 on hover.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Product Video Reel URL */}
                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans flex items-center justify-between">
                      <span>Product Video Reel URL (Optional)</span>
                      <span className="text-[10px] text-[#6B1F2E] font-mono">MP4 Video Link</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. https://.../jewellery-reel.mp4"
                      value={formData.videoUrl || ""}
                      onChange={(e) => setFormData({ ...formData, videoUrl: e.target.value })}
                      className="w-full px-3.5 py-3 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                    />
                    <span className="text-[10px] text-[#1E1A1A]/50 mt-1 block font-sans">
                      Add a 360° reel or artisan video to showcase the piece in motion on the product page.
                    </span>

                    {formData.videoUrl && (
                      <div className="mt-2 aspect-[16/9] max-h-48 rounded-xs overflow-hidden border border-[#4A0612]/15 bg-black flex items-center justify-center">
                        <video src={formData.videoUrl} controls className="w-full h-full object-contain" />
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-[#4A0612]/10 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="px-4 py-3 border border-[#4A0612]/20 text-xs font-sans font-medium rounded-sm text-[#1E1A1A]"
                    >
                      Cancel
                    </button>
                    <div className="flex items-center gap-2">
                      {editingProduct && (
                        <button
                          type="submit"
                          className="px-5 py-3 bg-[#6B1F2E] hover:bg-[#4A0612] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-sm shadow-xs transition-colors"
                        >
                          Save Changes
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setFormStep(2)}
                        className="px-6 py-3 bg-[#4A0612] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-sm shadow-xs"
                      >
                        Continue to Details →
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Name, Category & Price */}
              {formStep === 2 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                        Design Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="e.g. Mayura Peacock Chandbali"
                        className="w-full px-3.5 py-3 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                        SKU Code *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.sku}
                        onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                        className="w-full px-3.5 py-3 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                        Category *
                      </label>
                      <select
                        value={formData.category}
                        onChange={(e) => {
                          const newCat = e.target.value;
                          const subs = subcategoriesForCategory(newCat);
                          setFormData({
                            ...formData,
                            category: newCat,
                            categorySlug: slugify(newCat),
                            subcategory: subs[0]?.name || "",
                            subcategorySlug: subs[0]?.slug || "",
                          });
                        }}
                        className="w-full px-3.5 py-3 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      >
                        {rootCategories.map((c) => (
                          <option key={c.id} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans flex items-center justify-between">
                        <span>Subcategory</span>
                        <span className="text-[10px] text-[#6B1F2E] font-medium">e.g. Chandbalis, Jhumkas</span>
                      </label>
                      <select
                        value={formData.subcategory}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            subcategory: e.target.value,
                            subcategorySlug: slugify(e.target.value),
                          })
                        }
                        className="w-full px-3.5 py-3 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      >
                        <option value="">None / General</option>
                        {subcategoriesForCategory(formData.category).map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                        Price (₹ INR) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        value={formData.price}
                        onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                        className="w-full px-3.5 py-3 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                        Compare-at MRP (₹ INR Strikethrough)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={formData.compareAtPrice}
                        onChange={(e) => setFormData({ ...formData, compareAtPrice: Number(e.target.value) })}
                        className="w-full px-3.5 py-3 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      />
                    </div>
                  </div>

                  {/* ── Sale / Discount Schedule ── */}
                  <div className={`p-4 rounded-sm border space-y-3 transition-colors ${formData.saleEnabled ? "bg-amber-50/50 border-amber-300" : "bg-[#FBF6EE]/30 border-[#4A0612]/10"}`}>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[#1E1A1A] font-sans flex items-center gap-2">
                        <span>🏷️ Schedule a Sale</span>
                        {formData.saleEnabled && (
                          <span className="text-[10px] font-medium text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded-xs">
                            ENABLED
                          </span>
                        )}
                      </label>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, saleEnabled: !formData.saleEnabled })}
                        aria-label="Toggle scheduled sale"
                        className={`relative w-10 h-5 rounded-full transition-colors ${formData.saleEnabled ? "bg-[#B8923A]" : "bg-[#1E1A1A]/20"}`}
                      >
                        <span className={`absolute top-0.5 left-0 w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${formData.saleEnabled ? "translate-x-5" : "translate-x-0.5"}`} />
                      </button>
                    </div>

                    {formData.saleEnabled && (
                      <div className="space-y-3 animate-in fade-in duration-200">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#1E1A1A] mb-1 font-sans">
                              Sale Price (₹ INR) *
                            </label>
                            <input
                              type="number"
                              min="1"
                              required={formData.saleEnabled}
                              value={formData.salePrice || ""}
                              onChange={(e) => setFormData({ ...formData, salePrice: Number(e.target.value) })}
                              placeholder="e.g. 999"
                              className="w-full px-3 py-2.5 bg-white border border-amber-300 rounded-sm text-xs font-sans focus:outline-none focus:border-[#B8923A]"
                            />
                            {formData.salePrice > 0 && Number(formData.price) > 0 && (
                              <span className="text-[10px] text-emerald-700 font-sans mt-0.5 block">
                                {Math.round(((Number(formData.price) - formData.salePrice) / Number(formData.price)) * 100)}% off regular price (₹{Number(formData.price).toLocaleString("en-IN")})
                              </span>
                            )}
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#1E1A1A] mb-1 font-sans">
                              Sale Banner Label (Optional)
                            </label>
                            <input
                              type="text"
                              value={formData.saleLabel}
                              onChange={(e) => setFormData({ ...formData, saleLabel: e.target.value })}
                              placeholder="e.g. Diwali Sale, Festive Offer"
                              className="w-full px-3 py-2.5 bg-white border border-amber-300 rounded-sm text-xs font-sans focus:outline-none focus:border-[#B8923A]"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#1E1A1A] mb-1 font-sans">
                              Sale Starts (IST) *
                            </label>
                            <input
                              type="date"
                              required={formData.saleEnabled}
                              value={formData.saleStartDate}
                              onChange={(e) => setFormData({ ...formData, saleStartDate: e.target.value })}
                              className="w-full px-3 py-2.5 bg-white border border-amber-300 rounded-sm text-xs font-sans focus:outline-none focus:border-[#B8923A]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#1E1A1A] mb-1 font-sans">
                              Sale Ends (IST) *
                            </label>
                            <input
                              type="date"
                              required={formData.saleEnabled}
                              min={formData.saleStartDate || undefined}
                              value={formData.saleEndDate}
                              onChange={(e) => setFormData({ ...formData, saleEndDate: e.target.value })}
                              className="w-full px-3 py-2.5 bg-white border border-amber-300 rounded-sm text-xs font-sans focus:outline-none focus:border-[#B8923A]"
                            />
                          </div>
                        </div>
                        <p className="text-[10px] text-[#1E1A1A]/60 font-sans">
                          Automatically activates on the start date and reverts to regular price after the end date. Cart &amp; Finance automatically use this sale price during the active window.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                        Cost Price (₹ INR)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={formData.costPrice}
                        onChange={(e) => setFormData({ ...formData, costPrice: Number(e.target.value) })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                        Packaging Cost (₹ INR)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={formData.packagingCost}
                        onChange={(e) => setFormData({ ...formData, packagingCost: Number(e.target.value) })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                        Low-Stock Alert At
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={formData.lowStockThreshold}
                        onChange={(e) => setFormData({ ...formData, lowStockThreshold: Number(e.target.value) })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#4A0612]/10 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setFormStep(1)}
                      className="px-4 py-3 border border-[#4A0612]/20 text-xs font-sans font-medium rounded-sm text-[#1E1A1A]"
                    >
                      ← Back to Photos
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormStep(3)}
                      className="px-6 py-3 bg-[#4A0612] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-sm shadow-xs"
                    >
                      Continue to Details →
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: Stock, Details & Publish */}
              {formStep === 3 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div>
                    <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                      Available Stock (Units)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formData.stock}
                      onChange={(e) => setFormData({ ...formData, stock: Number(e.target.value) })}
                      className="w-full px-3.5 py-3 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                      Description & Craft Details
                    </label>
                    <textarea
                      rows={3}
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E1A1A] mb-1 font-sans">
                      Materials & Care Guide
                    </label>
                    <input
                      type="text"
                      value={formData.materialsCare}
                      onChange={(e) => setFormData({ ...formData, materialsCare: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                    />
                  </div>

                  {/* Product Badges */}
                  <div className="p-3.5 bg-[#FBF6EE]/50 border border-[#4A0612]/15 rounded-sm space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-[#1E1A1A] font-sans">
                        Product Badges
                      </label>
                      <span className="text-[10px] text-[#1E1A1A]/50 font-sans">
                        Shown on product card &amp; detail page
                      </span>
                    </div>

                    {/* Quick Presets */}
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { key: "new_arrival", label: "New Arrival" },
                        { key: "best_seller", label: "Best Seller" },
                        { key: "sale", label: "Sale" },
                      ].map((preset) => {
                        const active = formData.badges.includes(preset.key);
                        return (
                          <button
                            key={preset.key}
                            type="button"
                            onClick={() => toggleBadge(preset.key)}
                            className={`px-2.5 py-1 text-[11px] font-sans font-medium rounded-xs border transition-colors ${
                              active
                                ? "bg-[#4A0612] text-[#FCEDEA] border-[#4A0612]"
                                : "bg-white text-[#1E1A1A]/70 border-[#4A0612]/20 hover:border-[#4A0612]/50"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom Badge Input */}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customBadgeInput}
                        onChange={(e) => setCustomBadgeInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomBadge();
                          }
                        }}
                        placeholder="Add custom badge (e.g. Limited Edition, Bridal Pick)…"
                        className="flex-1 px-3 py-1.5 bg-white border border-[#4A0612]/20 rounded-xs text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomBadge}
                        className="px-3 py-1.5 bg-[#6B1F2E] hover:bg-[#4A0612] text-[#FCEDEA] text-xs font-sans font-medium rounded-xs transition-colors"
                      >
                        + Add
                      </button>
                    </div>

                    {/* Active Badges List */}
                    {formData.badges.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {formData.badges.map((b) => (
                          <span
                            key={b}
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#4A0612]/10 text-[#4A0612] text-[10px] font-sans font-semibold uppercase tracking-wider rounded-xs"
                          >
                            <span>{b.replace(/_/g, " ")}</span>
                            <button
                              type="button"
                              onClick={() => toggleBadge(b)}
                              className="hover:text-red-700 font-bold leading-none"
                              title="Remove badge"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] text-[#1E1A1A]/50 font-sans">
                        No badges selected.
                      </p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-[#4A0612]/10 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setFormStep(2)}
                      className="px-4 py-3 border border-[#4A0612]/20 text-xs font-sans font-medium rounded-sm text-[#1E1A1A]"
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-3 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-sm transition-colors shadow-sm"
                    >
                      {editingProduct ? "Publish Changes" : "Publish Design ✨"}
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center font-sans text-xs text-[#1E1A1A]/60">
          Loading designs catalogue...
        </div>
      }
    >
      <AdminProductsContent />
    </Suspense>
  );
}
