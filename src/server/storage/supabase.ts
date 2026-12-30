import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { StorageProvider } from "./types";

/**
 * Supabase Storage, PRIVATE bucket, accessed only with the service-role key from
 * the server. Browsers never get a storage URL: downloads go through ownership-checked
 * route handlers that stream the bytes.
 */
export class SupabaseStorageProvider implements StorageProvider {
  readonly name = "supabase";
  private client: SupabaseClient;
  private bucketReady = false;

  constructor(url: string, serviceKey: string, private readonly bucket: string) {
    this.client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  private async ensureBucket() {
    if (this.bucketReady) return;
    const { data } = await this.client.storage.getBucket(this.bucket);
    if (!data) {
      const { error } = await this.client.storage.createBucket(this.bucket, {
        public: false,
        fileSizeLimit: 5 * 1024 * 1024 + 1024, // room for the encryption header
        allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
      });
      if (error && !/already exists/i.test(error.message)) throw error;
    } else if (data.public) {
      throw new Error(`Storage bucket "${this.bucket}" is public. It must be private.`);
    }
    this.bucketReady = true;
  }

  async put(key: string, data: Buffer, mime: string) {
    await this.ensureBucket();
    const { error } = await this.client.storage.from(this.bucket).upload(key, data, { contentType: mime, upsert: false });
    if (error) throw error;
  }

  async replace(key: string, data: Buffer, mime: string) {
    const { error } = await this.client.storage.from(this.bucket).update(key, data, { contentType: mime });
    if (error) throw error;
  }

  async get(key: string): Promise<Buffer> {
    const { data, error } = await this.client.storage.from(this.bucket).download(key);
    if (error || !data) throw error ?? new Error("File not found");
    return Buffer.from(await data.arrayBuffer());
  }

  async remove(keys: string[]) {
    if (keys.length === 0) return;
    const { error } = await this.client.storage.from(this.bucket).remove(keys);
    if (error) throw error;
  }
}
