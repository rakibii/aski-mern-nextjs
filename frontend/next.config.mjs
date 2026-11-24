// On Vercel the backend runs elsewhere, so its address must be set; without it
// /api would be forwarded back to this site in a loop.
if (process.env.VERCEL && !process.env.API_URL) {
  throw new Error(
    'Set API_URL to the backend address (for example https://aski-api.onrender.com) in this Vercel project\'s Environment Variables.'
  );
}

// Uploaded files are shown from the site's own address or the backend's
// address + /uploads. Allow both for images, so it works wherever it's hosted.
const uploadsImagePatterns = [process.env.NEXT_PUBLIC_API_URL, process.env.API_URL]
  .map((value) => {
    try {
      const url = new URL(value || '');
      return {
        protocol: url.protocol.replace(':', ''),
        hostname: url.hostname,
        port: url.port,
        pathname: '/uploads/**',
      };
    } catch {
      return null;
    }
  })
  .filter(Boolean);

/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    // Where /api, /auth and /uploads are forwarded. API_URL is the backend's
    // address and is read on the server only. When the site is hosted apart
    // from the backend, set API_URL to the backend and NEXT_PUBLIC_API_URL to
    // the site's own address, so the browser keeps every request (and the
    // login cookie) on the site's own address.
    const apiUrl = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    return [
      {
        source: '/api/:path*',
        destination: `${apiUrl}/api/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${apiUrl}/uploads/:path*`,
      },
      {
        source: '/auth/:path*',
        destination: `${apiUrl}/auth/:path*`,
      }
    ];
  },
  images: {
    remotePatterns: [
      ...uploadsImagePatterns,
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "8000",
        pathname: "/uploads/**",
      },
      {
        protocol: "https",
        hostname: "*.amazonaws.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "www.svgrepo.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.googleusercontent.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
