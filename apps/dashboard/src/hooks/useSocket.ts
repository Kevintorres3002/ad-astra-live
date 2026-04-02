'use client';
import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthStore, useLiveSessionStore } from '@/store';
import toast from 'react-hot-toast';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3001';

// ─── Event Constants (mirrors backend) ───────────────────────────────────────
const EVENTS = {
  WINNER_ANNOUNCED:    'winner:announced',
  NEW_CLAIM:           'claim:new',
  CLAIM_STATUS_UPDATED:'claim:status-updated',
  PRODUCT_ACTIVATED:   'product:activated',
  PRODUCT_SOLD_OUT:    'product:sold-out',
  SOCIAL_CONNECTED:    'social:connected',
  SOCIAL_DISCONNECTED: 'social:disconnected',
  SOCIAL_RECONNECTING: 'social:reconnecting',
  METRICS_UPDATE:      'metrics:update',
  JOIN_VENDOR_ROOM:    'join:vendor',
} as const;

let socketInstance: Socket | null = null;

export function useSocket() {
  const { vendor, token } = useAuthStore();
  const {
    setSocialStatus,
    addLiveClaim,
    updateMetrics,
    setLastWinner,
    setActiveProduct,
  } = useLiveSessionStore();

  const socketRef = useRef<Socket | null>(null);
  const isConnectedRef = useRef(false);

  const connect = useCallback(() => {
    if (!vendor || !token) return;
    if (socketRef.current?.connected) return;

    const socket = io(WS_URL, {
      transports: ['websocket', 'polling'],
      auth: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
    });

    socketRef.current = socket;
    socketInstance = socket;

    // ── Connection lifecycle ────────────────────────────────────────────────
    socket.on('connect', () => {
      isConnectedRef.current = true;
      // Join vendor-specific room
      socket.emit(EVENTS.JOIN_VENDOR_ROOM, { vendorId: vendor.id, token });
      console.log('[Socket] Connected, joined vendor room:', vendor.id);
    });

    socket.on('disconnect', (reason) => {
      isConnectedRef.current = false;
      console.warn('[Socket] Disconnected:', reason);
    });

    socket.on('connect_error', (err) => {
      console.error('[Socket] Connection error:', err.message);
    });

    // ── WINNER ANNOUNCED → Update live session ──────────────────────────────
    socket.on(EVENTS.WINNER_ANNOUNCED, (data: {
      claimId: string;
      handle: string;
      displayName?: string;
      productName: string;
      latencyMs: number;
      timestamp: string;
    }) => {
      setLastWinner({
        handle: data.handle,
        productName: data.productName,
        latencyMs: data.latencyMs,
      });
      // Toast notification
      toast.success(`🏆 ¡@${data.handle} ganó ${data.productName}!`, {
        duration: 4000,
        style: {
          background: '#0D0D0E',
          border: '1px solid rgba(197,160,89,0.4)',
          color: '#C5A059',
          fontWeight: '700',
        },
      });
    });

    // ── NEW CLAIM → Add to live feed ────────────────────────────────────────
    socket.on(EVENTS.NEW_CLAIM, (data) => {
      addLiveClaim({
        claimId: data.claimId,
        handle: data.handle,
        productName: data.productName,
        whatsAppLink: data.whatsAppLink,
        remainingStock: data.remainingStock,
        timestamp: data.timestamp,
      });
      updateMetrics({ totalClaims: undefined }); // Will refetch
    });

    // ── SOCIAL STATUS EVENTS ────────────────────────────────────────────────
    socket.on(EVENTS.SOCIAL_CONNECTED, (data) => {
      setSocialStatus('connected', { platform: data.platform, roomId: data.roomId });
      toast.success(`✅ Chat de ${data.platform} conectado`, { duration: 3000 });
    });

    socket.on(EVENTS.SOCIAL_DISCONNECTED, (data) => {
      setSocialStatus('disconnected');
      toast.error(`⚠️ Chat ${data.platform} desconectado: ${data.reason ?? 'Error'}`, {
        duration: 6000,
        style: {
          background: '#0D0D0E',
          border: '1px solid rgba(224,85,85,0.4)',
          color: '#E05555',
        },
      });
    });

    socket.on(EVENTS.SOCIAL_RECONNECTING, (data) => {
      setSocialStatus('reconnecting', {
        retryAttempt: data.attempt,
        nextRetryMs: data.nextRetryMs,
      });
    });

    // ── PRODUCT EVENTS ──────────────────────────────────────────────────────
    socket.on(EVENTS.PRODUCT_ACTIVATED, (data) => {
      // Refetch product details on activation
    });

    socket.on(EVENTS.PRODUCT_SOLD_OUT, (data) => {
      setActiveProduct(null);
      toast(`📦 ${data.productName} — Sin stock`, {
        icon: '🔴',
        duration: 5000,
      });
    });

    // ── METRICS ─────────────────────────────────────────────────────────────
    socket.on(EVENTS.METRICS_UPDATE, (data) => {
      updateMetrics(data);
    });
  }, [vendor, token]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      socketInstance = null;
    }
  }, []);

  useEffect(() => {
    connect();
    return () => disconnect();
  }, [connect]);

  return {
    socket: socketRef.current,
    isConnected: isConnectedRef.current,
    connect,
    disconnect,
  };
}

// Export singleton for direct use
export { socketInstance };
