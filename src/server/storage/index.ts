import { getEnv } from "@/env";
import { LocalDiskStorageProvider } from "./local";
import { SupabaseStorageProvider } from "./supabase";
import type { StorageProvider } from "./types";

let cached: StorageProvider | undefined;

export function getStorage(): StorageProvider {
  if (cached) return cached;
  const env = getEnv();
  cached =
    env.STORAGE_DRIVER === "local"
      ? new LocalDiskStorageProvider(env.UPLOAD_DIR)
      : new SupabaseStorageProvider(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, env.STORAGE_BUCKET);
  return cached;
}

export function setStorageForTesting(s: StorageProvider | undefined) {
  cached = s;
}

export type { StorageProvider };
