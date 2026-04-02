'use client';
import { useEffect, useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { io } from 'socket.io-client';
import confetti from 'canvas-confetti';
import { useParams } from 'next/navigation';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3001';

type OverlayState = 'IDLE' | 'WINNER' | 'SOLD_OUT';

interface WinnerData {
  handle: string;
  displayName?: string;
  productName: string;
  claimId: string;
  latencyMs: number;
}

interface ProductData {
  productId: string;
  productName: string;
  stock: number;
}

export default function OverlayPage({ params }: { params: { vendorId: string } }) {
  const { vendorId } = params;
  const [state, setState] = useState<OverlayState>('IDLE');
  const [winner, setWinner] = useState<WinnerData | null>(null);
  const [activeProduct, setActiveProduct] = useState<ProductData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const timerRef = useRef<NodeJS.Timeout>();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // ── Confetti Explosion ───────────────────────────────────────────────────
  const fireConfetti = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const myConfetti = confetti.create(canvas, { resize: true, useWorker: true });

    // Left burst
    myConfetti({
      particleCount: 80,
      angle: 60,
      spread: 55,
      origin: { x: 0, y: 0.7 },
      colors: ['#C5A059', '#9A7A3E', '#E8C980', '#F5E6B8', '#FFFFFF'],
      gravity: 0.8,
      scalar: 1.2,
      drift: 0.5,
    });

    // Right burst
    setTimeout(() => {
      myConfetti({
        particleCount: 80,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.7 },
        colors: ['#C5A059', '#9A7A3E', '#E8C980', '#F5E6B8', '#D4AF37'],
        gravity: 0.8,
        scalar: 1.2,
        drift: -0.5,
      });
    }, 150);

    // Center cascade
    setTimeout(() => {
      myConfetti({
        particleCount: 60,
        spread: 100,
        origin: { x: 0.5, y: 0.4 },
        colors: ['#C5A059', '#FFD700', '#FFFFFF'],
        gravity: 0.6,
        scalar: 0.9,
        startVelocity: 35,
      });
    }, 300);
  }, []);

  // ── Socket.io Connection ─────────────────────────────────────────────────
  useEffect(() => {
    if (!vendorId) return;

    const socket = io(WS_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    socket.on('connect', () => {
      setIsConnected(true);
      socket.emit('join:overlay', { vendorId });
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    // ── WINNER ANNOUNCED → The Main Event ───────────────────────────────
    socket.on('winner:announced', (data: WinnerData) => {
      if (timerRef.current) clearTimeout(timerRef.current);

      setWinner(data);
      setState('WINNER');
      fireConfetti();

      // Auto-return to IDLE after 5s
      timerRef.current = setTimeout(() => {
        setState('IDLE');
        setWinner(null);
      }, 5000);
    });

    // ── PRODUCT ACTIVATED ──────────────────────────────────────────────
    socket.on('product:activated', (data: ProductData) => {
      setActiveProduct(data);
    });

    // ── PRODUCT SOLD OUT ───────────────────────────────────────────────
    socket.on('product:sold-out', (data) => {
      setState('SOLD_OUT');
      setTimeout(() => setState('IDLE'), 3000);
    });

    return () => {
      socket.disconnect();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [vendorId, fireConfetti]);

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      background: 'transparent',
      position: 'relative',
      overflow: 'hidden',
      fontFamily: "'Bebas Neue', sans-serif",
    }}>
      {/* ── Confetti Canvas (transparent background) ─────────────────────── */}
      <canvas
        ref={canvasRef}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      />

      {/* ── Bottom Bar (always visible during live) ──────────────────────── */}
      <AnimatePresence>
        {activeProduct && state === 'IDLE' && (
          <motion.div
            key="idle-bar"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            style={{
              position: 'absolute',
              bottom: 40,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 20,
            }}
          >
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              background: 'rgba(5,5,5,0.85)',
              border: '1px solid rgba(197,160,89,0.4)',
              borderRadius: 14,
              padding: '12px 24px',
              backdropFilter: 'blur(12px)',
              boxShadow: '0 0 40px rgba(197,160,89,0.15), 0 8px 32px rgba(0,0,0,0.8)',
            }}>
              <div style={{
                width: 8, height: 8, borderRadius: '50%',
                background: '#C5A059',
                animation: 'pulse 1.5s infinite',
              }} />
              <span style={{
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: 15,
                color: '#CCCCCC',
                fontWeight: 500,
              }}>
                Escribe{' '}
                <span style={{ color: '#C5A059', fontWeight: 700 }}>MÍO</span>
                {' '}para ganar{' '}
                <span style={{ color: '#FFFFFF', fontWeight: 700 }}>
                  {activeProduct.productName}
                </span>
              </span>
              <div style={{
                background: 'rgba(197,160,89,0.15)',
                border: '1px solid rgba(197,160,89,0.3)',
                borderRadius: 6,
                padding: '2px 10px',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                color: '#C5A059',
              }}>
                {activeProduct.stock} uds
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── WINNER CARD ──────────────────────────────────────────────────── */}
      <AnimatePresence>
        {state === 'WINNER' && winner && (
          <motion.div
            key="winner-card"
            initial={{ opacity: 0, scale: 0.8, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -20 }}
            transition={{
              duration: 0.5,
              ease: [0.34, 1.56, 0.64, 1], // spring bounce
            }}
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              zIndex: 30,
              textAlign: 'center',
            }}
          >
            {/* Glow Backdrop */}
            <div style={{
              position: 'absolute',
              inset: -40,
              background: 'radial-gradient(ellipse at center, rgba(197,160,89,0.25) 0%, transparent 70%)',
              filter: 'blur(20px)',
              zIndex: -1,
            }} />

            {/* Card */}
            <div style={{
              background: 'rgba(5,5,5,0.92)',
              border: '1px solid rgba(197,160,89,0.6)',
              borderRadius: 20,
              padding: '36px 48px',
              backdropFilter: 'blur(20px)',
              boxShadow: '0 0 60px rgba(197,160,89,0.3), 0 20px 60px rgba(0,0,0,0.9), inset 0 1px 0 rgba(197,160,89,0.2)',
              minWidth: 420,
            }}>
              {/* Crown Icon */}
              <motion.div
                initial={{ scale: 0, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.2, duration: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
                style={{ fontSize: 52, marginBottom: 12, display: 'block' }}
              >
                🏆
              </motion.div>

              {/* GANADOR LABEL */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11,
                  color: '#C5A059',
                  letterSpacing: '0.3em',
                  textTransform: 'uppercase',
                  marginBottom: 8,
                }}
              >
                ✦ GANADOR ✦
              </motion.div>

              {/* Handle */}
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.3, duration: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
                style={{
                  fontFamily: "'Bebas Neue', sans-serif",
                  fontSize: 56,
                  color: '#FFFFFF',
                  letterSpacing: '0.04em',
                  lineHeight: 1,
                  marginBottom: 6,
                  textShadow: '0 0 40px rgba(197,160,89,0.6)',
                  background: 'linear-gradient(135deg, #FFFFFF 0%, #C5A059 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                @{winner.handle}
              </motion.div>

              {/* Product Name */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.45 }}
                style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: 15,
                  color: '#888888',
                  marginBottom: 20,
                }}
              >
                Se lleva{' '}
                <span style={{ color: '#CCCCCC', fontWeight: 600 }}>
                  {winner.productName}
                </span>
              </motion.div>

              {/* Gold Divider */}
              <div style={{
                height: 1,
                background: 'linear-gradient(90deg, transparent, rgba(197,160,89,0.5), transparent)',
                marginBottom: 16,
              }} />

              {/* Claim ID + Latency */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 10,
                  color: '#555',
                }}
              >
                <span>ID: {winner.claimId?.slice(0, 8)}...</span>
                <span style={{ color: '#C5A059' }}>{winner.latencyMs}ms</span>
              </motion.div>

              {/* WhatsApp CTA */}
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.55 }}
                style={{
                  marginTop: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: 12,
                  color: '#25D366',
                  background: 'rgba(37,211,102,0.08)',
                  border: '1px solid rgba(37,211,102,0.2)',
                  borderRadius: 8,
                  padding: '8px 16px',
                }}
              >
                <span>📱</span>
                <span>Revisa tu chat — enlace de compra enviado</span>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── SOLD OUT Card ─────────────────────────────────────────────────── */}
      <AnimatePresence>
        {state === 'SOLD_OUT' && (
          <motion.div
            key="sold-out"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'absolute',
              bottom: 40,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 20,
              textAlign: 'center',
            }}
          >
            <div style={{
              background: 'rgba(224,85,85,0.15)',
              border: '1px solid rgba(224,85,85,0.4)',
              borderRadius: 12,
              padding: '12px 28px',
              backdropFilter: 'blur(10px)',
            }}>
              <span style={{
                fontFamily: "'Bebas Neue', sans-serif",
                fontSize: 22,
                color: '#E05555',
                letterSpacing: '0.1em',
              }}>
                🔴 SOLD OUT
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Connection Debug (hidden in production) ───────────────────────── */}
      {process.env.NODE_ENV === 'development' && (
        <div style={{
          position: 'absolute', top: 10, right: 10,
          fontFamily: 'monospace', fontSize: 10,
          color: isConnected ? '#25D366' : '#E05555',
          background: 'rgba(0,0,0,0.7)',
          padding: '4px 8px', borderRadius: 4,
        }}>
          {isConnected ? '● WS' : '○ WS'}
        </div>
      )}

      {/* ── CSS Animations ────────────────────────────────────────────────── */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; }
        body { margin: 0; background: transparent !important; }
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(0.85); }
        }
      `}</style>
    </div>
  );
}
