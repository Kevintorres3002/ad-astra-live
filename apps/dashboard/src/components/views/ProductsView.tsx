'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { productsApi } from '@/lib/api';
import { Product } from '@/store';
import toast from 'react-hot-toast';
import styles from './ProductsView.module.css';

const STATUS_CONFIG = {
  IDLE:        { label: 'Inactivo',  cls: 'badge-idle' },
  LIVE_ACTIVE: { label: 'En Live',   cls: 'badge-live' },
  SOLD_OUT:    { label: 'Sin Stock', cls: 'badge-soldout' },
  PAUSED:      { label: 'Pausado',   cls: 'badge-idle' },
};

interface ProductFormData {
  name: string;
  description: string;
  price: string;
  stock: string;
  keywords: string;
  sku: string;
  imageUrl: string;
}

const EMPTY_FORM: ProductFormData = {
  name: '', description: '', price: '', stock: '',
  keywords: 'mío, mio, lo quiero', sku: '', imageUrl: '',
};

export function ProductsView() {
  const [showForm, setShowForm] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormData>(EMPTY_FORM);
  const qc = useQueryClient();

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['products'],
    queryFn: () => productsApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => productsApi.create(data),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['products'] });
      toast.success(`✅ "${p.name}" creado`);
      setShowForm(false);
      setForm(EMPTY_FORM);
    },
    onError: (e: any) => toast.error(e.response?.data?.message ?? 'Error al crear producto'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => productsApi.update(id, data),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['products'] });
      toast.success(`✅ "${p.name}" actualizado`);
      setEditProduct(null);
      setShowForm(false);
      setForm(EMPTY_FORM);
    },
    onError: (e: any) => toast.error(e.response?.data?.message ?? 'Error al actualizar'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => productsApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Producto eliminado');
    },
    onError: (e: any) => toast.error(e.response?.data?.message ?? 'Error al eliminar'),
  });

  const restockMutation = useMutation({
    mutationFn: ({ id, stock }: { id: string; stock: number }) => productsApi.restock(id, stock),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['products'] });
      toast.success(`📦 Stock actualizado para "${p.name}"`);
    },
  });

  const handleSubmit = () => {
    if (!form.name.trim() || !form.price || !form.stock) {
      toast.error('Nombre, precio y stock son obligatorios');
      return;
    }
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      price: parseFloat(form.price),
      stock: parseInt(form.stock, 10),
      keywords: form.keywords.split(',').map((k) => k.trim()).filter(Boolean),
      sku: form.sku.trim() || undefined,
      imageUrl: form.imageUrl.trim() || undefined,
    };
    if (editProduct) {
      updateMutation.mutate({ id: editProduct.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const openEdit = (p: Product) => {
    setEditProduct(p);
    setForm({
      name: p.name,
      description: p.description ?? '',
      price: p.price.toString(),
      stock: p.totalStock.toString(),
      keywords: p.keywords.join(', '),
      sku: p.sku ?? '',
      imageUrl: p.imageUrl ?? '',
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditProduct(null);
    setForm(EMPTY_FORM);
  };

  const stats = {
    total: products.length,
    active: products.filter((p: Product) => p.status === 'LIVE_ACTIVE').length,
    soldOut: products.filter((p: Product) => p.status === 'SOLD_OUT').length,
    totalStock: products.reduce((a: number, p: Product) => a + p.availableStock, 0),
  };

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>PRODUCTOS</h1>
          <p className={styles.subtitle}>Catálogo de artículos para livestreaming</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm(true)}>
          + NUEVO PRODUCTO
        </button>
      </div>

      {/* Stats */}
      <div className={styles.statsRow}>
        {[
          { label: 'Total', value: stats.total },
          { label: 'En Live', value: stats.active, gold: true },
          { label: 'Sin Stock', value: stats.soldOut, red: stats.soldOut > 0 },
          { label: 'Stock Total', value: stats.totalStock },
        ].map((s) => (
          <div key={s.label} className={styles.stat}>
            <span className={`${styles.statValue} ${s.gold ? 'gold' : ''} ${s.red ? styles.red : ''}`}>
              {s.value}
            </span>
            <span className={styles.statLabel}>{s.label}</span>
          </div>
        ))}
      </div>

      {/* Product Grid */}
      {isLoading ? (
        <div className={styles.skeletonGrid}>
          {[...Array(6)].map((_, i) => (
            <div key={i} className={`skeleton ${styles.skeletonCard}`} />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className={styles.emptyState}>
          <span>📦</span>
          <h3>Sin productos</h3>
          <p>Crea tu primer producto para empezar a vender en tus lives</p>
          <button className="btn-primary" onClick={() => setShowForm(true)}>
            + Crear primer producto
          </button>
        </div>
      ) : (
        <div className={styles.productGrid}>
          <AnimatePresence>
            {products.map((product: Product, i: number) => (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: i * 0.04 }}
                className={`${styles.productCard} ${product.status === 'LIVE_ACTIVE' ? styles.productCardLive : ''}`}
              >
                {/* Card Header */}
                <div className={styles.cardHeader}>
                  <span className={`badge ${STATUS_CONFIG[product.status]?.cls ?? 'badge-idle'}`}>
                    {STATUS_CONFIG[product.status]?.label}
                  </span>
                  {product.sku && (
                    <span className={styles.sku}>#{product.sku}</span>
                  )}
                </div>

                {/* Product Info */}
                <h3 className={styles.productName}>{product.name}</h3>
                {product.description && (
                  <p className={styles.productDesc}>{product.description}</p>
                )}

                {/* Price + Stock */}
                <div className={styles.priceStock}>
                  <span className={styles.price}>€{product.price.toFixed(2)}</span>
                  <div className={styles.stockInfo}>
                    <span className={`${styles.stockNum} ${product.availableStock === 0 ? styles.stockZero : ''}`}>
                      {product.availableStock}
                    </span>
                    <span className={styles.stockLabel}>/ {product.totalStock} uds</span>
                  </div>
                </div>

                {/* Stock bar */}
                <div className={styles.stockBar}>
                  <div
                    className={styles.stockBarFill}
                    style={{
                      width: `${product.totalStock > 0 ? (product.availableStock / product.totalStock) * 100 : 0}%`,
                      background: product.availableStock === 0
                        ? 'var(--red-alert)'
                        : 'var(--grad-gold)',
                    }}
                  />
                </div>

                {/* Keywords */}
                <div className={styles.keywords}>
                  {product.keywords.slice(0, 4).map((kw) => (
                    <span key={kw} className={styles.keyword}>{kw}</span>
                  ))}
                  {product.keywords.length > 4 && (
                    <span className={styles.keyword}>+{product.keywords.length - 4}</span>
                  )}
                </div>

                {/* Actions */}
                <div className={styles.cardActions}>
                  <button
                    className={styles.editBtn}
                    onClick={() => openEdit(product)}
                    title="Editar"
                  >
                    ✏
                  </button>
                  {product.status === 'SOLD_OUT' && (
                    <button
                      className={styles.restockBtn}
                      onClick={() => restockMutation.mutate({ id: product.id, stock: product.totalStock })}
                      title="Reponer stock"
                    >
                      📦 Reponer
                    </button>
                  )}
                  <button
                    className={styles.deleteBtn}
                    onClick={() => {
                      if (confirm(`¿Eliminar "${product.name}"?`)) {
                        deleteMutation.mutate(product.id);
                      }
                    }}
                    disabled={product.status === 'LIVE_ACTIVE'}
                    title={product.status === 'LIVE_ACTIVE' ? 'Desactiva primero' : 'Eliminar'}
                  >
                    🗑
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Product Form Modal */}
      <AnimatePresence>
        {showForm && (
          <>
            <motion.div
              className={styles.backdrop}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeForm}
            />
            <motion.div
              className={styles.modal}
              initial={{ opacity: 0, scale: 0.96, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 20 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            >
              <div className={styles.modalHeader}>
                <h2 className={styles.modalTitle}>
                  {editProduct ? 'EDITAR PRODUCTO' : 'NUEVO PRODUCTO'}
                </h2>
                <button className={styles.closeBtn} onClick={closeForm}>✕</button>
              </div>

              <div className={styles.formGrid}>
                <div className={styles.formFull}>
                  <label className="label">Nombre del producto *</label>
                  <input
                    className="input"
                    placeholder="Ej: Nike Air Jordan 1 Retro High"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>

                <div className={styles.formFull}>
                  <label className="label">Descripción</label>
                  <textarea
                    className={`input ${styles.textarea}`}
                    placeholder="Talla, colorway, condición..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    rows={2}
                  />
                </div>

                <div>
                  <label className="label">Precio (€) *</label>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>

                <div>
                  <label className="label">Stock *</label>
                  <input
                    className="input"
                    type="number"
                    min="1"
                    placeholder="1"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  />
                </div>

                <div>
                  <label className="label">SKU / Referencia</label>
                  <input
                    className="input"
                    placeholder="AJ1-CHI-42"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  />
                </div>

                <div>
                  <label className="label">URL Imagen</label>
                  <input
                    className="input"
                    placeholder="https://..."
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  />
                </div>

                <div className={styles.formFull}>
                  <label className="label">Keywords de activación (separadas por coma)</label>
                  <input
                    className="input"
                    placeholder="mío, mio, lo quiero, quiero"
                    value={form.keywords}
                    onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                  />
                  <p className={styles.hint}>
                    Los usuarios escribirán estas palabras en el chat para reclamar el producto.
                    Case-insensitive, se normalizan acentos.
                  </p>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button className="btn-secondary" onClick={closeForm}>Cancelar</button>
                <button
                  className="btn-primary"
                  onClick={handleSubmit}
                  disabled={createMutation.isPending || updateMutation.isPending}
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? '⟳ Guardando...'
                    : editProduct ? 'Actualizar' : 'Crear Producto'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
