/**
 * tests/post-to-linkedin.test.ts
 *
 * Unit and Playwright integration tests for scripts/post-to-linkedin.js.
 *
 * Usage:
 *   npx tsx tests/post-to-linkedin.test.ts
 */

import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';

const {
  assertLinkedInAuthenticated,
  buildBrowserUserAgent,
  buildStorageStateFromLiAt,
  extractTimezoneFromStorageState,
  hydrateLinkedInAuthSession,
  isAuthWallUrl,
  parseOrgIds,
  parseProxyUrl,
  parseStorageState,
  postToCompanyPagesWithPlaywright,
  resolveCompanyPages,
  sanitizeForLinkedIn,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
} = require('../scripts/post-to-linkedin');

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${message}`);
}

async function runTests() {
  console.log('Running LinkedIn Auto-Poster Tests...\n');

  // 1. Storage state parsing (raw JSON, base64 JSON, expired li_at, missing li_at)
  const validExpiry = Math.floor(Date.now() / 1000) + 3600 * 24;
  const expiredExpiry = Math.floor(Date.now() / 1000) - 60;

  const validState = {
    cookies: [{ name: 'li_at', value: 'token', domain: '.www.linkedin.com', path: '/', expires: validExpiry }],
    origins: [],
  };
  const parsedRaw = parseStorageState(JSON.stringify(validState));
  assert(parsedRaw.hasLiAt && !parsedRaw.liAtExpired, 'parseStorageState accepts valid raw JSON with active li_at');

  const encoded = Buffer.from(JSON.stringify(validState), 'utf8').toString('base64');
  const parsedB64 = parseStorageState(encoded);
  assert(parsedB64.hasLiAt && !parsedB64.liAtExpired, 'parseStorageState accepts base64-encoded JSON');

  const expiredState = {
    cookies: [{ name: 'li_at', value: 'old', domain: '.www.linkedin.com', path: '/', expires: expiredExpiry }],
    origins: [],
  };
  const parsedExpired = parseStorageState(JSON.stringify(expiredState));
  assert(parsedExpired.hasLiAt && parsedExpired.liAtExpired, 'parseStorageState flags expired li_at cookie');

  // 2. Auth hydration priority in CI vs missing session
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'li-poster-test-'));
  try {
    const tmpAuthPath = path.join(tmpDir, 'linkedin-auth.json');
    fs.writeFileSync(tmpAuthPath, JSON.stringify(expiredState));

    const ciHydration = hydrateLinkedInAuthSession({
      authPath: tmpAuthPath,
      envAuth: JSON.stringify(validState),
      isCI: true,
    });
    assert(ciHydration.valid && ciHydration.source === 'env', 'CI mode overwrites stale auth file with env LINKEDIN_AUTH_JSON');

    const missingHydration = hydrateLinkedInAuthSession({
      authPath: path.join(tmpDir, 'does-not-exist.json'),
      envAuth: '',
      envLiAt: '',
      isCI: true,
    });
    assert(!missingHydration.valid && missingHydration.source === 'none', 'Missing auth reports source=none and valid=false');

    const liAtHydration = hydrateLinkedInAuthSession({
      authPath: path.join(tmpDir, 'li-at-auth.json'),
      envAuth: '',
      envLiAt: 'AQEDATestLiAtValue',
      isCI: true,
    });
    assert(liAtHydration.valid && liAtHydration.source === 'li_at', 'Hydrates session cleanly from LINKEDIN_LI_AT');
    const liAtBuilt = buildStorageStateFromLiAt('AQEDATestLiAtValue');
    assert(liAtBuilt.cookies[0].name === 'li_at' && liAtBuilt.cookies[0].value === 'AQEDATestLiAtValue', 'buildStorageStateFromLiAt builds valid storageState');

    const filteredPages = resolveCompanyPages(new Set(['144480977']));
    assert(filteredPages.length === 1 && filteredPages[0].orgId === '145381752', 'resolveCompanyPages excludes already REST-published org IDs');

    // 3. Auth-wall URL detection & UA consistency
    assert(isAuthWallUrl('https://www.linkedin.com/login/?session_redirect=abc'), 'Detects /login/ auth wall');
    assert(isAuthWallUrl('https://www.linkedin.com/checkpoint/challenge/123'), 'Detects /checkpoint/ auth wall');
    assert(isAuthWallUrl('https://www.linkedin.com/'), 'Detects bare logged-out homepage');
    assert(!isAuthWallUrl('https://www.linkedin.com/company/144480977/admin/page-posts/published/'), 'Allows company admin URL');

    const linuxUa = buildBrowserUserAgent('151.0.7922.34', 'linux');
    assert(linuxUa.includes('X11; Linux x86_64') && linuxUa.includes('Chrome/151.0.0.0') && !linuxUa.includes('HeadlessChrome'), 'Builds matching Linux Chrome UA without HeadlessChrome');

    // 4. Sanitize preserves copy without LinkedIn-truncated chars
    assert(sanitizeForLinkedIn('**Hello** (world) [test](https://x.com)') === 'Hello world test - https://x.com', 'Sanitizes markdown and parentheses cleanly');

    // 4b. Multi-org IDs, proxy URL parsing, and timezone cookie extraction
    const orgList = parseOrgIds('144480977, 145381752, 144480977');
    assert(orgList.length === 2 && orgList[0] === '144480977' && orgList[1] === '145381752', 'parseOrgIds parses and deduplicates comma-separated org IDs');

    const proxy = parseProxyUrl('http://user%40name:pass%21@proxy.example.com:8080');
    assert(proxy?.server === 'http://proxy.example.com:8080' && proxy.username === 'user@name' && proxy.password === 'pass!', 'parseProxyUrl extracts server and decoded credentials');
    assert(parseProxyUrl('') === undefined, 'parseProxyUrl returns undefined when unset');

    const tzAuthPath = path.join(tmpDir, 'tz-auth.json');
    fs.writeFileSync(tzAuthPath, JSON.stringify({
      cookies: [{ name: 'timezone', value: 'Asia/Calcutta', domain: '.www.linkedin.com', path: '/' }],
      origins: [],
    }));
    assert(extractTimezoneFromStorageState(tzAuthPath) === 'Asia/Calcutta', 'extractTimezoneFromStorageState extracts valid IANA timezone from cookie');

    // 5. Playwright integration test against local mock LinkedIn company pages
    const submittedPosts: Array<{ orgId: string; text: string }> = [];
    const server = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/api/submit') {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
          submittedPosts.push(JSON.parse(body));
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        });
        return;
      }

      // Page 1: direct "Start a post" button + distraction announcement dialog + delayed hydration
      if (req.url === '/company/144480977/admin/page-posts/published/') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <!doctype html>
          <html>
          <body>
            <div role="dialog" aria-label="Announcement">
              <p>New LinkedIn feature!</p>
              <button aria-label="Dismiss" onclick="this.closest('[role=dialog]').remove()">X</button>
            </div>
            <div id="app"></div>
            <script>
              setTimeout(() => {
                document.getElementById('app').innerHTML =
                  '<button class="share-box-feed-entry__trigger">Start a post</button>';
                document.querySelector('.share-box-feed-entry__trigger').addEventListener('click', () => {
                  const modal = document.createElement('div');
                  modal.setAttribute('role', 'dialog');
                  modal.innerHTML =
                    '<div class="ql-editor" contenteditable="true" role="textbox"></div>' +
                    '<button disabled>Post</button>';
                  document.body.appendChild(modal);
                  const editor = modal.querySelector('[contenteditable="true"]');
                  const btn = modal.querySelector('button');
                  editor.addEventListener('input', () => {
                    btn.disabled = editor.innerText.trim().length === 0;
                  });
                  btn.addEventListener('click', async () => {
                    await fetch('/api/submit', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ orgId: '144480977', text: editor.innerText })
                    });
                    modal.remove();
                  });
                });
              }, 350);
            </script>
          </body>
          </html>
        `);
        return;
      }

      // Page 2: admin/page-posts redirects to fallback dashboard; dashboard has "Create a job" trap, outer div trap, and sidebar "Create" -> "Start a post"
      if (req.url === '/company/145381752/admin/page-posts/published/') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><p>No composer here</p></body></html>');
        return;
      }

      if (req.url === '/company/145381752/admin/dashboard/') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <!doctype html>
          <html>
          <body>
            <div class="outer-trap">
              <button onclick="window.__trapHit = true">Create a job</button>
              <button id="create-btn">Create</button>
              <div id="menu" style="display:none">
                <div class="wrapper-trap"><span>Start a post</span></div>
              </div>
            </div>
            <script>
              document.getElementById('create-btn').addEventListener('click', () => {
                document.getElementById('menu').style.display = 'block';
              });
              document.querySelector('#menu span').addEventListener('click', () => {
                const modal = document.createElement('div');
                modal.setAttribute('role', 'dialog');
                modal.innerHTML =
                  '<div aria-label="Text editor for creating content" contenteditable="true" role="textbox"></div>' +
                  '<button class="share-actions__primary-action" aria-disabled="true">Post</button>';
                document.body.appendChild(modal);
                const editor = modal.querySelector('[contenteditable="true"]');
                const btn = modal.querySelector('button');
                editor.addEventListener('input', () => {
                  btn.setAttribute('aria-disabled', editor.innerText.trim().length > 0 ? 'false' : 'true');
                });
                btn.addEventListener('click', async () => {
                  await fetch('/api/submit', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ orgId: '145381752', text: editor.innerText })
                  });
                  modal.remove();
                });
              });
            </script>
          </body>
          </html>
        `);
        return;
      }

      // Page 3: Redirects to LinkedIn /login auth wall
      if (req.url === '/company/999/admin/page-posts/published/') {
        res.writeHead(302, { Location: `${baseUrl}/login/?session_redirect=test` });
        res.end();
        return;
      }

      // Page 4: Simulates LinkedIn "We're signing you in" auto-login redirect on /login before redirecting to admin view
      if (req.url === '/company/144480977/auto-signin-entry') {
        res.writeHead(302, { Location: `${baseUrl}/login/?session_redirect=${encodeURIComponent(`${baseUrl}/company/144480977/admin/page-posts/published/`)}` });
        res.end();
        return;
      }

      if (req.url?.startsWith('/login/?session_redirect=' + encodeURIComponent(baseUrl))) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <html><body>
            <p>We’re signing you in</p>
            <p>If you remain on this page, you’ll be signed in.</p>
            <button>Cancel sign in</button>
            <script>
              setTimeout(() => {
                location.replace(${JSON.stringify(`${baseUrl}/company/144480977/admin/page-posts/published/`)});
              }, 1600);
            </script>
          </body></html>
        `);
        return;
      }

      if (req.url?.startsWith('/login')) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><form action="/login"><input id="username" /></form></body></html>');
        return;
      }

      res.writeHead(404);
      res.end('Not found');
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const mockAuthFile = path.join(tmpDir, 'mock-auth.json');
      const mockDebugDir = path.join(tmpDir, 'debug');
      fs.writeFileSync(mockAuthFile, JSON.stringify(validState));

      const mockPages = [
        {
          name: 'Mock Org 1',
          orgId: '144480977',
          adminUrl: `${baseUrl}/company/144480977/admin/page-posts/published/`,
          dashboardUrl: `${baseUrl}/company/144480977/admin/dashboard/`,
        },
        {
          name: 'Mock Org 2',
          orgId: '145381752',
          adminUrl: `${baseUrl}/company/145381752/admin/page-posts/published/`,
          dashboardUrl: `${baseUrl}/company/145381752/admin/dashboard/`,
        },
      ];

      const result = await postToCompanyPagesWithPlaywright(
        'FrontendEngineers.com puts remote frontend jobs in one place!',
        mockPages,
        {
          authPath: mockAuthFile,
          envAuth: '',
          headless: true,
          skipFeedWarmup: true,
          skipInterPageDelay: true,
          debugDir: mockDebugDir,
        }
      );

      assert(result.successCount === 2 && result.totalPages === 2, `Published to both mock company pages (${result.successCount}/${result.totalPages})`);
      assert(submittedPosts.length === 2, 'Submitted 2 company posts via Playwright');
      assert(submittedPosts[0].orgId === '144480977' && submittedPosts[1].orgId === '145381752', 'Targeted both org IDs correctly');
      assert(submittedPosts.every((p) => p.text.includes('FrontendEngineers.com')), 'Inserted expected post text into both editors');

      const authWallResult = await postToCompanyPagesWithPlaywright(
        'FrontendEngineers.com puts remote frontend jobs in one place!',
        [
          {
            name: 'Auth Wall Org',
            orgId: '999',
            adminUrl: `${baseUrl}/company/999/admin/page-posts/published/`,
          },
        ],
        {
          authPath: mockAuthFile,
          envAuth: '',
          headless: true,
          skipFeedWarmup: true,
          skipInterPageDelay: true,
          debugDir: mockDebugDir,
        }
      );

      assert(authWallResult.successCount === 0 && authWallResult.authFailed === true, 'Auth wall redirect marks authFailed=true and successCount=0');
      assert(fs.existsSync(path.join(mockDebugDir, 'company-999-auth-wall.png')), 'Captures failure debug screenshot on auth wall');

      // Test auto-signin wait ("We're signing you in" -> redirects after 1.6s -> posts cleanly)
      const autoSignInResult = await postToCompanyPagesWithPlaywright(
        'FrontendEngineers.com puts remote frontend jobs in one place!',
        [
          {
            name: 'Auto Sign-In Org',
            orgId: '144480977',
            adminUrl: `${baseUrl}/company/144480977/auto-signin-entry`,
          },
        ],
        {
          authPath: mockAuthFile,
          envAuth: '',
          headless: true,
          skipFeedWarmup: true,
          skipInterPageDelay: true,
          debugDir: mockDebugDir,
        }
      );
      assert(autoSignInResult.successCount === 1, 'Waits through LinkedIn "We’re signing you in" auto-redirect before posting');
      void assertLinkedInAuthenticated;
    } finally {
      server.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('\n🎉 All LinkedIn Auto-Poster tests passed successfully!');
}

runTests().catch((err) => {
  console.error('❌ Test suite error:', err);
  process.exit(1);
});
