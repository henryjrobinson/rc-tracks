import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const config: NextConfig = {
  output: 'export',
  // The type of a track, its lists and its filter come from ../scraper/src. Its files name each other with .js, as Node wants.
  experimental: { externalDir: true, extensionAlias: { '.js': ['.ts', '.js'] } },
  images: { unoptimized: true },
  trailingSlash: true,
  // camberbot.com/rctracks shows this same page, and has no _next folder of its own. So the live page names the full address of its files.
  assetPrefix: process.env.VERCEL_ENV === 'production' ? 'https://rc-tracks.vercel.app' : undefined,
  outputFileTracingRoot: __dirname,
};

export default config;
