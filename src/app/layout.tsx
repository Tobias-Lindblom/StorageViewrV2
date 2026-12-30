import type { Metadata } from 'next';
import '@/design-system/styles.css';

export const metadata: Metadata = {
  title: 'StorageViewr',
  description: 'Inventering och lagerarbete',
  icons: '/brand/app-icon.svg',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="sv" suppressHydrationWarning><body>{children}</body></html>;
}
