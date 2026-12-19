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
} from "gules";

class isValidVerb extends Strategy {
  async _handle(request: Request, handler: StrategyHandler) {
    try {
      const url = new URL(request.url);
      const verb = url.searchParams.get("verb");

      if (!verb) {
        return new Response(
          JSON.stringify({ originalVerb: null, variationVerb: null }),
          {
            headers: { "Content-Type": "application/json" },
            status: 200,
          },
        );
      }

      const result = await processVerb(verb);

      return new Response(JSON.stringify(result), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      });
    } catch {
      const response = await handler.fetch(request);

      if (response.ok) {
        return response;
      }

      return new Response(
        JSON.stringify({ originalVerb: null, variationVerb: null }),
        {
          status: 503,
          headers: { "Content-Type": "application/json" },
        },
      );
    }
  }
}

class conjVerb extends Strategy {
  async _handle(request: Request, handler: StrategyHandler) {
    try {
      const url = new URL(request.url);
      const verb = url.searchParams.get("verb");

      if (!verb) {
        return new Response(
          JSON.stringify({
            model: null,
            only_reflexive: null,
            multiple_conj: null,
            canonical1: null,
            canonical2: null,
          }),
          {
            headers: { "Content-Type": "application/json" },
            status: 200,
          },
        );
      }

      const result = await conjugateVerb(verb);

      return new Response(JSON.stringify(result), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      });
    } catch {
      const response = await handler.fetch(request);

      if (response.ok) {
        return response;
      }

      return new Response(
        JSON.stringify({
          model: null,
          only_reflexive: null,
          multiple_conj: null,
          canonical1: null,
          canonical2: null,
        }),
        {
          status: 503,
          headers: { "Content-Type": "application/json" },
        },
      );
    }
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

      const result = await getSimilarVerbs(verb);

      return new Response(JSON.stringify(result), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      });
    } catch {
      const response = await handler.fetch(request);

      if (response.ok) {
        return response;
      }

      return new Response(JSON.stringify(null), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    }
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
        await getOfflineData();
      } catch (error) {
        console.error("[Service Worker] Falha ao carregar dados do Gules:", error);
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
