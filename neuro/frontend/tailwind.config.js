/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: "#0EA5E9", // professional cyan accent
          600: "#0ca6e0",
        },
        ink: {
          950: "#0B1220",
          900: "#0F172A",
          700: "#1E293B",
          500: "#475569",
          300: "#94A3B8",
        },
        surface: {
          DEFAULT: "#F7F9FC",
          raised: "#FFFFFF",
          sunken: "#EEF2F8",
          border: "#DDE4EF",
        },
        status: {
          success: "#16A34A",
          error: "#DC2626",
          warn: "#F59E0B",
        },
        // Jet colormap stops — used for Grad-CAM visuals and gauges.
        jet: {
          blue: "#1E3A8A",
          cyan: "#0EA5E9",
          green: "#22C55E",
          yellow: "#EAB308",
          red: "#DC2626",
        },
        asd: "#DC2626",
        normal: "#16A34A",
        mock: "#B45309",
      },
      fontFamily: {
        display: ["Space Grotesk", "sans-serif"],
        body: ["Inter", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      backgroundImage: {
        "jet-gradient": "linear-gradient(90deg, #1E3A8A 0%, #0EA5E9 25%, #22C55E 50%, #EAB308 75%, #DC2626 100%)",
      },
      boxShadow: {
        panel: "0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px rgba(15, 23, 42, 0.06)",
      },
      borderRadius: {
        xl2: "1.25rem",
      },
      transitionProperty: {
        height: "height",
        spacing: "margin, padding",
      },
    },
  },
  plugins: [],
};
