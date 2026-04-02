# ✦ AD ASTRA LIVE — AUTO-CLAIM v1.0

> Motor de comercio en tiempo real que convierte lives de TikTok en una máquina de ventas automatizada, con **garantía cero de doble venta**.

---

## Arquitectura del Sistema

```
┌─────────────────────────────────────────────────────────────────┐
│                     AD ASTRA LIVE v1.0                          │
├─────────────────┬───────────────────┬───────────────────────────┤
│   Dashboard     │    Backend Core    │      Overlay (OBS)        │
│   Next.js 14    │    NestJS v10      │      Next.js 14           │
│   Puerto: 3000  │    Puerto: 3001    │      Puerto: 3002         │
└────────┬────────┴────────┬──────────┴──────────────────────────┘
         │                 │ Socket.io
         │    ┌────────────┴────────────┐
         │    │    Redis (State Lock)    │
         │    │    PostgreSQL (Storage)  │
         └────┤    Social Engine         │
              │    (TikTok Connector)    │
              └─────────────────────────┘
```

### El Algoritmo Anti-Doble-Venta

```
100 usuarios escriben "MÍO" en 1 segundo
        │
        ▼
   Redis SETNX (atómico)
   ─────────────────────
   1 hilo GANA el lock   │   99 hilos PIERDEN → "Lo sentimos"
        │
        ▼
   PostgreSQL Transaction (SERIALIZABLE)
   SELECT ... FOR UPDATE (bloqueo a nivel de fila)
        │
        ▼
   Verificar stock → Crear Claim → Decrementar stock
        │
        ▼
   COMMIT → Liberar lock Redis
        │
        ▼
   Emitir evento Socket.io (< 150ms)
   Overlay: Confetti + Nombre ganador
   Dashboard: Nueva adjudicación
   Chat TikTok: Auto-reply con link WhatsApp
```

---

## Stack Tecnológico

| Capa | Tecnología | Por qué |
|------|-----------|---------|
| Backend | NestJS 10 + TypeScript | Modular, tipado, escalable |
| Base de datos | PostgreSQL 16 | Transacciones SERIALIZABLE |
| Cache/Lock | Redis 7 | SETNX atómico en memoria |
| ORM | Prisma | Tipos TS perfectos + migraciones |
| Real-time | Socket.io + Redis Adapter | Escalado horizontal |
| Dashboard | Next.js 14 App Router | SSR + Client Components |
| Overlay | Next.js 14 | Transparent para OBS |
| Estado | Zustand | Ligero, sin boilerplate |
| Animaciones | Framer Motion | Fluidas, 60fps |
| Confetti | canvas-confetti | GPU-accelerated |
| Social | tiktok-live-connector | Escucha en tiempo real |

---

## Instalación y Setup

### Prerequisitos
- Node.js 20+
- Docker & Docker Compose
- npm 10+

### 1. Clonar y configurar

```bash
git clone https://github.com/tu-usuario/ad-astra-live.git
cd ad-astra-live

# Copiar configuración de entorno
cp .env.example .env
# Editar .env con tus valores (especialmente JWT_SECRET)
```

### 2. Levantar infraestructura

```bash
# PostgreSQL + Redis
docker-compose up -d postgres redis

# Verificar que están sanos
docker-compose ps
```

### 3. Instalar dependencias

```bash
npm install
```

### 4. Base de datos

```bash
# Generar cliente Prisma
npm run db:generate

# Crear tablas (primera vez)
cd apps/backend && npx prisma migrate dev --name init

# Seed con datos de prueba (opcional)
npm run db:seed
```

### 5. Desarrollo (todos los servicios)

```bash
npm run dev
```

Esto levanta:
- **Backend API + WebSocket**: http://localhost:3001
- **Dashboard**: http://localhost:3000
- **Overlay**: http://localhost:3002

---

## Guía de Uso

### Configurar OBS

1. En OBS, añadir fuente → **Browser Source**
2. URL: `http://localhost:3002/overlay/[TU_VENDOR_ID]`
3. Width: `1920` | Height: `1080`
4. ✅ Marcar "Shutdown source when not visible"
5. Background color: `#00000000` (transparente)

### Flujo de un Live

1. **Accede al Dashboard** → `http://localhost:3000`
2. **Regístrate** con email, contraseña y número de WhatsApp
3. **Crea productos** con stock y keywords personalizables
4. **Inicia sesión live** → escribe el handle/room de TikTok
5. **Activa un producto** → el overlay y el chat comienzan a escuchar
6. Los usuarios escriben "MÍO" → sistema adjudica automáticamente
7. **Verifica claims** → abre WhatsApp desde el dashboard

---

## Estructura del Proyecto

