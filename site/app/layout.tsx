import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const geist = localFont({ src: './geist.woff2', variable: '--font-geist-sans', weight: '100 900' });

/** The colors: 'night', 'camberbot' or 'plain'. globals.css has all three. */
const LOOK = 'camberbot';

const title = 'RC track finder | Camberbot';
const description = 'Find RC tracks worldwide by name, place, surface and how recently they raced. See them on a map or along your next road trip.';

export const metadata: Metadata = {
  // The full address, because this page is also shown at camberbot.com/rctracks.
  icons: 'https://camberbot.com/favicon.svg',
  title,
  description,
  openGraph: { title, description, url: 'https://camberbot.com/rctracks/', siteName: 'Camberbot', type: 'website' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={geist.variable} data-look={LOOK}>
      <body>{children}</body>
    </html>
  );
}
