// web/app/layout.tsx
import '../styles/globals.css';
import React from 'react';

export const metadata = { title: 'Fraud Analyst Copilot', description: 'macOS demo' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      {/* before: className="min-h-screen" */}
      <body className="h-screen overflow-hidden">{children}</body>
    </html>
  );
}
