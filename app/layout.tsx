import type {Metadata} from 'next';
import { Space_Grotesk, JetBrains_Mono } from 'next/font/google';
import './globals.css'; // Global styles

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['300', '400', '500', '600', '700'],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['300', '400', '500', '700'],
});

export const metadata: Metadata = {
  title: 'REDLINE // Luxury Mustang Showcase',
  description: 'An interactive 3D digital experience presenting the ultimate high-performance muscle car. Configured for true design excellence.',
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body suppressHydrationWarning className="bg-neutral-980 text-neutral-100 overflow-x-hidden font-sans select-none antialiased">
        {children}
      </body>
    </html>
  );
}

