/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  devIndicators: false,
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  async rewrites() {
    const apiOrigin = (
      process.env.ZHITU_API_ORIGIN ??
      process.env.NEXT_PUBLIC_API_BASE_URL ??
      'http://127.0.0.1:8000'
    ).replace(/\/+$/, '');
    return [{ source: '/api/v1/:path*', destination: `${apiOrigin}/api/v1/:path*` }];
  },
};
export default config;
