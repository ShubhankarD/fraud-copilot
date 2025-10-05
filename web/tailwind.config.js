/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./hooks/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Google Sans Flex",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Oxygen",
          "Ubuntu",
          "Cantarell",
          "Helvetica Neue",
          "sans-serif",
        ],
      },
      spacing: {
        // 🔹 Centralized layout spacing tokens
        // header-gap is now controlled via CSS variable --app-header-gap
        // keep other layout spacing tokens here
        "section-gap": "2rem", // default vertical rhythm (≈ 32px)
        "section-gap-sm": "1.5rem", // optional small gap
        "section-gap-lg": "2.5rem", // optional large gap
      },
    },
  },
  plugins: [],
};
