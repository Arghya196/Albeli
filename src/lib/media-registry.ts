export type MediaAssetRecord = {
  id: string;
  url: string;
  filename: string;
  alt: string | null;
  tags: string[];
  size_bytes: number;
  mime_type: string;
  focal_x: number | null;
  focal_y: number | null;
  usage_count: number;
  storage_path?: string | null;
  sha256?: string | null;
  width?: number | null;
  height?: number | null;
  blur_data_url?: string | null;
  variants?: Record<string, string> | null;
  created_at: string;
};

export const MEDIA_BUCKET = "site-images";
export const MEDIA_ALLOWED_WIDTHS = [480, 828, 1200, 2000] as const;
