/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Back returns to where the visitor was on the page, not to its top.
  experimental: { scrollRestoration: true },
  async redirects() {
    return [
      // The tip jar is retired (2026-10-23); old links land on the home page.
      { source: '/funding', destination: '/', permanent: false },
    ]
  },
  async rewrites() {
    return [
      // Hardwood Autochess: the built Vite client lives in public/hardwood/
      // (built from the BballTactics repo via `npm run build:hardwood`).
      // public/ doesn't resolve directory indexes, so map the clean URL.
      { source: '/hardwood', destination: '/hardwood/index.html' },
    ]
  },
  // The match routes re-run Hardwood rounds on the server: they read the
  // vendored engine and rule files from disk (src/lib/bball/hardwood/), which
  // serverless bundles only carry when they're listed here.
  outputFileTracingIncludes: {
    '/api/bball/match/resolve': [
      './public/hardwood/engine.js',
      './public/hardwood/engine.wasm',
      './vendor/hardwood-rules/**',
    ],
    '/api/bball/match/submit-and-fetch': [
      './public/hardwood/engine.wasm',
      './vendor/hardwood-rules/**',
    ],
  },
  // Security headers (X-Frame-Options, X-Content-Type-Options, etc.) are
  // already set platform-side in vercel.json for every route — don't
  // duplicate them here.
}

module.exports = nextConfig
