declare module "heic2any" {
  const heic2any: (options: { blob: Blob; toType?: string; quality?: number }) => Promise<Blob | Blob[]>;
  export default heic2any;
}

declare module "heic-convert" {
  const convert: (options: { buffer: Buffer; format: "JPEG" | "PNG"; quality?: number }) => Promise<Buffer>;
  export default convert;
}
