'use client';
import { motion } from 'framer-motion';
import { useAuthStore, useUIStore, useLiveSessionStore } from '@/store';
import { socialApi } from '@/lib/api';
import styles from './Sidebar.module.css';

const NAV_ITEMS = [
  { id: 'live',     label: 'Live',      icon: '◉' },
  { id: 'products', label: 'Productos', icon: '📦' },
  { id: 'claims',   label: 'Claims',    icon: '🏆' },
  { id: 'settings', label: 'Ajustes',   icon: '⚙' },
] as const;

export function Sidebar() {
  const { vendor, clearAuth } = useAuthStore();
  const { activeView, setView, sidebarOpen } = useUIStore();
  const { isLive, socialSession } = useLiveSessionStore();

  const handleLogout = async () => {
    try { await socialApi.stop(); } catch {}
    clearAuth();
  };

  return (
    <motion.aside
      className={styles.sidebar}
      initial={false}
      animate={{ width: sidebarOpen ? 220 : 64 }}
      transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
    >
      {/* Logo */}
      <div className={styles.logo}>
        <div className={styles.logoMark}>
          <span className={styles.logoStar}>✦</span>
        </div>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={styles.logoText}
          >
            <span className={styles.logoMain}>AD ASTRA</span>
            <span className={styles.logoSub}>LIVE</span>
          </motion.div>
        )}
      </div>

      {/* Live Indicator */}
      {isLive && (
        <div className={styles.liveIndicator}>
          <span className={styles.liveDot} />
          {sidebarOpen && <span className={styles.liveLabel}>EN DIRECTO</span>}
        </div>
      )}

      {/* Social Status */}
      {sidebarOpen && (
        <div className={`${styles.socialStatus} ${styles[`social_${socialSession.status}`]}`}>
          <span className={styles.socialDot} />
          <span className={styles.socialLabel}>
            {socialSession.status === 'connected' ? 'Chat Activo' :
             socialSession.status === 'reconnecting' ? `Reconectando (${socialSession.retryAttempt})` :
             socialSession.status === 'connecting' ? 'Conectando...' :
             'Chat Inactivo'}
          </span>
        </div>
      )}

      <hr className={styles.divider} />

      {/* Navigation */}
      <nav className={styles.nav}>
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            className={`${styles.navItem} ${activeView === item.id ? styles.active : ''}`}
            onClick={() => setView(item.id)}
            title={!sidebarOpen ? item.label : undefined}
          >
            <span className={styles.navIcon}>{item.icon}</span>
            {sidebarOpen && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className={styles.navLabel}
              >
                {item.label}
              </motion.span>
            )}
            {activeView === item.id && (
              <motion.div
                className={styles.activeBar}
                layoutId="activeBar"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
          </button>
        ))}
      </nav>

      <div className={styles.spacer} />

      {/* Vendor Info */}
      {sidebarOpen && vendor && (
        <div className={styles.vendorInfo}>
          <div className={styles.vendorAvatar}>
            {vendor.displayName[0].toUpperCase()}
          </div>
          <div className={styles.vendorDetails}>
            <span className={styles.vendorName}>{vendor.displayName}</span>
            <span className={styles.vendorEmail}>{vendor.email}</span>
          </div>
        </div>
      )}

      <button className={styles.logoutBtn} onClick={handleLogout} title="Cerrar sesión">
        <span>↪</span>
        {sidebarOpen && <span>Salir</span>}
      </button>
    </motion.aside>
  );
}
