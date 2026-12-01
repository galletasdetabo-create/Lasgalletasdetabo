import { Cormorant_Garamond, Manrope, Montserrat, Playfair_Display } from "next/font/google";

// Pareja de marca (por defecto): Playfair Display para títulos y Manrope para textos y controles.
export const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "swap", weight: ["500", "600", "700"], style: ["normal", "italic"] });
export const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap", weight: ["400", "500", "600", "700"] });

// Pareja alternativa seleccionable en el CRM (Identidad visual): no se precarga.
export const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", display: "swap", weight: ["400", "500", "600"], preload: false });
export const cormorant = Cormorant_Garamond({ subsets: ["latin"], variable: "--font-cormorant", display: "swap", weight: ["400", "500", "600"], style: ["normal", "italic"], preload: false });

export const fontVariables = [playfair.variable, manrope.variable, montserrat.variable, cormorant.variable].join(" ");
