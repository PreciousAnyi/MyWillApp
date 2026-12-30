export interface StorageProvider {
  readonly name: string;
  put(key: string, data: Buffer, mime: string): Promise<void>;
  /** Overwrites a file that is already there. */
  replace(key: string, data: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(keys: string[]): Promise<void>;
}
