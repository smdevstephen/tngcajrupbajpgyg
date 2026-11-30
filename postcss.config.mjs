const config = {
  plugins: {
    // A non-empty options object is required. Next.js skips calling the
    // Tailwind plugin factory when the options object is empty, so utilities
    // never get generated in `next dev`.
    "@tailwindcss/postcss": {
      optimize: false,
    },
  },
};

export default config;