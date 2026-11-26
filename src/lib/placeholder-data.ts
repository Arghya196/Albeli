// ═══════════════════════════════════════════════
// ALBELI — Tasteful Starter Catalogue & Sections
// ═══════════════════════════════════════════════
// Used for local static development and database fallback.

export interface ProductSale {
  enabled: boolean;
  salePricePaise: number;       // the sale price in paise
  startDate: string;            // ISO date string (e.g. "2026-12-01")
  endDate: string;              // ISO date string (e.g. "2026-12-31")
  label?: string;               // optional custom label e.g. "Diwali Sale", defaults to "SALE"
}

export interface PlaceholderProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number; // in paise (e.g. 249900 = ₹2,499)
  compareAtPrice?: number | null;
  costPrice?: number;
  packagingCost?: number;
  lowStockThreshold?: number;
  stock: number;
  sku: string;
  category: string;
  categorySlug: string;
  subcategory?: string;
  subcategorySlug?: string;
  badges: string[];
  outfitPairings: string[];
  materialsCare: string;
  shippingInfo: string;
  primaryImage: string;
  secondaryImage: string;
  images?: string[];
  videoUrl?: string;
  status?: "published" | "archived" | "draft" | "scheduled";
  sale?: ProductSale;           // optional time-bound sale
  isPlaceholder: boolean;
}

export interface ProductVideoReel {
  id: string;
  title: string;
  hindiTitle: string;
  productName: string;
  productPrice: number;
  productSlug: string;
  posterImage: string;
  videoUrl?: string;
  duration: string;
  views: string;
}

export const PRODUCT_REELS: ProductVideoReel[] = [
  {
    id: "reel-1",
    title: "Mayura Chandbali in Natural Light",
    hindiTitle: "मयूर झुमका • धूप में चमक",
    productName: "Mayura Peacock Chandbali",
    productPrice: 249900,
    productSlug: "mayura-peacock-chandbali-earrings",
    posterImage: "/images/product-1-a.jpg",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-gold-earrings-with-gems-close-up-42416-large.mp4",
    duration: "0:14",
    views: "18.4K",
  },
  {
    id: "reel-2",
    title: "Hand-engraving the Hansak Hasli",
    hindiTitle: "हंसक हसली • कारीगरी की झलक",
    productName: "Hansak Peacock Hasli Collar",
    productPrice: 449900,
    productSlug: "hansak-peacock-hasli-collar",
    posterImage: "/images/product-5-a.jpg",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-hands-of-a-jeweler-holding-a-gold-ring-42417-large.mp4",
    duration: "0:21",
    views: "34.2K",
  },
  {
    id: "reel-3",
    title: "Noorani Polki Emerald Shimmer",
    hindiTitle: "नूरानी चोकर • महफ़िल का नूर",
    productName: "Noorani Polki Emerald Choker",
    productPrice: 389900,
    productSlug: "noorani-polki-emerald-choker",
    posterImage: "/images/product-2-a.jpg",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-woman-wearing-a-gold-necklace-close-up-42418-large.mp4",
    duration: "0:18",
    views: "22.9K",
  },
  {
    id: "reel-4",
    title: "Lotus Meenakari Cocktail Ring",
    hindiTitle: "गुलाबी मीनाकारी अंगूठी",
    productName: "Gulabi Meenakari Cocktail Ring",
    productPrice: 169900,
    productSlug: "gulabi-meenakari-lotus-cocktail-ring",
    posterImage: "/images/product-3-a.jpg",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-hands-of-a-woman-trying-on-a-gold-ring-42419-large.mp4",
    duration: "0:12",
    views: "15.1K",
  },
];

