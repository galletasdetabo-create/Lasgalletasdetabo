/** Banda de título de página: fondo durazno suave y título centrado. */
export function PageBand({ title, as: Tag = "h1" }: { title: string; image?: unknown; as?: "h1" | "h2" }) {
  return (
    <section className="page-band" aria-label={title}>
      <div className="container-site relative">
        <Tag>{title}</Tag>
        <span className="sep mt-5" aria-hidden="true" />
      </div>
    </section>
  );
}
