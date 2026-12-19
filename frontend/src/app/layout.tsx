import type { Metadata, Viewport } from 'next';
import StoreProvider from './StoreProvider';
import './globals.css';
import { Poppins, Orbitron, Dancing_Script, Space_Grotesk } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import GlobalModal from '@/components/common/GlobalModal';
import { HOME_TITLE, TAGLINE } from '@/constants/brand';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-poppins',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-space-grotesk',
});

const dancingScript = Dancing_Script({
  subsets: ['latin'],
  variable: '--font-dancing-script',
});

const orbitron = Orbitron({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-orbitron',
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://aski.study';
const SITE_TITLE = HOME_TITLE;
const SITE_DESCRIPTION = `${TAGLINE}. Verified human tutors for assignment help, project support and 1-on-1 learning. Compare offers and pay only when you approve the work.`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: '%s | Aski',
  },
  description: SITE_DESCRIPTION,
  applicationName: 'Aski',
  keywords: [
    'tutoring',
    'online tutors',
    'assignment help',
    'homework help',
    'project support',
    '1-on-1 tutoring',
    'human tutors',
    'Aski',
  ],
  openGraph: {
    type: 'website',
    siteName: 'Aski',
    locale: 'en_US',
    url: '/',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
  width: 'device-width',
  initialScale: 1,
};

import NextTopLoader from 'nextjs-toploader';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`scroll-smooth ${spaceGrotesk.variable} ${poppins.variable} ${orbitron.variable} ${dancingScript.variable}`}
    >
      <body className="bg-background font-sans">
        <StoreProvider>
          <NextTopLoader
            color="#2563eb"
            initialPosition={0.08}
            crawlSpeed={200}
            height={3}
            crawl={true}
            showSpinner={false}
            easing="ease"
            speed={200}
            shadow="0 0 10px #2563eb,0 0 5px #2563eb"
            zIndex={99999}
          />
          {children}
          <Toaster />
          <GlobalModal />
        </StoreProvider>
      </body>
    </html>
  );
}
