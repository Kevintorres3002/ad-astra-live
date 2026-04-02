'use client';
import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/store';
import toast from 'react-hot-toast';
import styles from './SettingsView.module.css';

export function SettingsView() {
  const { vendor } = useAuthStore();
  const [settings, setSettings] = useState({
    autoReplyTemplate: '@{handle} ¡Felicidades! 🎉 Es tuyo. Gestiona tu compra aquí: {link}',
    claimKeywords: 'mío, mio, lo quiero, quiero, MIOOO',
    minReplyIntervalMs: 3000,
    overlayDurationMs: 5000,
    confettiEnabled: true,
    whatsappMessageTemplate:
      '¡Hola! Quiero comprar el producto "{productName}" que gané en el live de {platform}.\nMi ID de adjudicación es: {claimId}.\nMi usuario es: @{handle}',
  });

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.profile(),
  });

  useEffect(() => {
    if (profile?.settings) {
      const s = profile.settings;
      setSettings({
        autoReplyTemplate: s.autoReplyTemplate ?? settings.autoReplyTemplate,
        claimKeywords: (s.claimKeywords ?? []).join(', '),
        minReplyIntervalMs: s.minReplyIntervalMs ?? 3000,
        overlayDurationMs: s.overlayDurationMs ?? 5000,
        confettiEnabled: s.confettiEnabled ?? true,
        whatsappMessageTemplate: s.whatsappMessageTemplate ?? settings.whatsappMessageTemplate,
      });
    }
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: () =>
      authApi.updateSettings({
        autoReplyTemplate: settings.autoReplyTemplate,
        claimKeywords: settings.claimKeywords.split(',').map((k) => k.trim()).filter(Boolean),
        minReplyIntervalMs: settings.minReplyIntervalMs,
        overlayDurationMs: settings.overlayDurationMs,
        confettiEnabled: settings.confettiEnabled,
        whatsappMessageTemplate: settings.whatsappMessageTemplate,
      }),
    onSuccess: () => toast.success('✅ Configuración guardada'),
    onError: () => toast.error('Error al guardar configuración'),
  });

  const overlayUrl = `${process.env.NEXT_PUBLIC_WS_URL?.replace(':3001', ':3002') ?? 'http://localhost:3002'}/overlay/${vendor?.id}`;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>CONFIGURACIÓN</h1>
        <p className={styles.subtitle}>Personaliza el comportamiento del sistema</p>
      </div>

      <div className={styles.grid}>
        {/* ── Vendor Info ────────────────────────────────────────────────── */}
        <section className={`glass-card ${styles.section}`}>
          <h2 className={styles.sectionTitle}>PERFIL DEL VENDEDOR</h2>
          <div className={styles.infoGrid}>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Nombre</span>
              <span className={styles.infoValue}>{vendor?.displayName}</span>
            </div>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Email</span>
              <span className={styles.infoValue}>{vendor?.email}</span>
            </div>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>WhatsApp</span>
              <span className={styles.infoValue}>{vendor?.whatsappNumber}</span>
            </div>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Vendor ID</span>
              <span className={`${styles.infoValue} mono`} style={{ fontSize: 11, color: 'var(--silver-dim)' }}>
                {vendor?.id}
              </span>
            </div>
          </div>
        </section>

        {/* ── Overlay URL ─────────────────────────────────────────────────── */}
        <section className={`glass-card ${styles.section}`}>
          <h2 className={styles.sectionTitle}>OVERLAY PARA OBS</h2>
          <p className={styles.hint}>
            Añade esta URL como <strong>Browser Source</strong> en OBS Studio.
            Resolución recomendada: 1920×1080. Fondo transparente activado.
          </p>
          <div className={styles.urlBox}>
            <span className={`${styles.urlText} mono`}>{overlayUrl}</span>
            <button
              className="btn-secondary"
              onClick={() => {
                navigator.clipboard.writeText(overlayUrl);
                toast.success('URL copiada');
              }}
              style={{ fontSize: 12, padding: '6px 12px', whiteSpace: 'nowrap' }}
            >
              Copiar
            </button>
          </div>
          <a href={overlayUrl} target="_blank" rel="noopener noreferrer"
            className="btn-secondary" style={{ marginTop: 10, fontSize: 12 }}>
            🖥 Previsualizar Overlay →
          </a>
        </section>

        {/* ── Claim Keywords ──────────────────────────────────────────────── */}
        <section className={`glass-card ${styles.section}`}>
          <h2 className={styles.sectionTitle}>KEYWORDS DE CLAIM</h2>
          <p className={styles.hint}>
            Palabras que activan una adjudicación cuando aparecen en el chat.
            Separadas por coma. No distinguen mayúsculas ni acentos.
          </p>
          <label className="label">Keywords activas</label>
          <input
            className="input"
            value={settings.claimKeywords}
            onChange={(e) => setSettings({ ...settings, claimKeywords: e.target.value })}
            placeholder="mío, mio, lo quiero, quiero"
          />
          <div className={styles.keywordPreview}>
            {settings.claimKeywords.split(',').filter(Boolean).map((kw, i) => (
              <span key={i} className={styles.kwBadge}>{kw.trim()}</span>
            ))}
          </div>
        </section>

        {/* ── Auto-Reply Template ─────────────────────────────────────────── */}
        <section className={`glass-card ${styles.section}`}>
          <h2 className={styles.sectionTitle}>AUTO-REPLY EN CHAT</h2>
          <p className={styles.hint}>
            Mensaje que se envía automáticamente al ganador en el chat.
            Variables: <code>{'{handle}'}</code> <code>{'{link}'}</code>
          </p>
          <label className="label">Plantilla del mensaje</label>
          <textarea
            className={`input ${styles.textarea}`}
            rows={3}
            value={settings.autoReplyTemplate}
            onChange={(e) => setSettings({ ...settings, autoReplyTemplate: e.target.value })}
          />
          <div className={styles.previewBox}>
            <span className={styles.previewLabel}>Preview:</span>
            <span className={styles.previewText}>
              {settings.autoReplyTemplate
                .replace('{handle}', '@usuario')
                .replace('{link}', 'https://wa.me/...')}
            </span>
          </div>
          <div className={styles.intervalRow}>
            <label className="label">Intervalo mínimo entre respuestas (ms)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input
                className="input"
                type="number"
                min="1000"
                max="30000"
                step="500"
                value={settings.minReplyIntervalMs}
                onChange={(e) => setSettings({ ...settings, minReplyIntervalMs: +e.target.value })}
                style={{ width: 120 }}
              />
              <span style={{ fontSize: 12, color: 'var(--silver-dim)' }}>
                {(settings.minReplyIntervalMs / 1000).toFixed(1)}s entre mensajes
              </span>
            </div>
          </div>
        </section>

        {/* ── WhatsApp Template ───────────────────────────────────────────── */}
        <section className={`glass-card ${styles.section}`}>
          <h2 className={styles.sectionTitle}>MENSAJE DE WHATSAPP</h2>
          <p className={styles.hint}>
            Contenido del link de WhatsApp enviado al ganador.
            Variables: <code>{'{productName}'}</code> <code>{'{platform}'}</code>{' '}
            <code>{'{claimId}'}</code> <code>{'{handle}'}</code>
          </p>
          <label className="label">Plantilla del mensaje</label>
          <textarea
            className={`input ${styles.textarea}`}
            rows={5}
            value={settings.whatsappMessageTemplate}
            onChange={(e) => setSettings({ ...settings, whatsappMessageTemplate: e.target.value })}
          />
        </section>

        {/* ── Overlay Settings ────────────────────────────────────────────── */}
        <section className={`glass-card ${styles.section}`}>
          <h2 className={styles.sectionTitle}>OVERLAY Y EFECTOS</h2>

          <div className={styles.toggleRow}>
            <div>
              <span className={styles.toggleLabel}>Confetti dorado</span>
              <p className={styles.hint} style={{ marginTop: 2 }}>
                Animación de confeti al anunciar ganador
              </p>
            </div>
            <button
              className={`${styles.toggle} ${settings.confettiEnabled ? styles.toggleOn : ''}`}
              onClick={() => setSettings({ ...settings, confettiEnabled: !settings.confettiEnabled })}
            >
              <span className={styles.toggleKnob} />
            </button>
          </div>

          <div style={{ marginTop: 16 }}>
            <label className="label">Duración del overlay (ms)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input
                className="input"
                type="number"
                min="2000"
                max="15000"
                step="500"
                value={settings.overlayDurationMs}
                onChange={(e) => setSettings({ ...settings, overlayDurationMs: +e.target.value })}
                style={{ width: 120 }}
              />
              <span style={{ fontSize: 12, color: 'var(--silver-dim)' }}>
                {(settings.overlayDurationMs / 1000).toFixed(1)}s visible
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Save Button */}
      <div className={styles.saveBar}>
        <button
          className="btn-primary"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          style={{ padding: '12px 32px', fontSize: 15 }}
        >
          {saveMutation.isPending ? '⟳ Guardando...' : '✓ GUARDAR CONFIGURACIÓN'}
        </button>
      </div>
    </div>
  );
}
