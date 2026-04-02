'use client';
import './globals.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { useState } from 'react';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { staleTime: 10_000, retry: 1 },
      mutations: { retry: 0 },
    },
  }));

  return (
    <html lang="es">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Ad Astra Live — Dashboard</title>
        <meta name="description" content="Motor de ventas en tiempo real para livestreaming" />
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body>
        <QueryClientProvider client={queryClient}>
          {children}
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: '#0D0D0E',
                color: '#CCCCCC',
                border: '1px solid rgba(197,160,89,0.2)',
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: '13px',
              },
              success: {
                iconTheme: { primary: '#C5A059', secondary: '#050505' },
              },
              error: {
                iconTheme: { primary: '#E05555', secondary: '#050505' },
              },
            }}
          />
        </QueryClientProvider>
      </body>
    </html>
  );
}