export const PLACEHOLDER_PRODUCTS: PlaceholderProduct[] = [
  {
    id: "prod-001",
    name: "Mayura Peacock Chandbali Earrings",
    slug: "mayura-peacock-chandbali-earrings",
    description:
      "Handcrafted with intricate royal peacock motifs, vivid meenakari enamel work, and cascading freshwater pearls. Cast in brass and triple-dipped in 22k antique gold finish.",
    price: 249900,
    compareAtPrice: 329900,
    stock: 7,
    sku: "ALB-ER-001",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Chandbalis",
    subcategorySlug: "chandbalis",
    badges: ["best_seller"],
    outfitPairings: ["Chanderi Saree", "Banarasi Anarkali", "Festive Kurta"],
    materialsCare:
      "Brass base with 22k antique gold plating, meenakari enamel, glass polki, and faux pearls. Keep away from perfumes, moisture, and alcohol sprays. Store in the provided airtight Albeli pouch.",
    shippingInfo:
      "Dispatches within 24-48 hours from Delhi. Delivery across India in 3-5 business days. Express worldwide shipping available.",
    primaryImage: "/images/product-1-a.jpg",
    secondaryImage: "/images/product-1-b.jpg",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-gold-earrings-with-gems-close-up-42416-large.mp4",
    isPlaceholder: true,
  },
  {
    id: "prod-002",
    name: "Noorani Polki Emerald Choker",
    slug: "noorani-polki-emerald-choker",
    description:
      "A heritage choker featuring bezel-set uncut glass polki stones, deep emerald green hydro-beads, and seed pearl clusters. Includes an adjustable zari dori for a customized neckline fit.",
    price: 389900,
    compareAtPrice: 499900,
    stock: 4,
    sku: "ALB-NK-002",
    category: "Necklaces",
    categorySlug: "necklaces",
    subcategory: "Chokers",
    subcategorySlug: "chokers",
    badges: ["best_seller", "new_arrival"],
    outfitPairings: ["Raw Silk Saree", "Bridal Velvet Blouse", "Ivory Lehenga"],
    materialsCare:
      "Gold-plated alloy with uncut glass polki and emerald green crystal drops. Adjustable gold thread cord. Wipe gently with a dry microfiber cloth after each wear.",
    shippingInfo:
      "Dispatches within 24-48 hours. Gift box packaging included with every choker.",
    primaryImage: "/images/product-2-a.jpg",
    secondaryImage: "/images/product-2-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-003",
    name: "Aftab Royal Kundan Cocktail Ring",
    slug: "aftab-royal-kundan-cocktail-ring",
    description:
      "An oversized solar statement ring inspired by Mughal court jewellery. Features a faceted ruby doublet centre framed by concentric rings of polki stones and granulations. Adjustable band fits all finger sizes comfortably.",
    price: 149900,
    compareAtPrice: 189900,
    stock: 12,
    sku: "ALB-RG-003",
    category: "Rings",
    categorySlug: "rings",
    subcategory: "Cocktail Rings",
    subcategorySlug: "cocktail-rings",
    badges: ["new_arrival"],
    outfitPairings: ["Cocktail Saree", "Western Fusion Blazer", "Mehendi Suit"],
    materialsCare:
      "High grade copper-brass alloy with matte antique gold plating. Adjustable open band. Nickel and lead free.",
    shippingInfo: "Ships worldwide. Free standard shipping across India on all prepaid orders.",
    primaryImage: "/images/product-3-a.jpg",
    secondaryImage: "/images/product-3-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-004",
    name: "Gulabi Lotus Meenakari Jhumkas",
    slug: "gulabi-lotus-meenakari-jhumkas",
    description:
      "Delicate hand-painted lotus meenakari in powdery Delhi rose and sage green. Bell-shaped jhumkas adorned with micro pearl fringe that sway gracefully with every movement.",
    price: 189900,
    compareAtPrice: 240000,
    stock: 9,
    sku: "ALB-ER-004",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Jhumkas",
    subcategorySlug: "jhumkas",
    badges: ["best_seller"],
    outfitPairings: ["Cotton Mulmul Kurta", "Pastel Sharara", "Bandhani Saree"],
    materialsCare:
      "Artisan hand-enameled brass. Lightweight and hypoallergenic. Clean with a soft dry brush.",
    shippingInfo: "Dispatches within 24 hours. Includes replacement back-stoppers.",
    primaryImage: "/images/product-4-a.jpg",
    secondaryImage: "/images/product-4-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-009",
    name: "Kashmiri Polki Pearl Tassel Jhumkas",
    slug: "kashmiri-polki-pearl-tassel-jhumkas",
    description:
      "Handcrafted Kashmiri-inspired dome jhumkas featuring tiered freshwater pearl tassels, uncut glass polki floral crowns, and 22k matte gold plating.",
    price: 229900,
    compareAtPrice: 289900,
    stock: 8,
    sku: "ALB-ER-009",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Jhumkas",
    subcategorySlug: "jhumkas",
    badges: ["best_seller", "new_arrival"],
    outfitPairings: ["Chanderi Saree", "Silk Anarkali", "Pastel Sharara"],
    materialsCare:
      "Brass base with 22k antique gold plating and real freshwater cultured pearls. Store in airtight pouch.",
    shippingInfo: "Dispatches within 24-48 hours from Delhi.",
    primaryImage: "/images/jhumka-pearl-tassel.jpg",
    secondaryImage: "/images/product-1-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-010",
    name: "Mughal Shahi Double-Bell Jhumkas",
    slug: "mughal-shahi-double-bell-jhumkas",
    description:
      "An architectural two-tier jhumka with antique Mughal jaali filigree, ruby doublet cabochons, and micro-pearl seed clusters that sway with every step.",
    price: 279900,
    compareAtPrice: 349900,
    stock: 5,
    sku: "ALB-ER-010",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Jhumkas",
    subcategorySlug: "jhumkas",
    badges: ["new_arrival"],
    outfitPairings: ["Banarasi Silk Saree", "Bridal Velvet Lehenga", "Royal Kurta Set"],
    materialsCare:
      "High grade copper-brass alloy with 22k antique gold finish and bezel-set doublet ruby stones.",
    shippingInfo: "Complimentary Albeli luxury gift packaging included.",
    primaryImage: "/images/jhumka-mughal-bell.jpg",
    secondaryImage: "/images/product-4-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-011",
    name: "Mayur Pankhi Turquoise Meenakari Jhumkas",
    slug: "mayur-pankhi-turquoise-meenakari-jhumkas",
    description:
      "Vibrant royal peacock tops hand-enameled in turquoise blue and emerald green meenakari, suspending ornate bell domes with cultured faux pearls.",
    price: 199900,
    compareAtPrice: 249900,
    stock: 10,
    sku: "ALB-ER-011",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Jhumkas",
    subcategorySlug: "jhumkas",
    badges: ["best_seller"],
    outfitPairings: ["Turquoise Kurti", "Ivory Silk Saree", "Festive Bandhani"],
    materialsCare:
      "Artisan hand-enameled brass with micro-pearl drops. Wipe with a dry microfiber cloth.",
    shippingInfo: "Ships within 24 hours.",
    primaryImage: "/images/jhumka-turquoise-meena.jpg",
    secondaryImage: "/images/product-1-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-012",
    name: "Rani Baag Temple Ghungroo Jhumkas",
    slug: "rani-baag-temple-ghungroo-jhumkas",
    description:
      "Traditional temple-motif antique gold jhumkas engraved with floral deities and ringed with delicate acoustic ghungroos that produce a gentle chime.",
    price: 169900,
    compareAtPrice: 219900,
    stock: 12,
    sku: "ALB-ER-012",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Jhumkas",
    subcategorySlug: "jhumkas",
    badges: ["sale"],
    outfitPairings: ["Kanjeevaram Saree", "Kasavu Handloom", "Chikankari Kurta"],
    materialsCare: "Antique matte finish brass. Keep dry and avoid water contact.",
    shippingInfo: "Dispatches within 24 hours from Delhi.",
    primaryImage: "/images/jhumka-temple-ghungroo.jpg",
    secondaryImage: "/images/product-5-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-013",
    name: "Chand-Jhumka Jadau Fusion Drops",
    slug: "chand-jhumka-jadau-fusion-drops",
    description:
      "The best of both worlds: a crescent moon chandbali floral top descending into a flared bell jhumka drop adorned with polki stones and seed pearls.",
    price: 259900,
    compareAtPrice: 329900,
    stock: 7,
    sku: "ALB-ER-013",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Jhumkas",
    subcategorySlug: "jhumkas",
    badges: ["new_arrival"],
    outfitPairings: ["Cocktail Saree", "Mehendi Sharara", "Contemporary Fusion Anarkali"],
    materialsCare: "Cast in brass and triple-dipped in 22k antique gold finish.",
    shippingInfo: "Ships worldwide. Express shipping available.",
    primaryImage: "/images/jhumka-chand-fusion.jpg",
    secondaryImage: "/images/product-1-a.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-005",
    name: "Hansak Peacock Carved Hasli Collar",
    slug: "hansak-peacock-carved-hasli-collar",
    description:
      "The quintessential Albeli signature piece. A rigid sculpted hasli collar engraved with twin dancing peacocks and blooming floral jaali. Finished with subtle ruby and emerald stone accents.",
    price: 299900,
    compareAtPrice: 380000,
    stock: 3,
    sku: "ALB-NK-005",
    category: "Necklaces",
    categorySlug: "necklaces",
    subcategory: "Haslis & Collars",
    subcategorySlug: "haslis-collars",
    badges: ["new_arrival"],
    outfitPairings: ["Deep V-neck Kurta", "Minimal Linen Shirt", "Solid Black Tussar Saree"],
    materialsCare:
      "Engraved brass collar with high-micron antique matte gold plating. Spring-hinged opening for effortless wear. Wipe with dry cotton cloth.",
    shippingInfo: "Complimentary luxury Albeli presentation box with silk pouch included.",
    primaryImage: "/images/product-5-a.jpg",
    secondaryImage: "/images/product-5-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-006",
    name: "Chandrika Minimalist Polki Studs",
    slug: "chandrika-minimalist-polki-studs",
    description:
      "Clean, modern everyday studs featuring bezel-set polki crystals surrounded by delicate gold beadwork. Sits flat on the ear lobe for day-to-night comfort.",
    price: 89900,
    compareAtPrice: 119900,
    stock: 15,
    sku: "ALB-ER-006",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Studs & Tops",
    subcategorySlug: "studs-tops",
    badges: ["sale"],
    outfitPairings: ["Daily Office Wear", "White Linen Shirt", "Casual Denim & Kurti"],
    materialsCare: "Surgical steel posts with gold-plated brass setting. Water-resistant and tarnish-resistant.",
    shippingInfo: "Ships within 24 hours. Free shipping over ₹999.",
    primaryImage: "/images/product-1-a.jpg",
    secondaryImage: "/images/product-1-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-007",
    name: "Noor Cascading Emerald Dangler Earrings",
    slug: "noor-cascading-emerald-dangler-earrings",
    description:
      "Dramatic shoulder-grazing danglers showcasing faceted emerald hydro-beads framed by vintage polki floral crowns. Unbelievably lightweight with sterling silver ear posts.",
    price: 219900,
    compareAtPrice: 289900,
    stock: 6,
    sku: "ALB-ER-007",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Danglers & Drops",
    subcategorySlug: "danglers-drops",
    badges: ["new_arrival"],
    outfitPairings: ["Cocktail Gown", "Raw Silk Kurta", "Organza Saree"],
    materialsCare: "Brass with 22k antique gold plating and hydro beads. Avoid alcohol sprays.",
    shippingInfo: "Dispatches within 24 hours from Delhi.",
    primaryImage: "/images/product-4-a.jpg",
    secondaryImage: "/images/product-4-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-008",
    name: "Sitara Filigree Polki Bali Hoops",
    slug: "sitara-filigree-polki-bali-hoops",
    description:
      "Classic Indian balis re-imagined with delicate wire filigree, uncut glass polki bezels, and dangling pearl drops. Effortless latch closure for secure all-day wear.",
    price: 139900,
    compareAtPrice: 179900,
    stock: 11,
    sku: "ALB-ER-008",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Hoops & Balis",
    subcategorySlug: "hoops-balis",
    badges: ["best_seller"],
    outfitPairings: ["Linen Saree", "Boho Kurti", "Everyday Chikankari"],
    materialsCare: "Hypoallergenic brass with micro-gold polish.",
    shippingInfo: "Ships within 24 hours.",
    primaryImage: "/images/product-1-a.jpg",
    secondaryImage: "/images/product-1-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-014",
    name: "Begum Filigree Pearl Chandbalis",
    slug: "begum-filigree-pearl-chandbalis",
    description:
      "Regal circular openwork chandbalis adorned with fine filigree jali, uncut glass kundan, and a cascading fringe of natural seed pearls.",
    price: 219900,
    compareAtPrice: 279900,
    stock: 8,
    sku: "ALB-ER-014",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Chandbalis",
    subcategorySlug: "chandbalis",
    badges: ["new_arrival"],
    outfitPairings: ["Anarkali Suit", "Silk Saree", "Chanderi Dupatta"],
    materialsCare: "Brass base with 22k gold micron plating. Keep in airtight box.",
    shippingInfo: "Dispatches within 24-48 hours.",
    primaryImage: "/images/product-1-a.jpg",
    secondaryImage: "/images/product-1-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-015",
    name: "Surya Kundan Floral Solitaire Studs",
    slug: "surya-kundan-floral-solitaire-studs",
    description:
      "Lustrous floral tops featuring a prominent faceted glass polki center framed by petal prongs. Ideal for everyday elegance and subtle royal charm.",
    price: 99900,
    compareAtPrice: 129900,
    stock: 14,
    sku: "ALB-ER-015",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Studs & Tops",
    subcategorySlug: "studs-tops",
    badges: ["best_seller"],
    outfitPairings: ["Office Formals", "White Kurti", "Casual Linen"],
    materialsCare: "Hypoallergenic copper brass with antique matte gold plating.",
    shippingInfo: "Ships within 24 hours.",
    primaryImage: "/images/product-3-a.jpg",
    secondaryImage: "/images/product-3-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-016",
    name: "Zariyah Ruby Teardrop Danglers",
    slug: "zariyah-ruby-teardrop-danglers",
    description:
      "Artisan-cut ruby doublet teardrops suspended from intricate polki florets. Moves fluidly with high brilliance under evening lights.",
    price: 189900,
    compareAtPrice: 239900,
    stock: 6,
    sku: "ALB-ER-016",
    category: "Earrings",
    categorySlug: "earrings",
    subcategory: "Danglers & Drops",
    subcategorySlug: "danglers-drops",
    badges: ["new_arrival"],
    outfitPairings: ["Evening Gown", "Raw Silk Saree", "Cocktail Lehenga"],
    materialsCare: "Brass with doublet stones and 22k gold polish.",
    shippingInfo: "Ships in Albeli presentation box.",
    primaryImage: "/images/product-4-a.jpg",
    secondaryImage: "/images/product-4-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-017",
    name: "Padmavati Multi-Strand Pearl Choker",
    slug: "padmavati-multi-strand-pearl-choker",
    description:
      "Five luscious layers of small seed pearls gathered into an ornate gold kundan medallion clasp. Sits comfortably high on the collarbone.",
    price: 349900,
    compareAtPrice: 420000,
    stock: 4,
    sku: "ALB-NK-017",
    category: "Necklaces",
    categorySlug: "necklaces",
    subcategory: "Chokers",
    subcategorySlug: "chokers",
    badges: ["best_seller"],
    outfitPairings: ["Bridal Lehenga", "Banarasi Saree", "Velvet Blouse"],
    materialsCare: "Cultured faux rice pearls and kundan polki medallion.",
    shippingInfo: "Dispatches within 24-48 hours.",
    primaryImage: "/images/product-2-a.jpg",
    secondaryImage: "/images/product-2-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-018",
    name: "Mughal Jaali Floral Torc Collar",
    slug: "mughal-jaali-floral-torc-collar",
    description:
      "Hand-chased torc neck collar inspired by royal Delhi architecture. Features a hidden spring latch and floral trellis engraving.",
    price: 329900,
    compareAtPrice: 399900,
    stock: 3,
    sku: "ALB-NK-018",
    category: "Necklaces",
    categorySlug: "necklaces",
    subcategory: "Haslis & Collars",
    subcategorySlug: "haslis-collars",
    badges: ["new_arrival"],
    outfitPairings: ["Solid Black Kurta", "Linen Shirt", "Silk Dupatta"],
    materialsCare: "High gauge brass with antique gold finish.",
    shippingInfo: "Complimentary Albeli luxury gift box included.",
    primaryImage: "/images/product-5-a.jpg",
    secondaryImage: "/images/product-5-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-019",
    name: "Pankhuri Meenakari Lotus Ring",
    slug: "pankhuri-meenakari-lotus-ring",
    description:
      "A three-dimensional blooming lotus cocktail ring hand-painted in shades of Delhi Gulabi pink. Adjustable shank fits any finger size comfortably.",
    price: 129900,
    compareAtPrice: 169900,
    stock: 10,
    sku: "ALB-RG-019",
    category: "Rings",
    categorySlug: "rings",
    subcategory: "Cocktail Rings",
    subcategorySlug: "cocktail-rings",
    badges: ["sale"],
    outfitPairings: ["Chiffon Saree", "Pastel Suit", "Casual Chic"],
    materialsCare: "Adjustable copper alloy with meenakari enamel.",
    shippingInfo: "Ships within 24 hours.",
    primaryImage: "/images/product-3-a.jpg",
    secondaryImage: "/images/product-3-b.jpg",
    isPlaceholder: true,
  },
  {
    id: "prod-020",
    name: "Mayur Royal Openable Kada Bangle",
    slug: "mayur-royal-openable-kada-bangle",
    description:
      "Heirloom heavy openable cuff with twin sculpted peacock terminals, ruby crystal eyes, and fine repoussé body engraving.",
    price: 279900,
    compareAtPrice: 349900,
    stock: 5,
    sku: "ALB-BG-020",
    category: "Bangles & Bracelets",
    categorySlug: "bangles-bracelets",
    subcategory: "Kadas & Cuffs",
    subcategorySlug: "kadas",
    badges: ["new_arrival"],
    outfitPairings: ["Silk Saree", "Brocade Kurta", "Occasion Wear"],
    materialsCare: "Cast in heavy brass with screw-pin closure.",
    shippingInfo: "Dispatches within 24-48 hours.",
    primaryImage: "/images/product-5-a.jpg",
    secondaryImage: "/images/product-5-b.jpg",
    isPlaceholder: true,
  },
];

