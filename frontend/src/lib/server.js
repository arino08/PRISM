'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { API_URL } from '@/config';

/**
 * The analysis API runs on a free Render instance that sleeps when idle and takes
 * ~20 s to wake. We ping it as soon as any page loads so it is usually awake by the
 * time someone clicks Analyze, and surface its state instead of a silent hang.
 */
let state = { status: 'unknown', latency: null, since: null };
let pinging = null;
const listeners = new Set();

function set(next) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function wakeServer() {
  if (state.status === 'online') return Promise.resolve(true);
  if (pinging) return pinging;
  const started = Date.now();
  set({ status: 'waking', since: started });
  pinging = (async () => {
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        const res = await fetch(`${API_URL}/api/health`, { cache: 'no-store', signal: AbortSignal.timeout(30000) });
        if (res.ok) {
          set({ status: 'online', latency: Date.now() - started });
          return true;
        }
      } catch {
        // cold instance: the first requests often time out while it boots
      }
      await new Promise((r) => setTimeout(r, 2500));
    }
    set({ status: 'offline' });
    return false;
  })().finally(() => {
    pinging = null;
  });
  return pinging;
}

export function useServer({ wake = true } = {}) {
  useEffect(() => {
    if (wake) wakeServer();
  }, [wake]);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state
  );
}

/** fetch() against the API that first makes sure the instance is awake. */
export async function apiPost(path, body) {
  await wakeServer();
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.message || `Request failed (HTTP ${res.status})`);
  return data;
}
