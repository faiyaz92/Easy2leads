import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#050b1a",
          900: "#081226",
          850: "#0b1730",
          800: "#0f1d3a",
          700: "#16284d",
          600: "#1e3563",
        },
        electric: {
          300: "#7fb4ff",
          400: "#4d94ff",
          500: "#2b7bff",
          600: "#1a63e6",
        },
        cyan2: "#2de2e6",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(77,148,255,.25), 0 8px 40px -8px rgba(43,123,255,.45)",
        card: "0 1px 0 rgba(255,255,255,.04) inset, 0 12px 32px -16px rgba(0,0,0,.6)",
      },
      keyframes: {
        floaty: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-3px)" } },
        pulseRing: { "0%": { opacity: ".7", transform: "scale(.8)" }, "100%": { opacity: "0", transform: "scale(1.9)" } },
        typing: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(1.2px)" } },
        fadeUp: { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: {
        floaty: "floaty 3.2s ease-in-out infinite",
        pulseRing: "pulseRing 1.8s ease-out infinite",
        typing: "typing .35s ease-in-out infinite",
        fadeUp: "fadeUp .45s ease both",
      },
    },
  },
  plugins: [],
};
export default config;
