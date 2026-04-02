export default function OverlayRoot() {
  return (
    <div style={{
      background: '#050505',
      color: '#C5A059',
      fontFamily: 'monospace',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      flexDirection: 'column',
      gap: 16,
      fontSize: 14,
    }}>
      <div style={{ fontSize: 32 }}>✦</div>
      <div>Ad Astra Live — Overlay Service</div>
      <div style={{ color: '#888', fontSize: 12 }}>
        Accede a: <code>/overlay/[vendorId]</code>
      </div>
    </div>
  );
}
