import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Consultant Portal',
  description: 'Consultant portal application',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
