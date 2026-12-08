import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Central de artes e etiquetas',
  description: 'Processo MKT-FLX-001-01: criação e alteração de artes, rótulos, etiquetas e serigrafias.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
