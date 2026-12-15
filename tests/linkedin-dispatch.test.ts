/**
 * tests/linkedin-dispatch.test.ts
 *
 * Unit tests for src/lib/linkedin-dispatch.ts.
 *
 * Usage:
 *   npx tsx tests/linkedin-dispatch.test.ts
 */

import { dispatchLinkedInWorkflow, isAuthorizedDispatchRequest } from '../src/lib/linkedin-dispatch';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${message}`);
}

async function runTests() {
  console.log('Running LinkedIn Dispatch Helper Tests...\n');

  // 1. Authorization checks
  assert(
    isAuthorizedDispatchRequest(new Headers({ authorization: 'Bearer secret-123' }), 'secret-123'),
    'Accepts matching Bearer CRON_SECRET'
  );
  assert(
    isAuthorizedDispatchRequest(new Headers({ 'x-cron-secret': 'secret-123' }), 'secret-123'),
    'Accepts matching x-cron-secret header'
  );
  assert(
    !isAuthorizedDispatchRequest(new Headers({ authorization: 'Bearer wrong' }), 'secret-123'),
    'Rejects mismatched secret'
  );
  assert(
    !isAuthorizedDispatchRequest(new Headers({ authorization: 'Bearer secret-123' }), ''),
    'Rejects when CRON_SECRET is unset'
  );

  // 2. Missing GitHub token returns 503
  const missingTokenRes = await dispatchLinkedInWorkflow({ githubToken: '' });
  assert(missingTokenRes.status === 503, 'Returns 503 when GitHub dispatch token is missing');

  // 3. Deduplicates when workflow ran within 50 minutes
  const nowMs = Date.parse('2026-12-15T12:00:00Z');
  let dispatchCalled = false;
  const skippedRes = await dispatchLinkedInWorkflow({
    githubToken: 'ghp_test',
    nowMs,
    fetchImpl: (async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes('/runs?')) {
        return new Response(
          JSON.stringify({
            workflow_runs: [{ id: 101, created_at: '2026-12-15T11:30:00Z', status: 'completed' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      dispatchCalled = true;
      return new Response(null, { status: 204 });
    }) as typeof fetch,
  });

  assert(
    skippedRes.status === 200 && skippedRes.body.skipped === true && !dispatchCalled,
    'Skips dispatch when workflow ran 30 minutes ago'
  );

  // 4. Dispatches when last run was >= 50 minutes ago
  let dispatchedUrl = '';
  const sentRes = await dispatchLinkedInWorkflow({
    githubToken: 'ghp_test',
    nowMs,
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/runs?')) {
        return new Response(
          JSON.stringify({
            workflow_runs: [{ id: 100, created_at: '2026-12-15T10:55:00Z', status: 'completed' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target.endsWith('/dispatches') && init?.method === 'POST') {
        dispatchedUrl = target;
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 404 });
    }) as typeof fetch,
  });

  assert(
    sentRes.status === 200 && sentRes.body.dispatched === true && dispatchedUrl.endsWith('/post-linkedin.yml/dispatches'),
    'Dispatches workflow when last run was >= 50 minutes ago'
  );

  // 5. Force=true bypasses recent-run check
  let forceDispatched = false;
  const forceRes = await dispatchLinkedInWorkflow({
    githubToken: 'ghp_test',
    force: true,
    nowMs,
    fetchImpl: (async (url: string | URL | Request) => {
      if (String(url).endsWith('/dispatches')) {
        forceDispatched = true;
        return new Response(null, { status: 204 });
      }
      throw new Error('Should not query /runs when force=true');
    }) as typeof fetch,
  });

  assert(forceRes.status === 200 && forceRes.body.dispatched === true && forceDispatched, 'force=true bypasses recent run guard');

  console.log('\n🎉 All LinkedIn Dispatch Helper tests passed successfully!');
}

runTests().catch((err) => {
  console.error('❌ Test suite error:', err);
  process.exit(1);
});
