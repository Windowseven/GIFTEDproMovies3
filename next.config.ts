import type { NextConfig } from "next";

const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8001";
const isLowRam = process.env.NEXT_LOWRAM === "1";

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // In low-RAM local mode, disable StrictMode double-mount/double-fetch and native sharp loading
  reactStrictMode: !isLowRam,
  images: {
    unoptimized: isLowRam,
    formats: ["image/avif", "image/webp"],
  },
  // Evict unused compiled routes aggressively in `next dev` to conserve RAM on 4 GB machines
  onDemandEntries: {
    maxInactiveAge: 15 * 1000,
    pagesBufferLength: 2,
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
    webpackMemoryOptimizations: true,
  },
  async redirects() {
    return [
      {
        source: "/auth/login",
        destination: "/login",
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
