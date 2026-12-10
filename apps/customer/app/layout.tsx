import type { Metadata } from 'next';
import { Fraunces, Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { GOOGLE_SITE_VERIFICATION, SITE_URL } from '../lib/site';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-inter',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-display',
});

export const metadata: Metadata = {
  title: { default: 'Total Vastu', template: '%s | Total Vastu' },
  description: 'Online Vastu consultation for homes, flats, factories and offices by experienced Vastu experts.',
  // Public address of the site: canonical URLs, the sitemap and shared-link previews need absolute URLs.
  metadataBase: new URL(SITE_URL),
  applicationName: 'Total Vastu',
  // Name under the icon when the site is added to an iPhone home screen (Android uses the manifest's short_name).
  appleWebApp: { title: 'Total Vastu', statusBarStyle: 'default' },
  openGraph: { type: 'website', siteName: 'Total Vastu', locale: 'en_IN' },
  twitter: { card: 'summary_large_image' },
  formatDetection: { telephone: false, email: false, address: false },
  // Search Console / Bing Webmaster ownership checks. The Google code is built in; an env value overrides it.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || GOOGLE_SITE_VERIFICATION,
    other: process.env.BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.BING_SITE_VERIFICATION } : undefined,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-IN" className={`${jakarta.variable} ${inter.variable} ${fraunces.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
