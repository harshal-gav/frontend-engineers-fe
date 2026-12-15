#!/usr/bin/env node
/**
 * Interactive LinkedIn Login Helper
 * ─────────────────────────────────────────────────────────────────────────────
 * Run this script to log in to LinkedIn manually using Playwright.
 * It opens Chromium, allows you to log into your NEW LinkedIn account,
 * and saves the full authenticated session (cookies + localStorage)
 * into `data/linkedin-auth.json`.
 * 
 * Usage:
 *   node scripts/linkedin-login.js
 *   npm run linkedin:login
 */

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', 'data');
const AUTH_FILE = path.join(DATA_DIR, 'linkedin-auth.json');

(async () => {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  console.log('\n🚀 Starting Chromium browser for LinkedIn login...');
  console.log('═'.repeat(60));

  const browser = await chromium.launch({
    headless: false,
    slowMo: 100,
    args: ['--start-maximized', '--disable-blink-features=AutomationControlled'],
  });

  const majorVersion = String(browser.version() || '131').split('.')[0] || '131';
  const userAgent =
    process.platform === 'linux'
      ? `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${majorVersion}.0.0.0 Safari/537.36`
      : process.platform === 'win32'
        ? `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${majorVersion}.0.0.0 Safari/537.36`
        : `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${majorVersion}.0.0.0 Safari/537.36`;

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
    userAgent,
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  const page = await context.newPage();

  try {
    await page.goto('https://www.linkedin.com/login', {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    });
  } catch (err) {
    console.log('⚠️  Navigation timed out or redirected, continuing...');
  }

  console.log('\n╔════════════════════════════════════════════════════════════════╗');
  console.log('║  🔐  LOG IN TO LINKEDIN MANUALLY IN THE OPEN BROWSER WINDOW   ║');
  console.log('║                                                                ║');
  console.log('║  1. Sign in with your NEW LinkedIn account.                    ║');
  console.log('║  2. Complete any 2FA/verification prompt if shown.             ║');
  console.log('║  3. Once you see your LinkedIn feed or homepage, come back    ║');
  console.log('║     here to this terminal and press [ENTER] to save session.   ║');
  console.log('╚════════════════════════════════════════════════════════════════╝\n');

  // Wait for either the user to reach the feed OR press Enter in the terminal
  console.log('⏳ Waiting for login... (will auto-detect once you reach your feed, or press [ENTER])');
  await Promise.race([
    page.waitForURL((url) => {
      const u = url.toString();
      return u.includes('/feed') || u.includes('/company') || u.includes('/mynetwork');
    }, { timeout: 300000 }).catch(() => {}),
    new Promise((resolve) => {
      if (process.stdin.isTTY) {
        process.stdin.resume();
        process.stdin.once('data', resolve);
      }
    })
  ]);

  // Wait for feed requests and anti-bot/session cookies (li_at, bscookie, lidc, li.protechts.net) to settle
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(5000).catch(() => {});

  // Strip third-party ad-tracker cookies to keep LINKEDIN_AUTH_JSON small and clean for GitHub Secrets
  const rawState = await context.storageState();
  const linkedinCookies = (rawState.cookies || []).filter(
    (c) => c.domain && c.domain.includes('linkedin.com')
  );
  const linkedinOrigins = (rawState.origins || []).filter(
    (o) => o.origin && o.origin.includes('linkedin.com')
  );
  const compactState = {
    cookies: linkedinCookies,
    origins: linkedinOrigins,
  };
  const hasLiAt = linkedinCookies.some((c) => c.name === 'li_at');
  fs.writeFileSync(AUTH_FILE, JSON.stringify(compactState));

  console.log('\n' + '═'.repeat(60));
  if (hasLiAt) {
    console.log(`✅ Session successfully saved (${linkedinCookies.length} LinkedIn cookies) to:\n   ${AUTH_FILE}`);
  } else {
    console.warn(`⚠️  Saved ${AUTH_FILE}, but no LinkedIn "li_at" cookie was detected!`);
    console.warn('   Make sure you finished signing in before pressing [ENTER].');
  }
  console.log(`   Size: ${Buffer.byteLength(JSON.stringify(compactState), 'utf8')} bytes`);
  console.log('═'.repeat(60));
  console.log('\n📋 Next Steps:');
  console.log('1. For local company page posting or scraping, you can now run:');
  console.log('   npm run linkedin:post:company');
  console.log('   npm run scrape:linkedin');
  console.log('\n2. For GitHub Actions (`post-linkedin.yml` & `scrape-jobs.yml`):');
  console.log('   - Copy the ENTIRE contents of data/linkedin-auth.json into GitHub Secret LINKEDIN_AUTH_JSON');
  console.log('   - (Tip: base64-encoded JSON works in LINKEDIN_AUTH_JSON, or set LINKEDIN_LI_AT to the li_at cookie value.)');
  console.log('   - Note: GitHub-hosted ubuntu-latest runners use Azure datacenter IPs, which LinkedIn');
  console.log('     may immediately flag and revoke when jumping from your home IP. For reliable CI');
  console.log('     company page posting, configure LINKEDIN_ORG_ID (REST API), LINKEDIN_PROXY_URL,');
  console.log('     or run the workflow on a self-hosted runner.');
  console.log('═'.repeat(60) + '\n');

  await browser.close();
  process.exit(0);
})();
