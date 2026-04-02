import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding Ad Astra database...');

  // ── Demo Vendor ───────────────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('demo1234', 12);

  const vendor = await prisma.vendor.upsert({
    where: { email: 'demo@adastra.live' },
    update: {},
    create: {
      email: 'demo@adastra.live',
      passwordHash,
      displayName: 'Demo Vendor',
      whatsappNumber: '+34612345678',
      tiktokHandle: '@demovendor',
      settings: {
        create: {
          claimKeywords: ['mío', 'mio', 'lo quiero', 'quiero', 'MIOOO', 'QUIERO'],
          autoReplyTemplate: '@{handle} ¡Felicidades! 🎉 Es tuyo. Gestiona tu compra aquí: {link}',
          minReplyIntervalMs: 3000,
          overlayDurationMs: 5000,
          confettiEnabled: true,
        },
      },
    },
  });

  console.log(`✅ Vendor created: ${vendor.email}`);

  // ── Demo Products ─────────────────────────────────────────────────────────
  const products = [
    {
      name: 'Nike Air Jordan 1 Retro High OG',
      description: 'Talla 42. Colorway: Chicago. DS (deadstock).',
      price: 280,
      stock: 1,
      keywords: ['mío', 'mio', 'lo quiero', 'quiero'],
      sku: 'AJ1-CHI-42',
    },
    {
      name: 'Palace Tri-Ferg Logo Hoodie',
      description: 'Talla M. Color: Navy. Temporada FW23.',
      price: 120,
      stock: 2,
      keywords: ['mío', 'mio', 'lo quiero'],
      sku: 'PAL-HOOD-M',
    },
    {
      name: 'Adidas Yeezy Boost 350 V2',
      description: 'Talla 44. Colorway: Zebra. Con caja original.',
      price: 340,
      stock: 1,
      keywords: ['mío', 'mio', 'lo quiero', 'quiero', 'MIOOO'],
      sku: 'YZY-ZEB-44',
    },
    {
      name: 'Supreme Box Logo Tee SS24',
      description: 'Talla L. Color: White. Sin estrenar.',
      price: 95,
      stock: 3,
      keywords: ['mío', 'mio', 'lo quiero'],
      sku: 'SUP-BOX-L',
    },
    {
      name: 'New Balance 550 BB550WT1',
      description: 'Talla 43. White/Green. Últimas unidades.',
      price: 130,
      stock: 2,
      keywords: ['mío', 'mio', 'quiero'],
      sku: 'NB-550-43',
    },
  ];

  for (const p of products) {
    await prisma.product.create({
      data: {
        vendorId: vendor.id,
        name: p.name,
        description: p.description,
        price: p.price,
        totalStock: p.stock,
        availableStock: p.stock,
        keywords: p.keywords,
        sku: p.sku,
        status: 'IDLE',
      },
    });
    console.log(`  📦 Product: ${p.name}`);
  }

  console.log('\n✨ Seed complete!');
  console.log('─────────────────────────────────');
  console.log('  Email:    demo@adastra.live');
  console.log('  Password: demo1234');
  console.log('─────────────────────────────────');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
