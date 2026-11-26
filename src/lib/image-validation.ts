export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_FILES = 20;

export const RASTER_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/heic",
  "image/heif",
] as const;

export const ALLOWED_IMAGE_LABEL = "JPG, PNG, WebP, AVIF, GIF, HEIC/HEIF";

export type DetectedImage = {
  mime: string;
  extension: string;
  isSvg: boolean;
};

function ascii(buffer: Uint8Array, start: number, length: number) {
  return String.fromCharCode(...buffer.slice(start, start + length));
}

export function detectImageType(input: Uint8Array | ArrayBuffer, allowSvg = false): DetectedImage {
  const bytes = input instanceof ArrayBuffer ? new Uint8Array(input) : input;

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg", isSvg: false };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return { mime: "image/png", extension: "png", isSvg: false };
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    return { mime: "image/webp", extension: "webp", isSvg: false };
  }
  if (bytes.length >= 6 && (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a")) {
    return { mime: "image/gif", extension: "gif", isSvg: false };
  }
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4).toLowerCase();
    if (["avif", "avis"].includes(brand)) return { mime: "image/avif", extension: "avif", isSvg: false };
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) {
      return { mime: brand.startsWith("he") ? "image/heic" : "image/heif", extension: "heic", isSvg: false };
    }
  }

  const text = new TextDecoder().decode(bytes.slice(0, 4096)).replace(/^\uFEFF/, "").trimStart();
  if (allowSvg && /^<svg(?:\s|>)/i.test(text)) {
    return { mime: "image/svg+xml", extension: "svg", isSvg: true };
  }

  throw new Error(`Unsupported or invalid image. Allowed formats: ${ALLOWED_IMAGE_LABEL}${allowSvg ? ", SVG (logos/icons only)" : ""}.`);
}

export function sanitizeSvg(svg: string) {
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
}

export function assertImageSize(size: number) {
  if (size > MAX_IMAGE_BYTES) {
    throw new Error("This image is too large. The maximum size is 10 MB per file.");
  }
}
