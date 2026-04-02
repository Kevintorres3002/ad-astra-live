/**
 * Ad Astra Live — Stress Test: Concurrent Claims
 *
 * Simulates 100 users simultaneously claiming the same product.
 * Verifies the dual-locking guarantee: exactly 1 winner, 0 double-sells.
 *
 * Usage:
 *   npx ts-node test/stress-claims.ts
 *
 * Prerequisites:
 *   - Backend running on localhost:3001
 *   - A LIVE_ACTIVE product in the database
 *   - A valid JWT token
 */

const API_URL = 'http://localhost:3001/api/v1';
const CONCURRENT_USERS = 100;

// ─── Replace these with real values ──────────────────────────────────────────
const JWT_TOKEN = 'YOUR_JWT_TOKEN_HERE';
const PRODUCT_ID = 'YOUR_PRODUCT_UUID_HERE';
const PLATFORM_USER_PREFIX = 'stress_user_';

interface ClaimResult {
  userId: string;
  success: boolean;
  claimId?: string;
  latencyMs: number;
  error?: string;
}

async function simulateClaim(userId: string): Promise<ClaimResult> {
  const start = Date.now();
  try {
    // Directly call the internal claim endpoint (or via social engine mock)
    const response = await fetch(`${API_URL}/claims/internal/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${JWT_TOKEN}`,
      },
      body: JSON.stringify({
        productId: PRODUCT_ID,
        platform: 'TIKTOK',
        platformUserId: `${PLATFORM_USER_PREFIX}${userId}`,
        handle: `${PLATFORM_USER_PREFIX}${userId}`,
        rawMessage: 'mío',
      }),
    });

    const data = await response.json();
    return {
      userId,
      success: data.success === true,
      claimId: data.claimId,
      latencyMs: Date.now() - start,
    };
  } catch (error: any) {
    return {
      userId,
      success: false,
      latencyMs: Date.now() - start,
      error: error.message,
    };
  }
}

async function runStressTest() {
  console.log('═══════════════════════════════════════════════════════');
  console.log('  AD ASTRA LIVE — Concurrent Claims Stress Test');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`  Users:   ${CONCURRENT_USERS}`);
  console.log(`  Product: ${PRODUCT_ID}`);
  console.log(`  Target:  Exactly 1 winner, 0 double-sells\n`);

  const startTime = Date.now();

  // Fire ALL claims simultaneously
  const promises = Array.from({ length: CONCURRENT_USERS }, (_, i) =>
    simulateClaim(`${i + 1}`.padStart(3, '0')),
  );

  console.log(`⚡ Firing ${CONCURRENT_USERS} simultaneous claims...`);
  const results = await Promise.allSettled(promises);
  const totalTime = Date.now() - startTime;

  // ── Analyze results ────────────────────────────────────────────────────────
  const claims = results
    .filter((r): r is PromiseFulfilledResult<ClaimResult> => r.status === 'fulfilled')
    .map((r) => r.value);

  const winners = claims.filter((c) => c.success);
  const losers = claims.filter((c) => !c.success);
  const errors = claims.filter((c) => c.error);
  const latencies = claims.map((c) => c.latencyMs);
  const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  const minLatency = Math.min(...latencies);
  const maxLatency = Math.max(...latencies);

  console.log('\n─── RESULTS ───────────────────────────────────────────');
  console.log(`  Total users:    ${CONCURRENT_USERS}`);
  console.log(`  Winners:        ${winners.length} ${winners.length === 1 ? '✅ CORRECT!' : '❌ ERROR!'}`);
  console.log(`  Failed claims:  ${losers.length}`);
  console.log(`  Errors:         ${errors.length}`);
  console.log(`  Total time:     ${totalTime}ms`);
  console.log('');
  console.log(`  Latency avg:    ${avgLatency.toFixed(0)}ms`);
  console.log(`  Latency min:    ${minLatency}ms`);
  console.log(`  Latency max:    ${maxLatency}ms`);
  console.log('');

  if (winners.length === 1) {
    console.log(`  🏆 WINNER: @${winners[0].userId} (Claim ID: ${winners[0].claimId})`);
    console.log(`  ✅ GUARANTEE VERIFIED: 0 double-sells`);
  } else if (winners.length === 0) {
    console.log('  ⚠️  No winner — product may already be SOLD_OUT');
  } else {
    console.log(`  ❌ CRITICAL: ${winners.length} DOUBLE SELLS DETECTED!`);
    winners.forEach((w) => console.log(`    → @${w.userId}: ${w.claimId}`));
  }

  console.log('\n═══════════════════════════════════════════════════════\n');

  return winners.length === 1;
}

runStressTest().then((passed) => {
  process.exit(passed ? 0 : 1);
});
