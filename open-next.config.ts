import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";

// Caché de páginas en KV y etiquetas de revalidación en D1: el CRM invalida el contenido público con revalidateTag/revalidatePath.
export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
  tagCache: d1NextTagCache,
  // Sin cola, una página invalidada desde el CRM quedaba «STALE» para siempre; con ella se regenera sola en la primera visita.
  queue: memoryQueue,
});
