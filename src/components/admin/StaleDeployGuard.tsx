"use client";
import { useEffect, useState } from "react";

const STALE = /Failed to find Server Action|was not found on the server|ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|MIME type/i;

/**
 * Si el panel quedó abierto durante una publicación nueva, las acciones y archivos de la versión
 * anterior ya no existen. En vez de mostrar «This page couldn't load», recarga el panel una vez
 * y avisa. (Lo que estabas editando sin guardar se pierde: por eso el aviso aparece antes.)
 */
export function StaleDeployGuard() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const check = (msg: unknown) => {
      if (!STALE.test(String(msg ?? ""))) return;
      setStale(true);
      try {
        const last = Number(sessionStorage.getItem("stale-reload") ?? 0);
        if (Date.now() - last < 30_000) return; // evita bucles de recarga
        sessionStorage.setItem("stale-reload", String(Date.now()));
      } catch {}
      setTimeout(() => location.reload(), 1800);
    };
    const onErr = (e: ErrorEvent) => check(e.message);
    const onRej = (e: PromiseRejectionEvent) => check((e.reason as Error)?.message ?? e.reason);
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => { window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  }, []);
  if (!stale) return null;
  return (
    <div role="alert" className="fixed inset-x-4 top-4 z-[90] mx-auto max-w-md rounded-2xl bg-chocolate px-4 py-3 text-center text-sm font-semibold text-white shadow-xl">
      Hay una versión nueva del panel. Recargando… vuelve a guardar tus cambios.
    </div>
  );
}
