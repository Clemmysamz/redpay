type CacheEntry = {
  body: unknown;
  expiresAt: number;
};

const memoryCache = new Map<string, CacheEntry>();
const storageKey = "nnexorapay:api-cache:v1";
const cacheLifetimeMs = 5 * 60 * 1000;
let installed = false;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function loadEntry(key: string): CacheEntry | null {
  const memoryEntry = memoryCache.get(key);
  if (memoryEntry && memoryEntry.expiresAt > Date.now()) return memoryEntry;
  memoryCache.delete(key);

  try {
    const persisted = storage()?.getItem(storageKey);
    if (!persisted) return null;
    const entries = JSON.parse(persisted) as Record<string, CacheEntry>;
    const entry = entries[key];
    if (!entry || entry.expiresAt <= Date.now()) return null;
    memoryCache.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

function saveEntry(key: string, entry: CacheEntry) {
  memoryCache.set(key, entry);
  try {
    const persisted = storage()?.getItem(storageKey);
    const entries =
      persisted && Object.keys(JSON.parse(persisted)).length
        ? (JSON.parse(persisted) as Record<string, CacheEntry>)
        : {};
    entries[key] = entry;
    storage()?.setItem(storageKey, JSON.stringify(entries));
  } catch {
    // A storage failure should never block API responses.
  }
}

export function invalidateApiCache(prefixOrUrl?: string) {
  for (const key of memoryCache.keys()) {
    if (!prefixOrUrl || key.includes(prefixOrUrl)) memoryCache.delete(key);
  }

  try {
    const persisted = storage()?.getItem(storageKey);
    if (!persisted) return;
    const entries = JSON.parse(persisted) as Record<string, CacheEntry>;
    if (!prefixOrUrl) {
      storage()?.removeItem(storageKey);
      return;
    }
    for (const key of Object.keys(entries)) {
      if (key.includes(prefixOrUrl)) delete entries[key];
    }
    storage()?.setItem(storageKey, JSON.stringify(entries));
  } catch {
    // Ignore unavailable session storage.
  }
}

function cacheKey(url: string) {
  if (!url.startsWith("/")) return url;
  return new URL(url, window.location.origin).toString();
}

function shouldCache(url: string) {
  if (!url.includes("/api/")) return false;
  if (url.includes("/api/me/notifications")) return false;
  if (url.includes("/api/me/onboarding")) return false;
  return true;
}

export function installBrowserApiCache() {
  if (typeof window === "undefined" || installed) return;
  installed = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const method =
      init?.method?.toUpperCase() ||
      (typeof Request !== "undefined" && input instanceof Request
        ? input.method.toUpperCase()
        : "GET");
    const relativeUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? `${input.pathname}${input.search}`
          : (() => {
              const parsed = new URL(input.url);
              return `${parsed.pathname}${parsed.search}`;
            })();

    if (method !== "GET") {
      const response = await originalFetch(input, init);
      if (response.status === 401) {
        window.location.replace("/login");
      }
      if (response.ok) {
        invalidateApiCache();
      }
      return response;
    }

    if (!shouldCache(relativeUrl)) {
      const response = await originalFetch(input, init);
      if (response.status === 401) {
        window.location.replace("/login");
      }
      return response;
    }

    const key = cacheKey(relativeUrl);
    const cached = loadEntry(key);
    if (cached) {
      return new Response(JSON.stringify(cached.body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const response = await originalFetch(input, init);
    if (response.status === 401) {
      window.location.replace("/login");
    }
    if (!response.ok) return response;

    const cloned = response.clone();
    try {
      const body = await cloned.json();
      saveEntry(key, {
        body,
        expiresAt: Date.now() + cacheLifetimeMs,
      });
    } catch {
      // Non-JSON endpoints should not be cached.
    }
    return response;
  };
}
