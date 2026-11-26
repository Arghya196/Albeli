import { assertImageSize, detectImageType, MAX_IMAGE_BYTES } from "@/lib/image-validation";

export type PreparedImage = {
  file: File;
  previewUrl: string;
  width?: number;
  height?: number;
  sha256: string;
};

async function sha256(file: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function convertHeic(file: File): Promise<Blob> {
  try {
    const heicModule = await import("heic2any");
    const converted = await heicModule.default({ blob: file, toType: "image/jpeg", quality: 0.9 });
    return Array.isArray(converted) ? converted[0] : converted;
  } catch {
    throw new Error("This HEIC photo could not be converted. Please try saving it as JPG or WebP.");
  }
}

async function canvasEncode(blob: Blob, fileName: string) {
  const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare this image.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encoded = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
  if (!encoded) throw new Error("Your browser could not encode this image.");
  return { blob: encoded, width: canvas.width, height: canvas.height, name: `${fileName.replace(/\.[^.]+$/, "")}.webp` };
}

export async function prepareImageFile(input: File, allowSvg = false): Promise<PreparedImage> {
  assertImageSize(input.size);
  const type = detectImageType(await input.arrayBuffer(), allowSvg);
  let source: Blob = input;
  let name = input.name || `image.${type.extension}`;
  let width: number | undefined;
  let height: number | undefined;

  if (type.isSvg) {
    const svg = await input.text();
    source = new Blob([svg.replace(/<script[\s\S]*?<\/script>/gi, "")], { type: "image/svg+xml" });
  } else {
    if (type.mime === "image/heic" || type.mime === "image/heif") source = await convertHeic(input);
    const encoded = await canvasEncode(source, name);
    source = encoded.blob;
    name = encoded.name;
    width = encoded.width;
    height = encoded.height;
  }

  if (source.size > MAX_IMAGE_BYTES) throw new Error("The prepared image is larger than the 10 MB limit.");
  const file = new File([source], name, { type: source.type || type.mime });
  return { file, previewUrl: URL.createObjectURL(file), width, height, sha256: await sha256(file) };
}
