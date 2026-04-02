import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ─── Types ────────────────────────────────────────────────────────────────────

export type Platform = 'TIKTOK' | 'INSTAGRAM';
export type ProductStatus = 'IDLE' | 'LIVE_ACTIVE' | 'SOLD_OUT' | 'PAUSED';
export type ClaimStatus = 'RESERVED' | 'PAYMENT_LINK_SENT' | 'VERIFIED' | 'EXPIRED' | 'CANCELLED';
export type SocialStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface Vendor {
  id: string;
  email: string;
  displayName: string;
  whatsappNumber: string;
}

export interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  totalStock: number;
  availableStock: number;
  status: ProductStatus;
  keywords: string[];
  imageUrl?: string;
  sku?: string;
  createdAt: string;
  _count?: { claims: number };
}

export interface Claim {
  id: string;
  productId: string;
  product: { name: string; price: number };
  socialUser: { handle: string; displayName?: string; platform: Platform };
  status: ClaimStatus;
  whatsAppLink?: string;
  claimedAt: string;
  serverTimestamp: string;
}

export interface LiveClaim {
  claimId: string;
  handle: string;
  productName: string;
  whatsAppLink: string;
  remainingStock: number;
  timestamp: string;
}

export interface SocialSession {
  status: SocialStatus;
  roomId?: string;
  platform?: Platform;
  retryAttempt?: number;
  nextRetryMs?: number;
}

export interface Metrics {
  totalClaims: number;
  successClaims: number;
  avgLatencyMs: number;
  peakClaimsPerSec: number;
}

// ─── Auth Store ───────────────────────────────────────────────────────────────
interface AuthState {
  token: string | null;
  vendor: Vendor | null;
  setAuth: (token: string, vendor: Vendor) => void;
  clearAuth: () => void;
  isAuthenticated: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      vendor: null,
      setAuth: (token, vendor) => set({ token, vendor }),
      clearAuth: () => set({ token: null, vendor: null }),
      isAuthenticated: () => !!get().token && !!get().vendor,
    }),
    { name: 'ad-astra-auth' },
  ),
);

// ─── Live Session Store ───────────────────────────────────────────────────────
interface LiveSessionState {
  isLive: boolean;
  sessionId: string | null;
  activeProduct: Product | null;
  socialSession: SocialSession;
  liveClaims: LiveClaim[];
  metrics: Metrics;
  lastWinner: { handle: string; productName: string; latencyMs: number } | null;

  setLive: (isLive: boolean, sessionId?: string) => void;
  setActiveProduct: (product: Product | null) => void;
  setSocialStatus: (status: SocialStatus, extras?: Partial<SocialSession>) => void;
  addLiveClaim: (claim: LiveClaim) => void;
  updateMetrics: (metrics: Partial<Metrics>) => void;
  setLastWinner: (winner: LiveSessionState['lastWinner']) => void;
  clearSession: () => void;
}

export const useLiveSessionStore = create<LiveSessionState>((set) => ({
  isLive: false,
  sessionId: null,
  activeProduct: null,
  socialSession: { status: 'disconnected' },
  liveClaims: [],
  metrics: { totalClaims: 0, successClaims: 0, avgLatencyMs: 0, peakClaimsPerSec: 0 },
  lastWinner: null,

  setLive: (isLive, sessionId) => set({ isLive, sessionId: sessionId ?? null }),
  setActiveProduct: (activeProduct) => set({ activeProduct }),
  setSocialStatus: (status, extras = {}) =>
    set((s) => ({ socialSession: { ...s.socialSession, status, ...extras } })),
  addLiveClaim: (claim) =>
    set((s) => ({
      liveClaims: [claim, ...s.liveClaims].slice(0, 50), // keep last 50
    })),
  updateMetrics: (metrics) =>
    set((s) => ({ metrics: { ...s.metrics, ...metrics } })),
  setLastWinner: (lastWinner) => set({ lastWinner }),
  clearSession: () =>
    set({
      isLive: false,
      sessionId: null,
      activeProduct: null,
      socialSession: { status: 'disconnected' },
      liveClaims: [],
      lastWinner: null,
    }),
}));

// ─── UI Store ─────────────────────────────────────────────────────────────────
interface UIState {
  sidebarOpen: boolean;
  activeView: 'live' | 'products' | 'claims' | 'settings';
  toggleSidebar: () => void;
  setView: (view: UIState['activeView']) => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarOpen: true,
  activeView: 'live',
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setView: (activeView) => set({ activeView }),
}));
