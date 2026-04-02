'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { claimsApi } from '@/lib/api';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import styles from './ClaimsView.module.css';

const STATUS_LABELS: Record<string, string> = {
  RESERVED: 'RESERVADO',
  PAYMENT_LINK_SENT: 'LINK ENVIADO',
  VERIFIED: 'VERIFICADO',
  EXPIRED: 'EXPIRADO',
  CANCELLED: 'CANCELADO',
};

const STATUS_CLASS: Record<string, string> = {
  RESERVED: 'badge-reserved',
  PAYMENT_LINK_SENT: 'badge-live',
  VERIFIED: 'badge-verified',
  EXPIRED: 'badge-idle',
  CANCELLED: 'badge-soldout',
};

export function ClaimsView() {
  const [filter, setFilter] = useState<string>('ALL');
  const [searchId, setSearchId] = useState('');
  const qc = useQueryClient();

  const { data: claims = [], isLoading } = useQuery({
    queryKey: ['claims', filter],
    queryFn: () => claimsApi.list({ status: filter === 'ALL' ? undefined : filter }),
    refetchInterval: 5000,
  });

  const { data: metrics } = useQuery({
    queryKey: ['claims-metrics'],
    queryFn: () => claimsApi.metrics(),
  });

  const verifyMutation = useMutation({
    mutationFn: (claimId: string) => claimsApi.verify(claimId),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['claims'] });
      qc.invalidateQueries({ queryKey: ['claims-metrics'] });
      toast.success('✅ Claim verificado — Link enviado');
    },
    onError: (e: any) => toast.error(e.response?.data?.message ?? 'Error al verificar'),
  });

  const filtered = searchId
    ? claims.filter((c: any) => c.id.toLowerCase().includes(searchId.toLowerCase()))
    : claims;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>ADJUDICACIONES</h1>
          <p className={styles.subtitle}>Gestión y verificación de claims</p>
        </div>
      </div>

      {/* Metrics */}
      {metrics && (
        <div className={styles.statsBar}>
          <div className={styles.stat}>
            <span className={styles.statValue}>{metrics.totalClaims}</span>
            <span className={styles.statLabel}>Total Claims</span>
          </div>
          <div className={styles.stat}>
            <span className={`${styles.statValue} gold`}>{metrics.successClaims}</span>
            <span className={styles.statLabel}>Exitosos</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statValue}>{metrics.conversionRate?.toFixed(1)}%</span>
            <span className={styles.statLabel}>Conversión</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statValue}>{metrics.products?.length}</span>
            <span className={styles.statLabel}>Productos</span>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className={styles.filters}>
        <div className={styles.filterTabs}>
          {['ALL', 'RESERVED', 'PAYMENT_LINK_SENT', 'VERIFIED'].map((s) => (
            <button
              key={s}
              className={`${styles.filterTab} ${filter === s ? styles.filterTabActive : ''}`}
              onClick={() => setFilter(s)}
            >
              {s === 'ALL' ? 'TODOS' : STATUS_LABELS[s]}
            </button>
          ))}
        </div>
        <input
          className={`input ${styles.searchInput}`}
          placeholder="Buscar por ID de claim..."
          value={searchId}
          onChange={(e) => setSearchId(e.target.value)}
        />
      </div>

      {/* Claims Table */}
      <div className="glass-card" style={{ overflow: 'hidden' }}>
        {isLoading ? (
          <div className={styles.loadingState}>
            <div className={`animate-spin ${styles.spinner}`}>⟳</div>
            <span>Cargando adjudicaciones...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className={styles.emptyState}>
            <span>🏆</span>
            <p>No hay adjudicaciones</p>
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>ID CLAIM</th>
                  <th>USUARIO</th>
                  <th>PRODUCTO</th>
                  <th>ESTADO</th>
                  <th>FECHA</th>
                  <th>ACCIONES</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {filtered.map((claim: any) => (
                    <motion.tr
                      key={claim.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className={styles.tableRow}
                    >
                      <td>
                        <span className={`${styles.claimId} mono`}>
                          {claim.id.slice(0, 8)}...
                        </span>
                      </td>
                      <td>
                        <div className={styles.userCell}>
                          <span className={styles.userHandle}>@{claim.socialUser?.handle}</span>
                          <span className={styles.userPlatform}>{claim.platform}</span>
                        </div>
                      </td>
                      <td>
                        <div className={styles.productCell}>
                          <span>{claim.product?.name}</span>
                          <span className={`${styles.productPrice} mono`}>
                            €{claim.product?.price}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${STATUS_CLASS[claim.status] ?? 'badge-idle'}`}>
                          {STATUS_LABELS[claim.status] ?? claim.status}
                        </span>
                      </td>
                      <td>
                        <span className={`${styles.dateCell} mono`}>
                          {format(new Date(claim.claimedAt), 'dd MMM HH:mm:ss', { locale: es })}
                        </span>
                      </td>
                      <td>
                        <div className={styles.actions}>
                          {claim.whatsAppLink && (
                            <a
                              href={claim.whatsAppLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.waBtn}
                            >
                              WhatsApp
                            </a>
                          )}
                          {claim.status === 'RESERVED' && (
                            <button
                              className={styles.verifyBtn}
                              onClick={() => verifyMutation.mutate(claim.id)}
                              disabled={verifyMutation.isPending}
                            >
                              Verificar
                            </button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
