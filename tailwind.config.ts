import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Paleta institucional ICOMEX PERÚ — extraída directamente del
        // isotipo (púrpura/marino + verde). "brand" es el color primario de
        // la interfaz (enlaces, botones, estado activo); "accent" es el
        // verde corporativo, reservado para acentos puntuales (barra de
        // progreso, indicadores, cabecera).
        brand: {
          50: "#f5f3fc",
          100: "#e7e3f7",
          200: "#cec9e9",
          300: "#aaa1d9",
          400: "#7c6ec4",
          500: "#5444a7",
          600: "#423582",
          700: "#332965",
          800: "#271f4c",
          900: "#1c1636",
        },
        accent: {
          50: "#ecfdf4",
          100: "#d0fbe3",
          200: "#a1f7c6",
          300: "#5ff29e",
          400: "#13ec71",
          500: "#0fb356",
          600: "#0b8e44",
          700: "#097136",
          800: "#075a2b",
          900: "#053d1d",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
