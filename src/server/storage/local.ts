import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageProvider } from "./types";

/** Local disk, for development or a future VPS. Directory must be outside public/. */
export class LocalDiskStorageProvider implements StorageProvider {
  readonly name = "local";
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
    if (this.root.split(path.sep).includes("public")) {
      throw new Error("UPLOAD_DIR must not be inside public/");
    }
  }

  private resolve(key: string): string {
    if (!/^[a-zA-Z0-9/_-]+(\.[a-z0-9]+)?$/.test(key) || key.includes("..")) throw new Error("Invalid storage key");
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error("Invalid storage key");
    return full;
  }

  async put(key: string, data: Buffer) {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true, mode: 0o700 });
    await writeFile(full, data, { mode: 0o600, flag: "wx" });
  }

  async get(key: string): Promise<Buffer> {
    return readFile(this.resolve(key));
  }

  async remove(keys: string[]) {
    await Promise.all(keys.map((k) => rm(this.resolve(k), { force: true })));
  }
}

/** In-memory storage for tests. */
export class MemoryStorageProvider implements StorageProvider {
  readonly name = "memory";
  readonly files = new Map<string, Buffer>();
  async put(key: string, data: Buffer) {
    this.files.set(key, data);
  }
  async get(key: string) {
    const f = this.files.get(key);
    if (!f) throw new Error("File not found");
    return f;
  }
  async remove(keys: string[]) {
    keys.forEach((k) => this.files.delete(k));
  }
}
