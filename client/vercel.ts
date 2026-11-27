import type { VercelConfig } from '@vercel/config/v1';

const api = process.env.VITE_SOCKET_URL;
if (!api || !/^https:\/\/[^/]+$/.test(api)) {
  throw new Error('Set VITE_SOCKET_URL to the HTTPS origin of the Render API.');
}

export const config: VercelConfig = {
  framework: 'vite',
  rewrites: [
    { source: '/api/:path*', destination: `${api}/api/:path*` },
    { source: '/:path((?!assets/|api/|robots[.]txt$|orbit[.]png$).*)', destination: '/index.html' },
  ],
};
