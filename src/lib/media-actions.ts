import { cookies } from "next/headers";
import { createHash, randomUUID } from "crypto";
import { lookup } from "dns/promises";
import net from "net";
import path from "path";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/db";
import { verifyAdminSessionToken, ADMIN_COOKIE_NAME, DEV_COOKIE_NAME, getCurrentUser, isAdmin } from "@/lib/auth";
import {
  assertImageSize,
  detectImageType,
  MAX_IMAGE_BYTES,
  sanitizeSvg,
} from "@/lib/image-validation";
import { MEDIA_ALLOWED_WIDTHS, MEDIA_BUCKET, type MediaAssetRecord } from "@/lib/media-registry";

// ─── Helpers ────────────────────────────────────────

export function mediaIsConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export async function requireMediaAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const devCookie = cookieStore.get(DEV_COOKIE_NAME)?.value;
  if (verifyAdminSessionToken(token) || devCookie === "true") {
    return;
  }

  const user = await getCurrentUser();
  if (user && isAdmin(user)) {
    return;
  }

  throw new Error("Admin authentication is required.");
}

function extensionForName(name: string) {
  const ext = path.extname(name).toLowerCase().replace(".", "");
  return ["jpg", "jpeg", "png", "webp", "avif", "gif", "heic", "heif", "svg"].includes(ext) ? ext : "bin";
}

export function makeStoragePath(name: string) {
  return `media/${randomUUID()}/source.${extensionForName(name)}`;
}

function publicUrl(bucket: string, storagePath: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return `${base}/storage/v1/object/public/${bucket}/${storagePath}`;
}

async function deleteStoragePaths(paths: string[]) {
  if (!mediaIsConfigured() || paths.length === 0) return;
  await supabaseAdmin.storage.from(MEDIA_BUCKET).remove(paths);
}

// ─── Check if media_assets table exists ─────────────

async function mediaTableExists(): Promise<boolean> {
  try {
    const { error } = await supabaseAdmin.from("media_assets").select("id").limit(0);
    return !error;
  } catch {
    return false;
  }
}

// ─── Server-side image normalization ────────────────

async function normalizeBuffer(buffer: Buffer, allowSvg: boolean) {
  let detected = detectImageType(buffer, allowSvg);
  if (detected.mime === "image/heic" || detected.mime === "image/heif") {
    const converter = (await import("heic-convert")) as unknown as {
      default?: (options: { buffer: Buffer; format: "JPEG"; quality: number }) => Promise<Buffer>;
    };
    const convert = converter.default;
    if (!convert) throw new Error("HEIC conversion is unavailable on the server. Please upload a JPG or WebP.");
    buffer = await convert({ buffer, format: "JPEG", quality: 0.9 });
    detected = { mime: "image/jpeg", extension: "jpg", isSvg: false };
  }
  if (detected.isSvg) {
    buffer = Buffer.from(sanitizeSvg(buffer.toString("utf8")));
  }
  return { buffer, detected };
}

// ─── Finalize stored image ──────────────────────────

