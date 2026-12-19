import { defaultCache } from "@serwist/next/worker";
import type {
  PrecacheEntry,
  SerwistGlobalConfig,
  StrategyHandler,
} from "serwist";
import { Serwist, Strategy } from "serwist";
import {
  processVerb,
  conjugateVerb,
  getSimilarVerbs,
  getOfflineData,
  type OfflineData,
} from "gules";

const CACHE_OFFLINE_DATA = "verbs-cache";
const OFFLINE_DATA_URL = new URL(
  "/gules/offline-data",
  self.location.origin,
).href;

async function getCachedOfflineData(): Promise<OfflineData | null> {
  try {
    const cache = await caches.open(CACHE_OFFLINE_DATA);
    const response = await cache.match(OFFLINE_DATA_URL);

    if (!response) return null;

    return (await response.json()) as OfflineData;
  } catch (error) {
    console.error(
      "[Service Worker] Falha ao recuperar dados offline:",
      error,
    );

    return null;
  }
}

async function fetchFallback(
  request: Request,
  handler: StrategyHandler,
  fallback: unknown,
): Promise<Response> {
  try {
    const response = await handler.fetch(request);

    if (response.ok) return response;
  } catch {
    // A requisição de rede falhou.
  }

  return new Response(JSON.stringify(fallback), {
    status: 503,
    headers: { "Content-Type": "application/json" },
  });
}

class isValidVerb extends Strategy {
  async _handle(request: Request, handler: StrategyHandler) {
    const fallback = {
      originalVerb: null,
      variationVerb: null,
    };

    try {
      const url = new URL(request.url);
      const verb = url.searchParams.get("verb");

      if (!verb) {
        return new Response(JSON.stringify(fallback), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        });
      }

      const data = await getCachedOfflineData();

      if (data) {
        const result = await processVerb(verb, data);

        return new Response(JSON.stringify(result), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        });
      }
    } catch {
      return fetchFallback(request, handler, fallback);
    }

    return fetchFallback(request, handler, fallback);
  }
}

class conjVerb extends Strategy {
  async _handle(request: Request, handler: StrategyHandler) {
    const fallback = {
      model: null,
      only_reflexive: null,
      multiple_conj: null,
      canonical1: null,
      canonical2: null,
    };

    try {
      const url = new URL(request.url);
      const verb = url.searchParams.get("verb");

      if (!verb) {
        return new Response(JSON.stringify(fallback), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        });
      }

      const data = await getCachedOfflineData();

      if (data) {
        const result = await conjugateVerb(verb, data);

        return new Response(JSON.stringify(result), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        });
      }
    } catch {
      return fetchFallback(request, handler, fallback);
    }

    return fetchFallback(request, handler, fallback);
  }
}

class similarWords extends Strategy {
  async _handle(request: Request, handler: StrategyHandler) {
    try {
      const url = new URL(request.url);
      const verb = url.searchParams.get("verb");

      if (!verb) {
        return new Response(JSON.stringify(null), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        });
      }

      const data = await getCachedOfflineData();

      if (data) {
        const result = await getSimilarVerbs(verb, data);

        return new Response(JSON.stringify(result), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        });
      }
    } catch {
      return fetchFallback(request, handler, null);
    }

    return fetchFallback(request, handler, null);
  }
}

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

// Foi preciso inserir "webworker" em compilerOptions: lib:
declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ url }) => url.pathname.startsWith("/api/isValidVerb"),
      handler: new isValidVerb(),
    },
    {
      matcher: ({ url }) => url.pathname.startsWith("/api/conjVerb"),
      handler: new conjVerb(),
    },
    {
      matcher: ({ url }) => url.pathname.startsWith("/api/similarWords"),
      handler: new similarWords(),
    },
    ...defaultCache,
  ],
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const data = await getOfflineData();
        const cache = await caches.open(CACHE_OFFLINE_DATA);

        await cache.put(
          OFFLINE_DATA_URL,
          new Response(JSON.stringify(data), {
            headers: {
              "Content-Type": "application/json",
            },
          }),
        );
      } catch (error) {
        console.error(
          "[Service Worker] Falha ao persistir dados offline do Gules:",
          error,
        );

        throw error;
      }
    })(),
  );
});

serwist.addEventListeners();

self.addEventListener("fetch", (event) => {
  const url = event.request.url;

  if (url.includes("/api/postReqVerb")) {
    event.respondWith(
      (async () => {
        const response = await fetch(event.request);
        return response;
      })(),
    );
  }
});