```
ad-astra-live/
├── apps/
│   ├── backend/                  # NestJS API
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── auth/         # JWT auth
│   │   │   │   ├── products/     # CRUD + activación live
│   │   │   │   ├── claims/       # ⚡ Motor de adjudicación
│   │   │   │   ├── social/       # 📡 TikTok connector
│   │   │   │   └── gateway/      # 🔌 WebSocket hub
│   │   │   └── common/
│   │   │       ├── prisma/       # DB service
│   │   │       └── redis/        # 🔒 Atomic locking
│   │   └── prisma/
│   │       └── schema.prisma     # Data model
│   ├── dashboard/                # Next.js Dashboard
│   │   └── src/
│   │       ├── app/              # App Router pages
│   │       ├── components/
│   │       │   └── views/        # LiveView, ClaimsView, etc.
│   │       ├── hooks/            # useSocket, useProducts...
│   │       ├── lib/              # API client
│   │       └── store/            # Zustand stores
│   └── overlay/                  # Next.js OBS Overlay
│       └── src/
│           └── app/overlay/[vendorId]/
│               └── page.tsx      # 🎉 Confetti + Winner card
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## API Reference

### Autenticación
```
POST /api/v1/auth/register   — Registrar vendedor
POST /api/v1/auth/login      — Login → JWT
GET  /api/v1/auth/profile    — Perfil actual
```

### Productos
```
GET    /api/v1/products           — Listar productos
POST   /api/v1/products           — Crear producto
PATCH  /api/v1/products/:id       — Actualizar
DELETE /api/v1/products/:id       — Eliminar
POST   /api/v1/products/:id/activate   — ▶ Activar en live
POST   /api/v1/products/:id/deactivate — ⏸ Desactivar
POST   /api/v1/products/:id/restock    — Reponer stock
```

### Claims
```
GET  /api/v1/claims              — Listar (filtros: status, productId)
POST /api/v1/claims/:id/verify   — Verificar y marcar como enviado
GET  /api/v1/claims/metrics      — Métricas agregadas
```

### Social Engine
```
POST /api/v1/social/session/start  — Conectar a TikTok Live
POST /api/v1/social/session/stop   — Desconectar
GET  /api/v1/social/session/status — Estado actual
```

### WebSocket Events

| Evento | Dirección | Descripción |
|--------|-----------|-------------|
| `join:vendor` | Client → Server | Unirse a sala del vendedor |
| `join:overlay` | Client → Server | Unirse a sala del overlay |
| `winner:announced` | Server → Client | Ganador detectado (< 150ms) |
| `claim:new` | Server → Client | Nueva adjudicación |
| `product:activated` | Server → Client | Producto en live |
| `social:connected` | Server → Client | Chat TikTok conectado |
| `social:disconnected` | Server → Client | Chat caído |
| `social:reconnecting` | Server → Client | Reintentando conexión |

---

## Variables de Entorno

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host:5432/db` |
| `REDIS_URL` | Redis connection string | `redis://localhost:6379` |
| `JWT_SECRET` | Secreto JWT (mín. 32 chars) | `openssl rand -base64 64` |
| `JWT_EXPIRES_IN` | Expiración del token | `7d` |
| `PORT` | Puerto del backend | `3001` |
| `CORS_ORIGIN` | Orígenes permitidos (CSV) | `http://localhost:3000` |
| `NEXT_PUBLIC_API_URL` | URL del API para el frontend | `http://localhost:3001` |
| `NEXT_PUBLIC_WS_URL` | URL del WebSocket | `http://localhost:3001` |

---

## Decisiones Técnicas

### ¿Por qué dual-locking (Redis + PostgreSQL)?

Redis SETNX actúa como **gate de primer nivel**: rechaza el 99% de los claims duplicados en microsegundos, sin tocar la base de datos. Solo el claim que gana el lock llega a PostgreSQL.

PostgreSQL con `SELECT FOR UPDATE` + aislamiento `SERIALIZABLE` actúa como **segunda garantía**: incluso si dos procesos de backend en distintas máquinas ganan el lock casi simultáneamente (race condition), la transacción SQL garantiza que solo uno modifica el stock.

**Resultado:** Tolerante a fallos de Redis, tolerante a escalado horizontal, cero dobles ventas.

### ¿Por qué Lua scripts para liberar el lock?

El check-and-delete debe ser atómico. Con un Lua script en Redis, la verificación del token y el borrado ocurren en una sola operación atómica. Esto evita el escenario donde el TTL expira entre el GET y el DEL, lo que podría liberar el lock de otro proceso.

### ¿Por qué tiktok-live-connector?

- Librería open-source más activa y mantenida para conexión a TikTok Live
- Soporta reconexión, multi-plataforma y envío de mensajes
- La capa de Social Engine está abstraída con un patrón Adaptador: cambiar de librería requiere modificar solo `social-engine.service.ts`

---

## Roadmap

### v1.1 (Próximo)
- [ ] Modo manual: el vendedor elige ganador desde el dashboard
- [ ] Pool de cuentas para auto-reply (anti-shadowban)
- [ ] Dashboard analytics con gráficas históricas

### v2.0
- [ ] Soporte Instagram Live
- [ ] API oficial de TikTok (cuando esté disponible)
- [ ] Multi-vendedor SaaS con planes

---

## Licencia

Confidencial — Ad Astra Live © 2024. Todos los derechos reservados.
