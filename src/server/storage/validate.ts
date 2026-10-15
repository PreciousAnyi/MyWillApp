export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export type AllowedMime = "application/pdf" | "image/jpeg" | "image/png";

const EXT: Record<AllowedMime, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

/** Detects the real type from magic bytes. The browser-supplied type and extension are ignored. */
export function sniffMime(buf: Buffer): AllowedMime | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  return null;
}

export type UploadCheck =
  | { ok: true; mime: AllowedMime; ext: string; size: number; safeName: string }
  | { ok: false; error: string };

export function checkUpload(buf: Buffer, originalName: string): UploadCheck {
  if (buf.length === 0) return { ok: false, error: "That file is empty." };
  if (buf.length > MAX_UPLOAD_BYTES) return { ok: false, error: "Files must be 5MB or smaller." };
  const mime = sniffMime(buf);
  if (!mime) return { ok: false, error: "Only PDF, JPG and PNG files are allowed." };
  const safeName =
    originalName
      .replace(/[^\w.\- ]+/g, "")
      .trim()
      .slice(0, 100) || `document.${EXT[mime]}`;
  return { ok: true, mime, ext: EXT[mime], size: buf.length, safeName };
}
