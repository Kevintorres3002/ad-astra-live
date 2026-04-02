import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

// ─── Axios Instance ───────────────────────────────────────────────────────────
const api: AxiosInstance = axios.create({
  baseURL: `${API_URL}/api/v1`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

// ─── Auth Interceptor ─────────────────────────────────────────────────────────
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('ad-astra-auth');
    if (stored) {
      try {
        const { state } = JSON.parse(stored);
        if (state?.token) {
          config.headers.Authorization = `Bearer ${state.token}`;
        }
      } catch {}
    }
  }
  return config;
});

// ─── Response Interceptor ─────────────────────────────────────────────────────
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('ad-astra-auth');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  },
);

// ─── API Functions ────────────────────────────────────────────────────────────
export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }).then((r) => r.data),
  register: (data: { email: string; password: string; displayName: string; whatsappNumber: string }) =>
    api.post('/auth/register', data).then((r) => r.data),
  profile: () => api.get('/auth/profile').then((r) => r.data),
  updateSettings: (settings: any) =>
    api.patch('/auth/settings', settings).then((r) => r.data),
};

export const productsApi = {
  list: (status?: string) =>
    api.get('/products', { params: { status } }).then((r) => r.data),
  get: (id: string) => api.get(`/products/${id}`).then((r) => r.data),
  create: (data: any) => api.post('/products', data).then((r) => r.data),
  update: (id: string, data: any) => api.patch(`/products/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/products/${id}`).then((r) => r.data),
  activate: (id: string) => api.post(`/products/${id}/activate`).then((r) => r.data),
  deactivate: (id: string) => api.post(`/products/${id}/deactivate`).then((r) => r.data),
  restock: (id: string, stock: number) =>
    api.post(`/products/${id}/restock`, { stock }).then((r) => r.data),
};

export const claimsApi = {
  list: (filters?: { status?: string; productId?: string }) =>
    api.get('/claims', { params: filters }).then((r) => r.data),
  get: (id: string) => api.get(`/claims/${id}`).then((r) => r.data),
  verify: (id: string) => api.post(`/claims/${id}/verify`).then((r) => r.data),
  metrics: (productId?: string) =>
    api.get('/claims/metrics', { params: { productId } }).then((r) => r.data),
};

export const socialApi = {
  start: (roomId: string, platform?: string) =>
    api.post('/social/session/start', { roomId, platform }).then((r) => r.data),
  stop: () => api.post('/social/session/stop').then((r) => r.data),
  status: () => api.get('/social/session/status').then((r) => r.data),
};

export default api;
