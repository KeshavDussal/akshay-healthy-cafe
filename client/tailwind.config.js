/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: "#1E3A2F",
          dark: "#152921",
          soft: "#2D5444",
        },
        oat: {
          DEFAULT: "#FAF7F2",
          warm: "#F1ECE3",
          card: "#FFFFFF",
        },
        terracotta: {
          DEFAULT: "#C86D3B",
          dark: "#A9572B",
        },
        ink: {
          DEFAULT: "#1B201C",
          muted: "#5A625B",
        },
      },
      fontFamily: {
        display: ['"Fraunces"', "Georgia", "serif"],
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
