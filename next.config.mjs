/** @type {import('next').NextConfig} */
const nextConfig = {
  // The fonts the shared-link preview images are drawn with (lib/og/card.js).
  outputFileTracingIncludes: {
    "/**": ["./lib/og/fonts/*.woff"],
    // The admin-only diagrams Admin → Workflows serves (read with fs at
    // request time, so they're named here to ship with that route).
    "/dashboard/admin/workflows/diagram/*": ["./docs/diagrams/*.html"],
  },
};

export default nextConfig;
