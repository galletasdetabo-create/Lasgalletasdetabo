"use client";
import { useEffect } from "react";

/** Errores del panel: si es por una versión nueva publicada, recarga sola; si no, permite reintentar. */
export default function PanelError({ error, reset }: { error: Error; reset: () => void }) {
  const stale = /Failed to find Server Action|was not found on the server|ChunkLoadError|Loading chunk/i.test(error.message);
  useEffect(() => {
    if (!stale) return;
    try {
      const last = Number(sessionStorage.getItem("stale-reload") ?? 0);
      if (Date.now() - last < 30_000) return;
      sessionStorage.setItem("stale-reload", String(Date.now()));
    } catch {}
    location.reload();
  }, [stale]);
  return (
    <div className="mx-auto max-w-md rounded-3xl bg-white p-8 text-center shadow-sm">
      <h1 className="font-serif text-2xl">{stale ? "Hay una versión nueva del panel" : "Algo salió mal"}</h1>
      <p className="mt-2 text-sm text-ink-muted">{stale ? "Recargando… después vuelve a guardar tus cambios." : "No se pudo completar la acción. Intenta de nuevo."}</p>
      <div className="mt-5 flex justify-center gap-3">
        <button type="button" className="btn" onClick={() => location.reload()}>Recargar</button>
        {!stale ? <button type="button" className="btn-outline" onClick={reset}>Reintentar</button> : null}
      </div>
    </div>
  );
}
