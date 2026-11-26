"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  MessageCircle,
  Copy,
  Check,
  Heart,
  ArrowRight,
  Sparkles,
  Tag,
  ShieldCheck,
} from "lucide-react";
import { InstagramIcon } from "@/components/ui/icons";
import { useCartStore } from "@/lib/store/cartStore";
import { useSavedDesignsStore } from "@/lib/store/savedDesigns";
import { useAdminStore } from "@/lib/store/adminStore";
import { formatPrice, siteConfig } from "@/lib/utils";
import { useHydrated } from "@/lib/useHydrated";

export default function CartPage() {
  const mounted = useHydrated();
  const { items, updateQuantity, removeItem, clearCart, addItem, syncWithCatalogue } =
    useCartStore();
  const { savedIds, toggleSave } = useSavedDesignsStore();
  const { products, settings, addEnquiry } = useAdminStore();

  const [customerName, setCustomerName] = useState("");
  const [customerCity, setCustomerCity] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  useEffect(() => {
    if (mounted && products.length > 0) {
      syncWithCatalogue(products);
    }
  }, [mounted, products, syncWithCatalogue]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3500);
  };

  const cartItems = useMemo(() => (mounted ? items : []), [mounted, items]);

  const summary = useMemo(() => {
    let mrpTotal = 0;
    let sellingTotal = 0;
    let totalUnits = 0;

    for (const item of cartItems) {
      const unitMrp =
        item.compareAtPrice && item.compareAtPrice > item.price
          ? item.compareAtPrice
          : item.price;
      mrpTotal += unitMrp * item.quantity;
      sellingTotal += item.price * item.quantity;
      totalUnits += item.quantity;
    }

    const productDiscount = Math.max(0, mrpTotal - sellingTotal);
    const finalTotal = sellingTotal;

    return {
      mrpTotal,
      sellingTotal,
      productDiscount,
      finalTotal,
      totalUnits,
    };
  }, [cartItems]);

  const savedSuggestions = useMemo(() => {
    if (!mounted) return [];
    const inCartIds = new Set(cartItems.map((i) => i.productId));
    return products.filter(
      (p) =>
        savedIds.includes(p.id) &&
        !inCartIds.has(p.id) &&
        (p.status === "published" || !p.status) &&
        p.stock > 0
    );
  }, [mounted, products, savedIds, cartItems]);

  const whatsappNumber = (settings?.whatsappNumber || siteConfig.whatsappNumber).replace(
    /[^0-9]/g,
    ""
  );
  const instagramHandle = settings?.instagramHandle || siteConfig.instagramHandle;

  const buildOrderMessage = () => {
    const lines: string[] = [
      "Namaste Albeli! ✨ I would like to order these designs from my Shopping Cart:",
      "",
    ];

    cartItems.forEach((item, idx) => {
      const lineTotal = formatPrice(item.price * item.quantity);
      const unitMrp =
        item.compareAtPrice && item.compareAtPrice > item.price
          ? ` (MRP ${formatPrice(item.compareAtPrice)})`
          : "";
      lines.push(
        `${idx + 1}. *${item.name}* (${item.sku})\n   Qty: ${item.quantity} × ${formatPrice(item.price)}${unitMrp} = ${lineTotal}`
      );
    });

    lines.push("");
    lines.push(`Total Items: ${summary.totalUnits}`);
    if (summary.productDiscount > 0) {
      lines.push(`MRP Total: ${formatPrice(summary.mrpTotal)}`);
      lines.push(`Discount Applied: -${formatPrice(summary.productDiscount)}`);
    }
    lines.push(`*Final Total: ${formatPrice(summary.finalTotal)}*`);

    if (customerName.trim() || customerCity.trim() || customerNote.trim()) {
      lines.push("");
      if (customerName.trim()) lines.push(`Name: ${customerName.trim()}`);
      if (customerCity.trim()) lines.push(`City / Pincode: ${customerCity.trim()}`);
      if (customerNote.trim()) lines.push(`Note: ${customerNote.trim()}`);
    }

    lines.push("");
    lines.push("Please confirm availability and share delivery details!");
    return lines.join("\n");
  };

  const logCartEnquiry = (channel: "whatsapp" | "instagram") => {
    if (cartItems.length === 0) return;
    const summaryLabel =
      cartItems.length === 1
        ? cartItems[0].name
        : `${cartItems[0].name} + ${cartItems.length - 1} more (${formatPrice(summary.finalTotal)})`;
    try {
      addEnquiry({
        productName: summaryLabel,
        channel,
        status: "new",
        timestamp: new Date().toISOString(),
        customerName: customerName.trim() || undefined,
      });
    } catch {
      // non-fatal
    }
  };

  const handleShareWhatsApp = () => {
    if (cartItems.length === 0) return;
    const msg = encodeURIComponent(buildOrderMessage());
    logCartEnquiry("whatsapp");
    window.open(`https://wa.me/${whatsappNumber}?text=${msg}`, "_blank", "noopener,noreferrer");
  };

  const handleShareInstagram = async () => {
    if (cartItems.length === 0) return;
    const text = buildOrderMessage();
    try {
      if (navigator?.clipboard) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // ignore clipboard errors
    }
    logCartEnquiry("instagram");
    showToast("Cart summary copied! Paste it in your Instagram DM.");
    window.open(`https://ig.me/m/${instagramHandle}`, "_blank", "noopener,noreferrer");
  };

  const handleCopySummary = async () => {
    if (cartItems.length === 0) return;
    try {
      await navigator.clipboard.writeText(buildOrderMessage());
      setCopiedSummary(true);
      showToast("Order summary copied to clipboard");
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      showToast("Could not copy automatically.");
    }
  };

  const handleMoveToSaved = (productId: string) => {
    if (!savedIds.includes(productId)) {
      toggleSave(productId);
    }
    removeItem(productId);
    showToast("Moved to Saved Designs");
  };

  return (
    <div className="min-h-screen bg-[#FBF6EE] pb-24">
      {toastMsg && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 bg-[#4A0612] text-[#FCEDEA] px-4 py-2.5 rounded-sm shadow-xl flex items-center gap-2 text-xs font-sans animate-in slide-in-from-top duration-200">
          <Check className="w-4 h-4 text-[#25D366] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="border-b border-[#4A0612]/10 bg-white/60 py-10 sm:py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] uppercase tracking-[0.2em] text-[#6B1F2E] font-sans font-semibold flex items-center gap-1.5 mb-2">
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Your Jewellery Bag</span>
              </span>
              <h1 className="font-display text-3xl sm:text-5xl text-[#1E1A1A] font-normal tracking-tight">
                Shopping Cart
              </h1>
              <p className="font-sans text-xs sm:text-sm text-[#1E1A1A]/60 mt-1.5">
                Review your selected pieces, discounts, and final price — then share your bag directly with Albeli on WhatsApp or Instagram.
              </p>
            </div>
            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="self-start sm:self-auto text-xs font-sans text-[#1E1A1A]/50 hover:text-red-700 underline underline-offset-4 transition-colors"
              >
                Clear Cart
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        {!mounted ? (
          <div className="py-20 text-center text-xs font-sans text-[#1E1A1A]/50">
            Loading your cart…
          </div>
        ) : cartItems.length === 0 ? (
          <div className="bg-white border border-[#4A0612]/10 rounded-sm p-10 sm:p-16 text-center max-w-2xl mx-auto shadow-xs">
            <div className="w-16 h-16 rounded-full bg-[#FBF6EE] border border-[#4A0612]/10 flex items-center justify-center mx-auto mb-5">
              <ShoppingBag className="w-7 h-7 text-[#6B1F2E]/70" />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl text-[#1E1A1A] mb-2">
              Your Shopping Cart is Empty
            </h2>
            <p className="font-sans text-xs sm:text-sm text-[#1E1A1A]/60 max-w-md mx-auto mb-7">
              Explore our handcrafted Delhi collections and add your favourite pieces here to review your final total and share with Albeli.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-xs font-sans font-semibold uppercase tracking-wider rounded-sm transition-colors"
              >
                <span>Explore Jewellery</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/saved"
                className="inline-flex items-center gap-2 px-6 py-3 bg-white border border-[#4A0612]/20 hover:bg-[#FBF6EE] text-[#1E1A1A] text-xs font-sans font-medium uppercase tracking-wider rounded-sm transition-colors"
              >
                <Heart className="w-3.5 h-3.5 text-[#6B1F2E]" />
                <span>View Saved Designs ({savedIds.length})</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Cart Items List */}
            <div className="lg:col-span-7 space-y-4">
              {cartItems.map((item) => {
                const hasDiscount =
                  Boolean(item.compareAtPrice) &&
                  (item.compareAtPrice || 0) > item.price;
                const discountPct = hasDiscount
                  ? Math.round(
                      (((item.compareAtPrice || 0) - item.price) /
                        (item.compareAtPrice || 1)) *
                        100
                    )
                  : 0;
                const lineTotal = item.price * item.quantity;
                const lineSaved = hasDiscount
                  ? ((item.compareAtPrice || 0) - item.price) * item.quantity
                  : 0;

                return (
                  <div
                    key={item.productId}
                    className="bg-white border border-[#4A0612]/10 rounded-sm p-3.5 sm:p-5 flex gap-3.5 sm:gap-5 shadow-2xs"
                  >
                    <Link
                      href={`/product/${item.slug}`}
                      className="w-24 h-28 sm:w-28 sm:h-32 shrink-0 bg-[#FBF6EE] rounded-xs overflow-hidden border border-[#4A0612]/10"
                    >
                      <img
                        src={item.primaryImage}
                        alt={item.name}
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                      />
                    </Link>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-sans uppercase tracking-widest text-[#6B1F2E] block">
                              {item.category} • {item.sku}
                            </span>
                            <Link
                              href={`/product/${item.slug}`}
                              className="font-display text-base sm:text-lg text-[#1E1A1A] hover:text-[#6B1F2E] transition-colors line-clamp-2 leading-snug"
                            >
                              {item.name}
                            </Link>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(item.productId)}
                            aria-label={`Remove ${item.name}`}
                            className="p-1.5 text-[#1E1A1A]/40 hover:text-red-700 transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Unit Price & Discount */}
                        <div className="flex flex-wrap items-baseline gap-2 mt-1.5 font-sans">
                          <span className="text-sm font-semibold text-[#1E1A1A]">
                            {formatPrice(item.price)}
                          </span>
                          {hasDiscount && (
                            <>
                              <span className="text-xs text-[#1E1A1A]/40 line-through">
                                {formatPrice(item.compareAtPrice!)}
                              </span>
                              <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-xs">
                                {discountPct}% OFF
                              </span>
                            </>
                          )}
                          {item.saleLabel && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#1E1A1A] bg-[#B8923A]/25 border border-[#B8923A]/40 px-1.5 py-0.5 rounded-xs">
                              {item.saleLabel}
                            </span>
                          )}
                        </div>

                        {item.stock > 0 && item.stock <= 4 && (
                          <p className="text-[11px] font-sans text-[#6B1F2E] mt-1">
                            Only {item.stock} left in stock
                          </p>
                        )}
                        {item.stock <= 0 && (
                          <p className="text-[11px] font-sans text-red-700 font-medium mt-1">
                            Currently sold out — please remove or move to Saved
                          </p>
                        )}
                      </div>

                      {/* Bottom Row: Quantity Stepper + Line Total */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-3 border-t border-[#4A0612]/5">
                        <div className="flex items-center gap-3">
                          <div className="inline-flex items-center border border-[#4A0612]/20 rounded-xs bg-[#FBF6EE]/50">
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(item.productId, item.quantity - 1)
                              }
                              aria-label="Decrease quantity"
                              className="w-8 h-8 flex items-center justify-center text-[#1E1A1A]/70 hover:text-[#4A0612] hover:bg-white transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-sans font-semibold text-[#1E1A1A]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(item.productId, item.quantity + 1)
                              }
                              disabled={item.stock > 0 && item.quantity >= item.stock}
                              aria-label="Increase quantity"
                              className="w-8 h-8 flex items-center justify-center text-[#1E1A1A]/70 hover:text-[#4A0612] hover:bg-white transition-colors disabled:opacity-30"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleMoveToSaved(item.productId)}
                            className="text-[11px] font-sans text-[#6B1F2E] hover:underline flex items-center gap-1"
                          >
                            <Heart className="w-3 h-3" />
                            <span className="hidden sm:inline">Save for later</span>
                          </button>
                        </div>

                        <div className="text-right font-sans">
                          <span className="text-sm font-semibold text-[#4A0612] block">
                            {formatPrice(lineTotal)}
                          </span>
                          {lineSaved > 0 && (
                            <span className="text-[10px] text-emerald-700 block">
                              You save {formatPrice(lineSaved)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Order Summary & Share Panel (No Online Payment) */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
              <div className="bg-white border border-[#4A0612]/15 rounded-sm p-5 sm:p-6 shadow-xs space-y-5">
                <div className="pb-3 border-b border-[#4A0612]/10 flex items-center justify-between">
                  <h2 className="font-display text-2xl text-[#1E1A1A]">
                    Price Summary
                  </h2>
                  <span className="text-xs font-sans text-[#1E1A1A]/60">
                    {summary.totalUnits} {summary.totalUnits === 1 ? "piece" : "pieces"}
                  </span>
                </div>

                {/* Breakdown */}
                <div className="space-y-2.5 text-xs sm:text-sm font-sans">
                  <div className="flex items-center justify-between text-[#1E1A1A]/75">
                    <span>Total MRP</span>
                    <span>{formatPrice(summary.mrpTotal)}</span>
                  </div>

                  {summary.productDiscount > 0 && (
                    <div className="flex items-center justify-between text-emerald-800">
                      <span className="flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5" />
                        <span>Applied Discounts</span>
                      </span>
                      <span className="font-medium">
                        − {formatPrice(summary.productDiscount)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[#1E1A1A]/75">
                    <span>Shipping</span>
                    <span className="text-xs text-[#6B1F2E] font-medium">
                      Confirmed on WhatsApp / DM
                    </span>
                  </div>

                  <div className="pt-3 mt-2 border-t border-[#4A0612]/15 flex items-baseline justify-between">
                    <span className="font-display text-lg text-[#1E1A1A]">
                      Final Price
                    </span>
                    <span className="font-sans text-xl font-bold text-[#4A0612]">
                      {formatPrice(summary.finalTotal)}
                    </span>
                  </div>

                  {summary.productDiscount > 0 && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xs text-emerald-900 text-xs flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>
                        You are saving{" "}
                        <strong>{formatPrice(summary.productDiscount)}</strong> on
                        this bag!
                      </span>
                    </div>
                  )}
                </div>

                {/* Optional Customer Note for Sharing */}
                <div className="pt-3 border-t border-[#4A0612]/10 space-y-2.5">
                  <span className="text-[11px] font-sans uppercase tracking-wider text-[#1E1A1A]/60 font-semibold block">
                    Optional Delivery / Gift Details
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your name"
                      className="px-3 py-2 bg-[#FBF6EE]/50 border border-[#4A0612]/15 rounded-xs text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                    />
                    <input
                      type="text"
                      value={customerCity}
                      onChange={(e) => setCustomerCity(e.target.value)}
                      placeholder="City / Pincode"
                      className="px-3 py-2 bg-[#FBF6EE]/50 border border-[#4A0612]/15 rounded-xs text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                    />
                  </div>
                  <input
                    type="text"
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="Gift wrap or custom sizing note (optional)…"
                    className="w-full px-3 py-2 bg-[#FBF6EE]/50 border border-[#4A0612]/15 rounded-xs text-xs font-sans focus:outline-none focus:border-[#6B1F2E]"
                  />
                </div>

                {/* Share Actions (No payment gateway) */}
                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleShareWhatsApp}
                    className="w-full py-3.5 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-xs font-sans font-semibold uppercase tracking-[0.16em] rounded-sm transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 text-[#25D366]" />
                    <span>Share Final Cart on WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareInstagram}
                    className="w-full py-3 bg-[#1E1A1A] hover:bg-[#4A0612] text-[#FCEDEA] text-xs font-sans font-semibold uppercase tracking-[0.16em] rounded-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <InstagramIcon className="w-4 h-4 text-[#FCEDEA]" />
                    <span>Share Final Cart on Instagram</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="w-full py-2.5 bg-white hover:bg-[#FBF6EE] border border-[#4A0612]/20 text-[#1E1A1A] text-xs font-sans font-medium rounded-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedSummary ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Summary Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#6B1F2E]" />
                        <span>Copy Order Summary</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-start gap-2 pt-2 text-[11px] font-sans text-[#1E1A1A]/55">
                  <ShieldCheck className="w-4 h-4 text-[#6B1F2E] shrink-0 mt-0.5" />
                  <span>
                    No online payment is taken here. Share your cart to confirm stock, courier charges, and UPI/COD/bank transfer directly with Albeli.
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Saved Designs Quick-Add Strip */}
        {savedSuggestions.length > 0 && (
          <div className="mt-14 pt-8 border-t border-[#4A0612]/10">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-2xl text-[#1E1A1A]">
                From Your Saved Designs
              </h3>
              <Link
                href="/saved"
                className="text-xs font-sans text-[#6B1F2E] hover:underline"
              >
                View all saved →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {savedSuggestions.slice(0, 4).map((p) => (
                <div
                  key={p.id}
                  className="bg-white border border-[#4A0612]/10 rounded-sm overflow-hidden flex flex-col justify-between"
                >
                  <Link href={`/product/${p.slug}`} className="aspect-[4/5] bg-[#FBF6EE] block overflow-hidden">
                    <img
                      src={p.primaryImage}
                      alt={p.name}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </Link>
                  <div className="p-3 space-y-2">
                    <p className="font-display text-sm text-[#1E1A1A] line-clamp-1">
                      {p.name}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-sans text-xs font-semibold text-[#4A0612]">
                        {formatPrice(p.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const res = addItem(p, 1);
                          showToast(res.added ? `Added "${p.name}" to cart` : res.reason || "Could not add");
                        }}
                        className="px-2.5 py-1 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-[10px] font-sans font-semibold uppercase tracking-wider rounded-xs"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