export const THEME_COLLECTIONS = [
  {
    id: "festive-edit",
    title: "Festive Edit",
    hindiTitle: "त्योहार स्पेशल",
    tagline: "Regal chokers and statement chandbalis for weddings and celebrations.",
    image: "/images/product-2-a.jpg",
    link: "/shop?collection=festive-edit",
    itemCount: "4 Designs",
  },
  {
    id: "everyday-minimal",
    title: "Everyday Minimal",
    hindiTitle: "रोज़मर्रा",
    tagline: "Featherlight polki studs and delicate rings that pair with white shirts and kurtas alike.",
    image: "/images/product-3-a.jpg",
    link: "/shop?collection=everyday-minimal",
    itemCount: "3 Designs",
  },
  {
    id: "statement-jewels",
    title: "Statement Jewels",
    hindiTitle: "थोड़ा हटके",
    tagline: "Architectural haslis and Mughal-inspired cocktail rings that start conversations.",
    image: "/images/product-5-a.jpg",
    link: "/shop?collection=statement-jewels",
    itemCount: "3 Designs",
  },
  {
    id: "gifting-under-1999",
    title: "Gift Guide",
    hindiTitle: "उपहार",
    tagline: "Thoughtfully boxed jewellery curations under ₹1,999 with handwritten notes.",
    image: "/images/product-4-a.jpg",
    link: "/shop?collection=gifting",
    itemCount: "Under ₹1,999",
  },
];

export const REVIEWS = [
  {
    id: "rev-1",
    customerName: "Ananya Sharma",
    location: "South Delhi",
    rating: 5,
    comment:
      "The Mayura Chandbalis are even more gorgeous in person than on Instagram! The meenakari detailing is so neat and they aren't heavy at all. Wore them for my cousin's sangeet and received non-stop compliments.",
    productName: "Mayura Peacock Chandbali",
    verified: true,
  },
  {
    id: "rev-2",
    customerName: "Rhea Sen",
    location: "London, UK",
    rating: 5,
    comment:
      "Ordered the Hansak hasli collar from the UK via WhatsApp. Arrived in 6 days in a beautiful maroon box! Incredible quality, feels like an heirloom antique piece.",
    productName: "Hansak Peacock Hasli Collar",
    verified: true,
  },
  {
    id: "rev-3",
    customerName: "Meher Gill",
    location: "Chandigarh",
    rating: 5,
    comment:
      "The ordering experience on WhatsApp was so seamless and polite. The finish of the Noorani choker looks like real jadau polki without the five-figure price tag. Will definitely order again!",
    productName: "Noorani Polki Choker",
    verified: true,
  },
];
