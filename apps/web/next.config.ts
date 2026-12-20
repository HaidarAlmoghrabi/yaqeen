import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["10.2.0.2"],
  compress: true,
  poweredByHeader: false,
  images: { unoptimized: true },
};

export default nextConfig;
