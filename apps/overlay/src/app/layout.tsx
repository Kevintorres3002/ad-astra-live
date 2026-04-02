export const metadata = {
  title: 'Ad Astra Live — Overlay',
};

export default function OverlayLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{`
          html, body {
            margin: 0;
            padding: 0;
            background: transparent !important;
            overflow: hidden;
            width: 100vw;
            height: 100vh;
          }
          /* OBS chroma key target */
          body { background-color: transparent !important; }
        `}</style>
      </head>
      <body style={{ background: 'transparent', margin: 0, padding: 0 }}>
        {children}
      </body>
    </html>
  );
}
