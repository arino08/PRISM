import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { SettingsProvider } from '@/context/SettingsContext';

const display = Bricolage_Grotesque({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-display-face' });
const sans = Instrument_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-sans-face' });
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono-face' });

const description =
  'PRISM refracts your code into security, quality and performance findings, reviews pull requests from GitHub Actions, answers questions about your repository and writes the docs.';

export const metadata = {
  metadataBase: new URL('https://prismcodereview.vercel.app'),
  title: { default: 'PRISM: code review that refracts', template: '%s · PRISM' },
  description,
  openGraph: {
    title: 'PRISM',
    description,
    url: '/',
    siteName: 'PRISM',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'A beam of code splitting through a prism into security, quality and performance findings' }],
    type: 'website',
  },
  twitter: { card: 'summary_large_image', title: 'PRISM', description, images: ['/og.png'] },
};

export const viewport = { themeColor: '#09090b', colorScheme: 'dark' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <SettingsProvider>{children}</SettingsProvider>
        <div aria-hidden className="ambient" />
      </body>
    </html>
  );
}
