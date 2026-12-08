import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // PGlite loads its WASM and data files at runtime; bundling breaks those paths.
  serverExternalPackages: ['@electric-sql/pglite'],
};

export default nextConfig;
