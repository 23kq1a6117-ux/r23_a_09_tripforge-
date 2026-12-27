"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MemoryCache = void 0;
class MemoryCache {
    constructor() {
        this.m = new Map();
    }
    async get(key) {
        const e = this.m.get(key);
        if (!e)
            return null;
        if (e.expiresAt < Date.now()) {
            this.m.delete(key);
            return null;
        }
        return e;
    }
    async set(key, value, ttlMs) { this.m.set(key, { value, storedAt: Date.now(), expiresAt: Date.now() + ttlMs }); }
    async clear() { this.m.clear(); }
}
exports.MemoryCache = MemoryCache;
