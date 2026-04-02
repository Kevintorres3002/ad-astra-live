'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useMutation } from '@tanstack/react-query';
import { useAuthStore } from '@/store';
import { authApi } from '@/lib/api';
import toast from 'react-hot-toast';
import styles from './LoginPage.module.css';

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({
    email: '', password: '', displayName: '', whatsappNumber: '',
  });

  const { setAuth } = useAuthStore();

  const loginMutation = useMutation({
    mutationFn: () => authApi.login(form.email, form.password),
    onSuccess: (data) => {
      setAuth(data.accessToken, data.vendor);
      toast.success(`¡Bienvenido, ${data.vendor.displayName}!`);
    },
    onError: (e: any) => toast.error(e.response?.data?.message ?? 'Credenciales inválidas'),
  });

  const registerMutation = useMutation({
    mutationFn: () => authApi.register(form),
    onSuccess: (data) => {
      setAuth(data.accessToken, data.vendor);
      toast.success('¡Cuenta creada! Bienvenido a Ad Astra.');
    },
    onError: (e: any) => toast.error(e.response?.data?.message ?? 'Error al registrarse'),
  });

  const handleSubmit = () => {
    if (mode === 'login') loginMutation.mutate();
    else registerMutation.mutate();
  };

  const isPending = loginMutation.isPending || registerMutation.isPending;

  return (
    <div className={styles.page}>
      {/* Background Particles */}
      <div className={styles.particles}>
        {[...Array(12)].map((_, i) => (
          <div key={i} className={styles.particle} style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${Math.random() * 5}s`,
            animationDuration: `${4 + Math.random() * 4}s`,
          }} />
        ))}
      </div>

      <motion.div
        className={styles.card}
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
      >
        {/* Logo */}
        <div className={styles.logo}>
          <div className={styles.logoIcon}>✦</div>
          <div>
            <div className={styles.logoName}>AD ASTRA LIVE</div>
            <div className={styles.logoTagline}>Motor de ventas en tiempo real</div>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className={styles.tabs}>
          <button
            className={`${styles.tab} ${mode === 'login' ? styles.tabActive : ''}`}
            onClick={() => setMode('login')}
          >
            Entrar
          </button>
          <button
            className={`${styles.tab} ${mode === 'register' ? styles.tabActive : ''}`}
            onClick={() => setMode('register')}
          >
            Registrarse
          </button>
        </div>

        {/* Form */}
        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            initial={{ opacity: 0, x: mode === 'login' ? -10 : 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className={styles.form}
          >
            {mode === 'register' && (
              <>
                <div>
                  <label className="label">Nombre de vendedor</label>
                  <input
                    className="input"
                    placeholder="Tu nombre o marca"
                    value={form.displayName}
                    onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">WhatsApp (con código de país)</label>
                  <input
                    className="input"
                    placeholder="+34 612 345 678"
                    value={form.whatsappNumber}
                    onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                  />
                </div>
              </>
            )}

            <div>
              <label className="label">Email</label>
              <input
                className="input"
                type="email"
                placeholder="tu@email.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              />
            </div>

            <div>
              <label className="label">Contraseña</label>
              <input
                className="input"
                type="password"
                placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : '••••••••'}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              />
            </div>

            <button
              className={`btn-primary ${styles.submitBtn}`}
              onClick={handleSubmit}
              disabled={isPending}
            >
              {isPending
                ? '⟳ Procesando...'
                : mode === 'login' ? '◉ ENTRAR' : '◉ CREAR CUENTA'}
            </button>

            {mode === 'login' && (
              <div className={styles.demoHint}>
                <span>Demo:</span>
                <button
                  className={styles.demoBtn}
                  onClick={() => setForm({ ...form, email: 'demo@adastra.live', password: 'demo1234' })}
                >
                  demo@adastra.live / demo1234
                </button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
