// web/app/layout.tsx
import '../styles/globals.css';
import React from 'react';

export const metadata = { title: 'Fraud Analyst Copilot', description: 'macOS demo' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
  {/* ensure global font-sans and base text sizing are applied via globals.css */}
  <body className="h-screen overflow-hidden">{children}</body>
    </html>
  );
}
