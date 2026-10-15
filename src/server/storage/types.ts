/** Swappable file storage. Keys are random and never shown to users. */
export interface StorageProvider {
  readonly name: string;
  put(key: string, data: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(keys: string[]): Promise<void>;
}
