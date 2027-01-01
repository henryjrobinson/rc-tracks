import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { LOOK_SCRIPT } from '@/lib/look';
import './globals.css';

const geist = localFont({ src: './geist.woff2', variable: '--font-geist-sans', weight: '100 900' });

const title = 'RC track finder | Camberbot';
const description = 'Find RC tracks worldwide by name, place, surface and how recently they raced. See them on a map or along your next road trip.';

export const metadata: Metadata = {
  // The full address, because this page is also shown at camberbot.com/rctracks.
  icons: 'https://camberbot.com/favicon.svg',
  title,
  description,
  // The page is at two addresses. Search engines should show this one.
  alternates: { canonical: 'https://camberbot.com/rctracks/' },
  openGraph: { title, description, url: 'https://camberbot.com/rctracks/', siteName: 'Camberbot', type: 'website' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={geist.variable} suppressHydrationWarning>
      <head>
        {/* Before the first picture of the page, or it would flash in the wrong colors. */}
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
