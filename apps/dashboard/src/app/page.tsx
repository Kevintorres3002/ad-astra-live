'use client';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore, useLiveSessionStore, useUIStore } from '@/store';
import { useSocket } from '@/hooks/useSocket';
import { Sidebar } from '@/components/Sidebar';
import { LiveView } from '@/components/views/LiveView';
import { ProductsView } from '@/components/views/ProductsView';
import { ClaimsView } from '@/components/views/ClaimsView';
import { SettingsView } from '@/components/views/SettingsView';
import { LoginPage } from '@/components/LoginPage';
import styles from './page.module.css';

export default function DashboardPage() {
  const { isAuthenticated } = useAuthStore();
  const { activeView } = useUIStore();
  useSocket(); // Initialize real-time connection

  if (!isAuthenticated()) return <LoginPage />;

  const views: Record<string, React.ReactNode> = {
    live:     <LiveView />,
    products: <ProductsView />,
    claims:   <ClaimsView />,
    settings: <SettingsView />,
  };

  return (
    <div className={styles.layout}>
      <Sidebar />
      <main className={styles.main}>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className={styles.viewWrapper}
          >
            {views[activeView]}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
