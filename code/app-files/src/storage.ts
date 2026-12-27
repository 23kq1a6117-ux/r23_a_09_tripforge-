import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { Cache, CacheEntry, Plan } from './core';

const CACHE_PREFIX = 'tf:c:', INDEX = 'tf:cache-index', MAX_ENTRIES = 70;

/** Cache of tool results on the phone. Capped in size because Android's AsyncStorage has a total limit (about 6 MB). */
export class AsyncStorageCache implements Cache {
  private index: Record<string, number> | null = null; // key -> expiresAt
  private async idx() {
    if (!this.index) { try { this.index = JSON.parse((await AsyncStorage.getItem(INDEX)) || '{}'); } catch { this.index = {}; } }
    return this.index!;
  }
  async get(key: string): Promise<CacheEntry | null> {
    try {
      const raw = await AsyncStorage.getItem(CACHE_PREFIX + key);
      if (!raw) return null;
      const e: CacheEntry = JSON.parse(raw);
      if (e.expiresAt < Date.now()) { await AsyncStorage.removeItem(CACHE_PREFIX + key); return null; }
      return e;
    } catch { return null; }
  }
  async set(key: string, value: any, ttlMs: number) {
    try {
      const idx = await this.idx(), now = Date.now();
      await AsyncStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ value, storedAt: now, expiresAt: now + ttlMs }));
      idx[key] = now + ttlMs;
      const keys = Object.keys(idx);
      const drop = keys.filter((k) => idx[k] < now).concat(keys.length > MAX_ENTRIES ? keys.sort((a, b) => idx[a] - idx[b]).slice(0, keys.length - MAX_ENTRIES) : []);
      if (drop.length) { await AsyncStorage.multiRemove(drop.map((k) => CACHE_PREFIX + k)); drop.forEach((k) => delete idx[k]); }
      await AsyncStorage.setItem(INDEX, JSON.stringify(idx));
    } catch { /* a full or failing cache must never break planning */ }
  }
  async clear() {
    try { const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CACHE_PREFIX) || k === INDEX); await AsyncStorage.multiRemove(keys); this.index = {}; } catch { /* ignore */ }
  }
}

// ---- API key: SecureStore (encrypted); falls back to AsyncStorage where SecureStore is unavailable (web)
const KEY = 'tf_serpapi_key';
export async function loadKey(): Promise<string> {
  try { const v = await SecureStore.getItemAsync(KEY); if (v) return v; } catch { /* fall through */ }
  return (await AsyncStorage.getItem(KEY)) || '';
}
export async function saveKey(v: string) {
  try { if (v) await SecureStore.setItemAsync(KEY, v); else await SecureStore.deleteItemAsync(KEY); await AsyncStorage.removeItem(KEY); }
  catch { if (v) await AsyncStorage.setItem(KEY, v); else await AsyncStorage.removeItem(KEY); }
}

// ---- saved trips
export interface SavedTrip { plan: Plan; approved: boolean; savedAt: number }
const TRIPS = 'tf:trips';
export async function loadTrips(): Promise<SavedTrip[]> { try { return JSON.parse((await AsyncStorage.getItem(TRIPS)) || '[]'); } catch { return []; } }
export async function saveTrip(plan: Plan, approved = false) {
  const all = (await loadTrips()).filter((t) => t.plan.planId !== plan.planId);
  all.unshift({ plan, approved, savedAt: Date.now() });
  await AsyncStorage.setItem(TRIPS, JSON.stringify(all.slice(0, 15)));
}
export async function deleteTrip(planId: string) { await AsyncStorage.setItem(TRIPS, JSON.stringify((await loadTrips()).filter((t) => t.plan.planId !== planId))); }

// ---- Groq API key (Book and Ask screens)
const LLM_KEY = 'tf_groq_key';
export async function loadLlmKey(): Promise<string> {
  try { return (await SecureStore.getItemAsync(LLM_KEY)) || ''; } catch { return (await AsyncStorage.getItem(LLM_KEY)) || ''; }
}
export async function saveLlmKey(v: string) {
  try { if (v) await SecureStore.setItemAsync(LLM_KEY, v); else await SecureStore.deleteItemAsync(LLM_KEY); }
  catch { await AsyncStorage.setItem(LLM_KEY, v); }
}
