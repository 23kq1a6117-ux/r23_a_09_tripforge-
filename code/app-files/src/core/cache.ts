export interface CacheEntry { value: any; storedAt: number; expiresAt: number }
export interface Cache {
  get(key: string): Promise<CacheEntry | null>;
  set(key: string, value: any, ttlMs: number): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryCache implements Cache {
  private m = new Map<string, CacheEntry>();
  async get(key: string) {
    const e = this.m.get(key);
    if (!e) return null;
    if (e.expiresAt < Date.now()) { this.m.delete(key); return null; }
    return e;
  }
  async set(key: string, value: any, ttlMs: number) { this.m.set(key, { value, storedAt: Date.now(), expiresAt: Date.now() + ttlMs }); }
  async clear() { this.m.clear(); }
}