export async function finalizeStoredImage(options: {
  storagePath: string;
  originalName: string;
  alt?: string;
  allowSvg?: boolean;
  sourceBuffer?: Buffer;
}) {
  if (!mediaIsConfigured()) throw new Error("Supabase Storage is not configured. Add the Supabase environment variables first.");
  const { storagePath, originalName, alt = "", allowSvg = false } = options;
  if (!storagePath.startsWith("media/")) throw new Error("Invalid media path.");

  // 1. Get the file buffer
  let buffer = options.sourceBuffer;
  if (!buffer) {
    const downloaded = await supabaseAdmin.storage.from(MEDIA_BUCKET).download(storagePath);
    if (downloaded.error || !downloaded.data) throw new Error(downloaded.error?.message || "Uploaded image could not be read.");
    buffer = Buffer.from(await downloaded.data.arrayBuffer());
  }
  assertImageSize(buffer.length);

  // 2. Hash for dedup
  const hash = createHash("sha256").update(buffer).digest("hex");

  // 3. Check for duplicate in DB (if table exists)
  const hasTable = await mediaTableExists();
  if (hasTable) {
    const { data: dupData } = await supabaseAdmin
      .from("media_assets")
      .select("*")
      .eq("sha256", hash)
      .maybeSingle();
    if (dupData) {
      await deleteStoragePaths([storagePath]);
      return { asset: dupData as unknown as MediaAssetRecord, duplicate: true };
    }
  }

  // 4. Normalize (HEIC convert, SVG sanitize, etc.)
  const normalized = await normalizeBuffer(buffer, allowSvg);
  const metadata = await sharp(normalized.buffer).rotate().metadata().catch(() => ({ width: undefined, height: undefined }));
  if (!normalized.detected.isSvg && (!metadata.width || !metadata.height)) {
    throw new Error("The uploaded image has no readable dimensions.");
  }

  // 5. Auto-rotate and prepare source
  const rotated = normalized.detected.isSvg
    ? normalized.buffer
    : await sharp(normalized.buffer).rotate().toBuffer();

  const variantUrls: Record<string, string> = {};
  const generatedPaths: string[] = [storagePath];

  // 6. Upload normalized source (upsert to replace the raw upload)
  const sourceUpload = await supabaseAdmin.storage.from(MEDIA_BUCKET).upload(storagePath, rotated, {
    contentType: normalized.detected.mime,
    upsert: true,
  });
  if (sourceUpload.error) throw new Error(sourceUpload.error.message);

  // 7. Generate responsive variants
  if (!normalized.detected.isSvg) {
    for (const width of MEDIA_ALLOWED_WIDTHS) {
      if (width > (metadata.width || 0)) continue; // skip if original is smaller
      const variantPath = `${storagePath.replace(/\/source\.[^.]+$/, "")}/${width}.webp`;
      const variant = await sharp(rotated)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      const upload = await supabaseAdmin.storage.from(MEDIA_BUCKET).upload(variantPath, variant, {
        contentType: "image/webp",
        upsert: true,
      });
      if (upload.error) {
        await deleteStoragePaths(generatedPaths);
        throw new Error(upload.error.message);
      }
      generatedPaths.push(variantPath);
      variantUrls[String(width)] = publicUrl(MEDIA_BUCKET, variantPath);
    }
  }

  // 8. Generate blur placeholder
  let blurDataUrl: string | null = null;
  if (!normalized.detected.isSvg) {
    try {
      const blur = await sharp(rotated)
        .resize(16, 16, { fit: "inside" })
        .webp({ quality: 35 })
        .toBuffer();
      blurDataUrl = `data:image/webp;base64,${blur.toString("base64")}`;
    } catch {
      blurDataUrl = null;
    }
  }

  // 9. Build the asset record
  const assetUrl = publicUrl(MEDIA_BUCKET, storagePath);
  const row = {
    url: assetUrl,
    filename: originalName.slice(0, 240),
    alt: alt.trim() || null,
    tags: [] as string[],
    size_bytes: rotated.length,
    mime_type: normalized.detected.mime,
    focal_x: null as number | null,
    focal_y: null as number | null,
    usage_count: 0,
    storage_path: storagePath,
    sha256: hash,
    width: metadata.width ?? null,
    height: metadata.height ?? null,
    blur_data_url: blurDataUrl,
    variants: variantUrls,
  };

  // 10. Try to insert into DB; if table doesn't exist, return asset without DB row
  if (!hasTable) {
    console.warn("[media] media_assets table does not exist. Returning asset without DB record. Run supabase/media-setup.sql to enable the media library.");
    return {
      asset: { id: randomUUID(), ...row, created_at: new Date().toISOString() } as unknown as MediaAssetRecord,
      duplicate: false,
    };
  }

  const { data: inserted, error: insertErr } = await supabaseAdmin
    .from("media_assets")
    .insert(row)
    .select("*")
    .single();

  if (insertErr || !inserted) {
    await deleteStoragePaths(generatedPaths);
    throw new Error(insertErr?.message || "The media record could not be saved.");
  }

  return { asset: inserted as unknown as MediaAssetRecord, duplicate: false };
}

// ─── SSRF protection ────────────────────────────────

function isPrivateIp(address: string) {
  if (net.isIPv4(address)) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  const normalized = address.toLowerCase();
  return (
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80:") ||
    normalized === "::"
  );
}

async function assertSafeExternalUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Please paste a valid http(s) image URL.");
  }
  if (!(["http:", "https:"].includes(url.protocol))) throw new Error("Only http(s) image URLs are allowed.");
  if (url.username || url.password) throw new Error("Image URLs with embedded credentials are not allowed.");
  const addresses = await lookup(url.hostname, { all: true });
  if (addresses.some(({ address }) => isPrivateIp(address))) {
    throw new Error("That image URL points to a private or local network and was blocked.");
  }
  return url;
}

// ─── Fetch external image ───────────────────────────

export async function fetchExternalImage(inputUrl: string) {
  let current = await assertSafeExternalUrl(inputUrl);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: "image/*" },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error("The image URL redirected without a destination.");
      current = await assertSafeExternalUrl(new URL(location, current).toString());
      continue;
    }
    if (!response.ok) throw new Error(`The image URL returned HTTP ${response.status}.`);
    const contentType = (response.headers.get("content-type") || "").split(";")[0].toLowerCase();
    if (!contentType.startsWith("image/")) throw new Error("That URL does not return an image.");
    const length = Number(response.headers.get("content-length") || 0);
    if (length > MAX_IMAGE_BYTES) throw new Error("The remote image is larger than the 10 MB limit.");
    if (!response.body) throw new Error("The remote image had no body.");
    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new Error("The remote image is larger than the 10 MB limit.");
      }
      chunks.push(Buffer.from(next.value));
    }
    return { buffer: Buffer.concat(chunks), name: path.basename(current.pathname) || "remote-image" };
  }
  throw new Error("Too many redirects while fetching the image.");
}
