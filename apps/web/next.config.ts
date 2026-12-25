import type { NextConfig } from 'next';

const configuredBackendUrl =
  process.env.BACKEND_URL?.trim() || process.env.NEXT_PUBLIC_API_URL?.trim() || '';

if (process.env.VERCEL === '1' && !configuredBackendUrl) {
  console.warn(
    '[next.config] BACKEND_URL / NEXT_PUBLIC_API_URL is not set on Vercel. ' +
      '/api/* rewrites will fall back to http://127.0.0.1:4000 and return 404 DNS_HOSTNAME_RESOLVED_PRIVATE.',
  );
}

const backendUrl = (configuredBackendUrl || 'http://127.0.0.1:4000').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@twiggy/shared'],
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [375, 640, 768, 1024, 1280, 1536],
    imageSizes: [64, 96, 128, 256, 384],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
    ],
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
