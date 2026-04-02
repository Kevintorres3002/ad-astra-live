'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLiveSessionStore, useAuthStore } from '@/store';
import { productsApi, socialApi, claimsApi } from '@/lib/api';
import toast from 'react-hot-toast';
import styles from './LiveView.module.css';

export function LiveView() {
  const { vendor } = useAuthStore();
  const {
    isLive, setLive,
    activeProduct, setActiveProduct,
    socialSession, setSocialStatus,
    liveClaims,
    lastWinner,
    metrics,
  } = useLiveSessionStore();

  const [roomId, setRoomId] = useState('');
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const qc = useQueryClient();

  // ── Products List ────────────────────────────────────────────────────────
  const { data: products = [], isLoading: productsLoading } = useQuery({
    queryKey: ['products'],
    queryFn: () => productsApi.list(),
    refetchInterval: isLive ? 5000 : false,
  });

  // ── Live Claims Feed ────────────────────────────────────────────────────
  const { data: recentClaims = [] } = useQuery({
    queryKey: ['claims', 'recent'],
    queryFn: () => claimsApi.list({ status: 'RESERVED' }),
    refetchInterval: isLive ? 3000 : false,
    enabled: isLive,
  });

  // ── Start Session ────────────────────────────────────────────────────────
  const startMutation = useMutation({
    mutationFn: () => socialApi.start(roomId),
    onSuccess: (data) => {
      setLive(true, data.sessionId);
      setSocialStatus('connecting');
      toast.success('Sesión iniciada. Conectando al chat...');
    },
    onError: (e: any) => toast.error(e.response?.data?.message ?? 'Error al iniciar sesión'),
  });

  // ── Stop Session ─────────────────────────────────────────────────────────
  const stopMutation = useMutation({
    mutationFn: () => socialApi.stop(),
    onSuccess: () => {
      setLive(false);
      setActiveProduct(null);
      setSocialStatus('disconnected');
      qc.invalidateQueries({ queryKey: ['products'] });
      toast('Sesión finalizada');
    },
  });

  // ── Activate Product ─────────────────────────────────────────────────────
  const activateMutation = useMutation({
    mutationFn: (productId: string) => productsApi.activate(productId),
    onSuccess: (data) => {
      setActiveProduct(data);
      qc.invalidateQueries({ queryKey: ['products'] });
      toast.success(`✨ "${data.name}" activado en el live`);
      setActivatingId(null);
    },
    onError: (e: any) => {
      toast.error(e.response?.data?.message ?? 'Error al activar producto');
      setActivatingId(null);
    },
  });

  // ── Deactivate Product ───────────────────────────────────────────────────
  const deactivateMutation = useMutation({
    mutationFn: (productId: string) => productsApi.deactivate(productId),
    onSuccess: () => {
      setActiveProduct(null);
      qc.invalidateQueries({ queryKey: ['products'] });
      toast('Producto desactivado');
    },
  });

  const availableProducts = products.filter(
    (p: any) => p.status !== 'SOLD_OUT' && p.availableStock > 0,
  );

  return (
    <div className={styles.container}>
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>CONTROL DE LIVE</h1>
          <p className={styles.subtitle}>Motor de ventas en tiempo real</p>
        </div>
        {/* Overlay Link */}
        <a
          href={`${process.env.NEXT_PUBLIC_WS_URL?.replace('3001', '3002') ?? 'http://localhost:3002'}/overlay/${vendor?.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary"
        >
          🖥 Abrir Overlay
        </a>
      </div>

      {/* ── Metrics Bar ─────────────────────────────────────────────────── */}
      <div className={styles.metricsBar}>
        <MetricCard label="Claims Totales" value={recentClaims.length} />
        <MetricCard label="Latencia Media" value={`~${metrics.avgLatencyMs}ms`} highlight={metrics.avgLatencyMs < 150} />
        <MetricCard label="Stock Activo" value={activeProduct?.availableStock ?? '—'} />
        <MetricCard label="Chat" value={socialSession.status === 'connected' ? 'ONLINE' : 'OFFLINE'} highlight={socialSession.status === 'connected'} />
      </div>

      <div className={styles.grid}>
        {/* ── LEFT: Session Control ──────────────────────────────────────── */}
        <div className={styles.column}>
          {/* Session Start/Stop */}
          <div className="glass-card" style={{ padding: 24 }}>
            <h2 className={styles.sectionTitle}>SESIÓN DE LIVE</h2>

            {!isLive ? (
              <div className={styles.startForm}>
                <div>
                  <label className="label">Handle de TikTok / Room ID</label>
                  <input
                    className="input"
                    placeholder="@usuario o ID del live"
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value)}
                  />
                </div>
                <button
                  className="btn-primary"
                  onClick={() => startMutation.mutate()}
                  disabled={!roomId.trim() || startMutation.isPending}
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  {startMutation.isPending ? '⟳ Conectando...' : '◉ INICIAR LIVE'}
                </button>
              </div>
            ) : (
              <div className={styles.liveActive}>
                <div className={styles.liveHeader}>
                  <div className={styles.livePulse} />
                  <span className={styles.liveText}>EN DIRECTO</span>
                  <span className={styles.liveRoom}>{roomId}</span>
                </div>
                {/* Social Connection Banner */}
                <div className={`status-banner ${
                  socialSession.status === 'connected' ? 'connected' :
                  socialSession.status === 'reconnecting' ? 'reconnecting' : 'disconnected'
                }`}>
                  <span>
                    {socialSession.status === 'connected' && '✅ Chat conectado y escuchando'}
                    {socialSession.status === 'disconnected' && '⚠️ Chat desconectado — revisar conexión'}
                    {socialSession.status === 'reconnecting' && `🔄 Reconectando... Intento ${socialSession.retryAttempt}`}
                    {socialSession.status === 'connecting' && '⟳ Conectando al chat...'}
                  </span>
                </div>
                <button
                  className="btn-danger"
                  onClick={() => stopMutation.mutate()}
                  disabled={stopMutation.isPending}
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  ⬛ FINALIZAR LIVE
                </button>
              </div>
            )}
          </div>

          {/* ── Active Product Panel ──────────────────────────────────────── */}
          <AnimatePresence>
            {activeProduct && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className={styles.activeProductCard}
              >
                <div className={styles.activeProductHeader}>
                  <div>
                    <span className={styles.activeProductLabel}>PRODUCTO ACTIVO</span>
                    <h3 className={styles.activeProductName}>{activeProduct.name}</h3>
                  </div>
                  <button
                    className="btn-secondary"
                    onClick={() => deactivateMutation.mutate(activeProduct.id)}
                  >
                    Pausar
                  </button>
                </div>
                <div className={styles.activeProductStats}>
                  <div className={styles.stat}>
                    <span className={styles.statLabel}>Precio</span>
                    <span className={styles.statValue}>€{activeProduct.price}</span>
                  </div>
                  <div className={styles.stat}>
                    <span className={styles.statLabel}>Stock</span>
                    <span className={`${styles.statValue} gold`}>{activeProduct.availableStock}</span>
                  </div>
                  <div className={styles.stat}>
                    <span className={styles.statLabel}>Keywords</span>
                    <span className={styles.statValue} style={{ fontSize: 11 }}>
                      {activeProduct.keywords.join(', ')}
                    </span>
                  </div>
                </div>
                {/* Stock bar */}
                <div className={styles.stockBar}>
                  <div
                    className={styles.stockBarFill}
                    style={{
                      width: `${(activeProduct.availableStock / activeProduct.totalStock) * 100}%`,
                    }}
                  />
                </div>
                <span className={styles.stockBarLabel}>
                  {activeProduct.availableStock} / {activeProduct.totalStock} disponibles
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Last Winner Flash ──────────────────────────────────────────── */}
          <AnimatePresence>
            {lastWinner && (
              <motion.div
                key={lastWinner.handle + lastWinner.productName}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className={styles.winnerFlash}
              >
                <span className={styles.winnerCrown}>🏆</span>
                <div>
                  <p className={styles.winnerHandle}>@{lastWinner.handle}</p>
                  <p className={styles.winnerProduct}>{lastWinner.productName}</p>
                </div>
                <span className={`${styles.winnerLatency} mono`}>{lastWinner.latencyMs}ms</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── RIGHT COLUMN ─────────────────────────────────────────────── */}
        <div className={styles.column}>
          {/* Product selector */}
          <div className="glass-card" style={{ padding: 24 }}>
            <h2 className={styles.sectionTitle}>
              SELECCIONAR PRODUCTO
              <span className={styles.badge}>{availableProducts.length} disponibles</span>
            </h2>

            {productsLoading ? (
              <div className={styles.skeletonList}>
                {[...Array(3)].map((_, i) => (
                  <div key={i} className={`skeleton ${styles.skeletonItem}`} />
                ))}
              </div>
            ) : availableProducts.length === 0 ? (
              <div className={styles.empty}>
                <span>📦</span>
                <p>No hay productos disponibles</p>
                <button className="btn-secondary" onClick={() => {}}>
                  + Crear producto
                </button>
              </div>
            ) : (
              <div className={styles.productList}>
                {availableProducts.map((product: any) => (
                  <motion.div
                    key={product.id}
                    layout
                    className={`${styles.productRow} ${
                      activeProduct?.id === product.id ? styles.productRowActive : ''
                    }`}
                  >
                    <div className={styles.productInfo}>
                      <span className={styles.productName}>{product.name}</span>
                      <div className={styles.productMeta}>
                        <span className={styles.productPrice}>€{product.price}</span>
                        <span className={styles.productStock}>
                          {product.availableStock} uds
                        </span>
                        {product.status === 'LIVE_ACTIVE' && (
                          <span className="badge badge-live">LIVE</span>
                        )}
                      </div>
                    </div>
                    {activeProduct?.id === product.id ? (
                      <button
                        className="btn-secondary"
                        onClick={() => deactivateMutation.mutate(product.id)}
                        style={{ fontSize: 12 }}
                      >
                        Pausar
                      </button>
                    ) : (
                      <button
                        className="btn-primary"
                        disabled={!isLive || activatingId === product.id}
                        onClick={() => {
                          setActivatingId(product.id);
                          activateMutation.mutate(product.id);
                        }}
                        style={{ fontSize: 12, padding: '7px 14px' }}
                      >
                        {activatingId === product.id ? '⟳' : '▶ ACTIVAR'}
                      </button>
                    )}
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          {/* ── Live Claims Feed ──────────────────────────────────────────── */}
          <div className="glass-card" style={{ padding: 24, flex: 1 }}>
            <h2 className={styles.sectionTitle}>
              ADJUDICACIONES EN VIVO
              {isLive && <span className="badge badge-live" style={{ marginLeft: 8 }}>LIVE</span>}
            </h2>
            <div className={styles.claimsFeed}>
              <AnimatePresence initial={false}>
                {liveClaims.length === 0 ? (
                  <div className={styles.emptyFeed}>
                    <span style={{ fontSize: 24 }}>💬</span>
                    <p>Esperando claims...</p>
                  </div>
                ) : (
                  liveClaims.map((claim) => (
                    <motion.div
                      key={claim.claimId}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      className={styles.claimRow}
                    >
                      <div className={styles.claimHandle}>@{claim.handle}</div>
                      <div className={styles.claimProduct}>{claim.productName}</div>
                      <div className={styles.claimActions}>
                        <a
                          href={claim.whatsAppLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.waBtn}
                        >
                          WhatsApp
                        </a>
                        <span className={`${styles.claimTime} mono`}>
                          {new Date(claim.timestamp).toLocaleTimeString('es-ES', {
                            hour: '2-digit', minute: '2-digit', second: '2-digit'
                          })}
                        </span>
                      </div>
                    </motion.div>
                  ))
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, highlight = false }: {
  label: string; value: string | number; highlight?: boolean;
}) {
  return (
    <div className={styles.metricCard}>
      <span className={styles.metricLabel}>{label}</span>
      <span className={`${styles.metricValue} ${highlight ? 'gold' : ''} mono`}>{value}</span>
    </div>
  );
}
