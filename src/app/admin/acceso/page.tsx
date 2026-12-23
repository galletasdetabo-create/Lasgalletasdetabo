import { Inter } from "next/font/google";
import Image from "next/image";
import "../admin.css";
import { LoginForm } from "./LoginForm";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", weight: ["400", "500", "600", "700"] });

export default function AdminLoginPage() {
  return (
    <div className={`${inter.variable} crm flex min-h-dvh items-center justify-center bg-gradient-to-b from-blush/60 to-cream px-5 py-12`}>
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-[0_30px_80px_-40px_rgba(23,23,43,0.35)] ring-1 ring-line">
        <Image src="/brand/logo.webp" alt="Las Galletas de Tabo" width={140} height={107} className="mx-auto h-24 w-auto" preload />
        <h1 className="mt-5 text-center text-2xl font-bold">Panel de administración</h1>
        <p className="mt-1 text-center text-sm text-ink-muted">Acceso exclusivo para el equipo de la tienda.</p>
        <LoginForm />
      </div>
    </div>
  );
}
