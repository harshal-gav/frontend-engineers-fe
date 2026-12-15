#!/usr/bin/env node
/**
 * Automated LinkedIn Poster (Remote Frontend Jobs, Community Referrals & Employer Hiring)
 * 
 * Generates a high-converting, long-form LinkedIn post modeled after proven top-performing posts:
 *   - MANDATORY FIRST LINE: Catchy hook containing "FrontendEngineers.com" and "remote frontend jobs" + emoji
 *   - DEVELOPER EMPATHY: Solves the frustration of generic job boards and void applications
 *   - HIGH-IMPACT PILLARS:
 *       ⚡ MASSIVE ACCESS FOR FRONTEND JOBS ONLY (no backend noise)
 *       🌍 GO GLOBAL (worldwide remote frontend opportunities in one place)
 *       🛡️ SAFE & ACCURATE (verified roles, zero ghost postings, zero spam)
 *       🎯 DIRECT ATS & EMPLOYEE REFERRALS (Greenhouse/Lever/Ashby + bypass filters)
 *   - PRO LEVERAGE ($9/mo for 1,000+ remote jobs - $0.30/day)
 *   - DETERMINISTIC ACTION LINKS:
 *       🔍 Explore active roles:
 *       https://www.frontendengineers.com
 *       ⚡ Upgrade to PRO access here:
 *       https://www.frontendengineers.com/pricing
 *   - 8 HIGH-PERFORMING HASHTAGS:
 *       #FrontendDeveloper #RemoteJobs #ReactJS #WebDevelopment #FrontendEngineers #JavaScript #TechJobs #WorkFromAnywhere
 * 
 * Flags:
 *   --dry-run    - Generate the post but don't publish to LinkedIn
 *   --short      - Generate a compact post (700-950 chars) instead of standard long-form
 *   --long       - Explicit long-form flag (now standard by default: 1100-1500 chars)
 *   --hourly     - Run in continuous daemon mode, posting once every hour (60 min)
 *   --loop <min> - Run in continuous daemon mode every <min> minutes
 * 
 * Usage:
 *   node scripts/post-to-linkedin.js --dry-run
 *   node scripts/post-to-linkedin.js
 *   node scripts/post-to-linkedin.js --hourly
 */

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

// Load environment variables if running locally without --env-file
const envPath = path.resolve(__dirname, '../.env');
if (!process.env.GEMINI_API_KEY && fs.existsSync(envPath)) {
  try {
    require('dotenv').config({ path: envPath });
  } catch {
    // ignore if dotenv not present
  }
}

const DRY_RUN = process.argv.includes('--dry-run');
const IS_SHORT = process.argv.includes('--short');
const IS_LONG = !IS_SHORT; // Default to long-form high-performing post structure
const IS_HOURLY = process.argv.includes('--hourly');
const SKIP_COMPANY_PAGES = process.argv.includes('--no-company-pages') || process.argv.includes('--personal-only') || process.env.LINKEDIN_TARGET === 'personal';
const COMPANY_PAGES_ONLY = process.argv.includes('--company-pages-only') || process.argv.includes('--company-only') || process.env.LINKEDIN_TARGET === 'company';
const LOOP_ARG_INDEX = process.argv.indexOf('--loop');
const LOOP_INTERVAL_MINUTES = IS_HOURLY
  ? 60
  : (LOOP_ARG_INDEX !== -1 && process.argv[LOOP_ARG_INDEX + 1] ? parseInt(process.argv[LOOP_ARG_INDEX + 1], 10) : null);

// ─── Config ──────────────────────────────────────────────────

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const LINKEDIN_ACCESS_TOKEN = process.env.LINKEDIN_ACCESS_TOKEN;
const LINKEDIN_PERSON_ID = process.env.LINKEDIN_PERSON_ID;
const LINKEDIN_ORG_ID = process.env.LINKEDIN_ORG_ID;

// Company pages managed by the LinkedIn account
const COMPANY_PAGES = [
  {
    name: 'Frontend Engineers FE',
    slug: 'frontend-engineers-fe',
    orgId: '144480977',
    adminUrl: 'https://www.linkedin.com/company/144480977/admin/page-posts/published/',
    dashboardUrl: 'https://www.linkedin.com/company/144480977/admin/dashboard/',
    feedAdminUrl: 'https://www.linkedin.com/company/144480977/admin/feed/',
    adminRootUrl: 'https://www.linkedin.com/company/144480977/admin/'
  },
  {
    name: 'Remote Frontend Developer Jobs',
    slug: 'remote-frontend-developer-jobs',
    orgId: '145381752',
    adminUrl: 'https://www.linkedin.com/company/145381752/admin/page-posts/published/',
    dashboardUrl: 'https://www.linkedin.com/company/145381752/admin/dashboard/',
    feedAdminUrl: 'https://www.linkedin.com/company/145381752/admin/feed/',
    adminRootUrl: 'https://www.linkedin.com/company/145381752/admin/'
  }
];

// Resilient list of Gemini models to cycle through if quota/overload occurs
const GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-2.5-pro'
];

// High-performing creative themes engineered for maximum viral conversion on LinkedIn
const CREATIVE_THEMES = [
  {
    name: 'All Remote Jobs in One Place - Delete Your 30 Job Tabs',
    angle: 'Developers waste 10-15 hours a week jumping between LinkedIn, Indeed, Wellfound, and company career pages. FrontendEngineers.com aggregates every verified remote frontend role from 100+ sources into one single feed so you never have to visit another platform. Upgrade to Pro for just $9/mo to unlock direct ATS links and referrals.',
    hookStyle: 'Relatable, high-energy hook on deleting 30 job tabs and accessing every remote frontend job in one place.'
  },
  {
    name: 'The $9 Career Investment vs Months of Frustration',
    angle: 'A remote frontend role pays $100k-$200k+. Why spend 6 months unemployed and stressed on broken free boards to save $9? For $0.30/day, Pro unlocks 1,000+ verified remote jobs, direct Greenhouse/Lever/Ashby apply links, and insider referrals in one unified dashboard.',
    hookStyle: 'High-converting ROI reality check comparing a $9 subscription to a 6-figure remote career.'
  },
  {
    name: 'Why You Never Need Another Job Board Again',
    angle: 'Stop juggling 5 different platforms filled with backend clutter, ghost jobs, and expired links. We aggregate verified frontend roles from 100+ sources into one clean hub. For just $9/month, skip the 500-applicant line and apply direct.',
    hookStyle: 'Bold, provocative hook challenging developers to stop hopping between job platforms.'
  },
  {
    name: 'Skip the 500-Applicant ATS Queue for Just $9',
    angle: 'Generic aggregator platforms put you behind 500 candidates who applied days earlier. FrontendEngineers.com brings all top remote frontend jobs into one place and gives you direct ATS links and insider referrals for only $9/month.',
    hookStyle: 'Tactical speed advantage hook on landing remote frontend interviews fast for $9.'
  },
  {
    name: 'Reclaim 15 Hours a Week with All-in-One Aggregation',
    angle: 'Hunting for remote frontend roles across 20 websites is exhausting. FrontendEngineers.com does all the heavy lifting by aggregating 100+ sources in one screen. For less than $0.30 a day ($9/mo), get full Pro access to direct links and community referrals.',
    hookStyle: 'Time-saving empathy hook on reclaiming hours of job hunting every single week.'
  }
];

// Top-performing tech hashtags
const DEFAULT_HASHTAGS = [
  '#FrontendDeveloper',
  '#RemoteJobs',
  '#ReactJS',
  '#WebDevelopment',
  '#FrontendEngineers',
  '#JavaScript',
  '#TechJobs',
  '#WorkFromAnywhere'
];

const FALLBACK_HOOKS = [
  'Stop opening 30 tabs every day to find remote frontend jobs - FrontendEngineers.com puts them all in one place! 🛑💻🚀',
  'Ready to land a high-paying remote frontend job without jumping across 10 platforms? FrontendEngineers.com is your all-in-one hub! ⚡🌍🔥',
  'Searching for remote frontend jobs across dozens of boards? FrontendEngineers.com brings every top opportunity into one single feed! 🎯💎🚀',
  'Want all verified remote frontend jobs in one place for just $9/month? FrontendEngineers.com is built for developers like you! 💻🔥✨'
];

// ─── Gemini Prompt Builder ───────────────────────────────────

function buildPrompt(theme, isLong, randomSalt) {
  if (isLong) {
    return `You are an elite tech career growth expert, copywriter, and engineering founder who writes viral, high-converting LinkedIn posts that sell subscriptions to developers.

Write a HIGH-PERFORMING, ENGAGING, EMOJI-RICH, LONG-FORM LinkedIn post (strictly 1100 to 1450 characters) designed to SELL the $9/month Pro subscription for FrontendEngineers.com and convince developers that they NEVER need to visit another job board again.

---
TODAY'S ANGLE:
- Theme: ${theme.name}
- Core Angle: ${theme.angle}
- Tone: ${theme.hookStyle}
(Random seed key: ${randomSalt} - use only for stylistic variety, never mention this number in the post text)

---
WINNING POST BLUEPRINT (FOLLOW EVERY STEP STRICTLY):

1. THE FIRST LINE (MANDATORY CATCHY HOOK):
- Must be a single scroll-stopping sentence or question containing both "FrontendEngineers.com" and "remote frontend jobs" (or "high-paying remote frontend jobs").
- Include multiple vibrant emojis (e.g., 🛑💻🚀, ⚡🌍🔥, or 🎯💎✨).
- Absolutely NO URLs or links in the first line or anywhere in the intro.
- Examples:
  "Stop opening 30 browser tabs every day searching for remote frontend jobs - FrontendEngineers.com brings them all into one place! 🛑💻🚀"
  "Why are you still checking 5 different job boards for remote frontend jobs? FrontendEngineers.com puts 1,000+ roles on one screen! ⚡🌍🔥"

2. THE DEVELOPER REALITY & THE ALL-IN-ONE SOLUTION (2-3 punchy sentences):
- Describe the exhausting reality of job hunting: spending hours juggling LinkedIn, Indeed, Wellfound, Twitter, and dozens of company career pages. 🤦‍♂️⏳
- Emphasize the core superpower: You NEVER need to go to another platform again. FrontendEngineers.com aggregates verified remote frontend roles from 100+ sources into one single high-speed dashboard, saving 10-15+ hours every week! 🌍⚡💻

3. TRANSITION LINE (WITH EMOJIS):
- Exactly: "Here is why ambitious developers use our all-in-one hub: 👇✨" or "Here is why smart developers stopped searching anywhere else: 👇🚀"

4. 3 TO 4 VALUE PILLARS (PACKED WITH EMOJIS & UPPERCASE HEADERS):
Each pillar must start with 1-2 eye-catching emojis, an UPPERCASE title, followed by a colon and a punchy description. Include these key angles:
- 🌍 ALL ROLES IN ONE PLACE: Aggregated from 100+ verified global sources into one clean feed. Say goodbye to tab overload and endless searching! 🛑💻
- ⚡ 100% FRONTEND FOCUS: Pure React, Next.js, TypeScript, Vue, and Angular positions. Zero backend noise and zero non-technical clutter! 🎯💎
- 🚀 DIRECT ATS & SKIP THE QUEUE: Bypass 500-applicant aggregator queues with direct Greenhouse, Lever, and Ashby application links! ⚡🏢
- 🤝 INSIDER REFERRALS: Connect directly with developers inside top remote tech companies to get your resume to hiring managers! 🔥👥

5. THE AGGRESSIVE $9 PRO SALES PITCH (MAKE IT AN IRRESISTIBLE NO-BRAINER):
- Dedicated, high-energy section selling the $9/month subscription hard! 💰💎
- Contrast the numbers: Why spend 3 to 6 months unemployed and stressed on broken free boards to save $9? 🤷‍♂️
- For just $9/month - literally $0.30 a day, less than half a cup of coffee - PRO unlocks 1,000+ remote jobs, direct ATS links, and insider employee referrals! 🔓🚀
- Landing just ONE remote frontend offer paying $100k-$180k+ pays for this subscription 10,000 times over! Cancel anytime with zero hassle. 📈💵

6. CALL TO ACTION & ACTION LINKS (PRESERVE EXACTLY THESE):
🔍 Explore active roles:
https://www.frontendengineers.com

⚡ Upgrade to PRO access here:
https://www.frontendengineers.com/pricing

7. HASHTAGS (8 TARGETED HASHTAGS AT THE VERY END):
#FrontendDeveloper #RemoteJobs #ReactJS #WebDevelopment #FrontendEngineers #JavaScript #TechJobs #WorkFromAnywhere

---
CRITICAL RULES FOR LINKEDIN API:
- EMOJIS: Use LOTS of engaging, modern emojis throughout the entire post (🔥, 🚀, 💻, ⚡, 🌍, 🎯, 💰, ✨, 🛑, 💎, ⏳, 🤝, 📈, 🔓, 💵) to make it thumb-stopping and visually captivating!
- LENGTH: Strictly 1100 to 1450 characters total - optimal for dwell time, mobile readability, and LinkedIn algorithm push.
- NO MARKDOWN: Absolutely NO **bold**, NO *italics*, NO backticks.
- NO PARENTHESES: DO NOT use parentheses. Use dashes - or commas instead. LinkedIn API truncates on parentheses.
- Generous paragraph spacing with blank lines between sections for effortless mobile scanning.
- Output the post strictly between these delimiters:
===POST_START===
[Full text of the LinkedIn post here]
===POST_END===`;
  }

  return `You are an elite tech career growth expert and copywriter.

Write a punchy, high-converting, EMOJI-RICH LinkedIn post (strictly 750 to 950 characters) designed to SELL the $9/month Pro subscription for FrontendEngineers.com and show developers why they NEVER need to visit another job board again.

---
TODAY'S ANGLE:
- Theme: ${theme.name}
- Core Angle: ${theme.angle}
- Tone: ${theme.hookStyle}
(Random seed key: ${randomSalt})

---
CRITICAL POST STRUCTURE:
1. THE FIRST LINE: Catchy hook containing "FrontendEngineers.com" and "remote frontend jobs" with vibrant emojis (e.g., 🛑💻🚀 or ⚡🌍🔥). NO URLs at top.
2. ALL-IN-ONE VALUE: Explain that developers do not need to check 10 different platforms anymore. We aggregate 100+ sources into one single feed.
3. VALUE PILLARS (WITH EMOJIS):
- 🌍 ALL ROLES IN ONE PLACE: 100+ sources aggregated into one clean screen. No more tab hopping! 💻✨
- ⚡ 100% FRONTEND FOCUS: Pure React, Next.js, and TypeScript roles with zero clutter! 🎯
- 🚀 DIRECT ATS & REFERRALS: Skip 500-applicant queues with direct Greenhouse/Lever links! 🔥
4. THE $9 SALES PITCH: For just $9/month - literally $0.30 a day - unlock 1,000+ verified remote jobs, direct links, and insider referrals. A $120k+ remote role pays this back 10,000x over! 💰💎
5. LINKS:
🔍 Explore active roles:
https://www.frontendengineers.com

⚡ Upgrade to PRO access here:
https://www.frontendengineers.com/pricing
6. HASHTAGS:
#FrontendDeveloper #RemoteJobs #ReactJS #WebDevelopment #FrontendEngineers #JavaScript #TechJobs #WorkFromAnywhere

---
CRITICAL RULES:
- EMOJIS: Use lots of vibrant emojis (🔥, 🚀, 💻, ⚡, 🌍, 🎯, 💰, ✨, 🛑, 💎, 🤝) throughout!
- NO MARKDOWN: Absolutely NO **bold**, NO *italics*, NO backticks.
- NO PARENTHESES: DO NOT use parentheses. Use dashes - or commas instead.
- Output the post strictly between these delimiters:
===POST_START===
[Full text of the LinkedIn post here]
===POST_END===`;
}

// ─── Gemini AI Generation ───────────────────────────────────

async function generatePostWithGemini() {
  const theme = CREATIVE_THEMES[Math.floor(Math.random() * CREATIVE_THEMES.length)];
  const randomSalt = Math.floor(Math.random() * 900000 + 100000);
  const prompt = buildPrompt(theme, IS_LONG, randomSalt);

  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`   Trying model: ${model} (attempt ${attempt}/2, angle: "${theme.name}")...`);
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.85,
                topP: 0.95,
                maxOutputTokens: 8192,
                thinkingConfig: {
                  thinkingBudget: 512,
                },
              },
            }),
          }
        );

        if (!res.ok) {
          const errText = await res.text();
          console.warn(`   ⚠️ Gemini ${model} HTTP ${res.status}: ${errText.substring(0, 150)}`);
          if ((res.status === 429 || res.status === 503) && attempt < 2) {
            await new Promise(r => setTimeout(r, 6000));
            continue;
          }
          break;
        }

        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) {
          console.warn(`   ⚠️ Gemini ${model} returned empty content.`);
          break;
        }

        // Extract post using delimiters with safe fallback
        let post = text.trim();
        if (post.includes('===POST_START===')) {
          post = post.split('===POST_START===')[1];
          if (post.includes('===POST_END===')) {
            post = post.split('===POST_END===')[0];
          }
        }
        post = post.replace(/===+POST_START===+/gi, '').replace(/===+POST_END===+/gi, '').trim();

        if (post.length < 150) {
          console.warn(`   ⚠️ Generated post too short (${post.length} chars). Retrying...`);
          continue;
        }

        // Guarantee strictly the proper link and hook format
        post = enforceAllowedLinks(post);

        return post;
      } catch (err) {
        console.warn(`   ⚠️ Exception calling Gemini model ${model}: ${err.message}`);
      }
    }
  }

  throw new Error('Failed to generate post after exhausting available Gemini models');
}

// ─── Enforcement & Sanitization Helpers ──────────────────────

function enforceAllowedLinks(text) {
  let cleaned = text;

  // 1. Remove all raw URLs
  cleaned = cleaned.replace(/https?:\/\/(www\.)?frontendengineers\.com[^\s\n]*/gi, '');
  cleaned = cleaned.replace(/https?:\/\/[^\s\n]*/gi, '');

  // 2. Remove any variations of link CTA header lines preceding URLs to prevent duplicate headers
  cleaned = cleaned.replace(/^(🔍|👉|⚡|🚀|🔗|\*|-)?\s*(browse active roles|explore current job listings|explore open listings today|explore open listings|explore active frontend roles|explore active roles|explore remote frontend jobs|get pro access here|upgrade to pro access here|upgrade to pro access|get pro access for just \$9\/month):?\s*$/gim, '');

  // 3. Separate hashtags from post content
  const rawLines = cleaned.split('\n');
  const nonHashLines = [];
  const hashTags = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('#')) {
      const tags = trimmed.match(/#[a-zA-Z0-9_]+/g);
      if (tags) hashTags.push(...tags);
    } else {
      const lower = trimmed.toLowerCase();
      // Skip leftover URL fragments or standalone link lines
      if (lower === 'frontendengineers.com' || lower === 'frontendengineers.com/pricing' || lower.includes('https://') || lower.includes('http://')) {
        continue;
      }
      nonHashLines.push(trimmed);
    }
  }

  // 4. Ensure the first line contains both "FrontendEngineers.com" and frontend job reference
  if (nonHashLines.length > 0) {
    const firstLine = nonHashLines[0];
    const hasFE = /frontendengineers\.com/i.test(firstLine);
    const hasJob = /(remote\s+)?frontend\s+(job|engineer|dev|role)s?/i.test(firstLine);

    if (!hasFE || !hasJob) {
      nonHashLines[0] = FALLBACK_HOOKS[Math.floor(Math.random() * FALLBACK_HOOKS.length)];
    }
  } else {
    nonHashLines.push(FALLBACK_HOOKS[Math.floor(Math.random() * FALLBACK_HOOKS.length)]);
  }

  // 5. Group body lines with clean spacing
  let bodyText = '';
  for (let i = 0; i < nonHashLines.length; i++) {
    const curr = nonHashLines[i];
    if (i === 0) {
      bodyText += curr;
    } else {
      bodyText += '\n\n' + curr;
    }
  }

  // 6. Action links block formatted with high-converting emojis
  const linksBlock = `🔍 Explore active roles:\nhttps://www.frontendengineers.com\n\n⚡ Upgrade to PRO access here:\nhttps://www.frontendengineers.com/pricing`;

  // 7. Combine extracted hashtags with top-performing defaults, keeping 8 unique tags
  const combinedTags = [...hashTags, ...DEFAULT_HASHTAGS];
  const uniqueTags = Array.from(new Set(combinedTags.map(t => t.trim()))).filter(Boolean).slice(0, 8);
  const tagString = uniqueTags.join(' ');

  // Construct final post: Catchy hook & body -> Action links -> 8 High-performing hashtags
  return `${bodyText}\n\n${linksBlock}\n\n${tagString}`.trim();
}

function sanitizeForLinkedIn(text) {
  // Replace Markdown links: [text](url) -> text - url
  let safeText = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 - $2');
  // Strip characters LinkedIn API rejects or truncates on:
  // * _ ~ < > ` [ ] ( )
  safeText = safeText.replace(/[*_~<>`[\]()]/g, '');
  safeText = safeText.replace(/\r/g, '');
  return safeText.trim();
}

async function postToLinkedIn(text, authorUrn, accessToken) {
  const safeText = sanitizeForLinkedIn(text);

  const payload = {
    author: authorUrn,
    commentary: safeText,
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };

  const res = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'X-Restli-Protocol-Version': '2.0.0',
      'LinkedIn-Version': '202608',
    },
    body: JSON.stringify(payload),
  });

  if (res.status === 201 || res.status === 200) {
    const postId = res.headers.get('x-restli-id') || res.headers.get('x-linkedin-id') || 'unknown';
    return { success: true, postId };
  }

  const errBody = await res.text();
  throw new Error(`LinkedIn API error: ${res.status} ${errBody}`);
}

// ─── Playwright Automated Company Page Poster ────────────────

const DEBUG_DIR = path.resolve(__dirname, '../playwright-debug');

function parseStorageState(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') {
    throw new Error('Empty storage state');
  }

  const trimmed = rawValue.trim();
  let parsed = null;

  try {
    parsed = JSON.parse(trimmed);
  } catch (jsonErr) {
    // Support base64-encoded JSON secrets in CI
    if (!trimmed.startsWith('{')) {
      try {
        const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
        parsed = JSON.parse(decoded);
      } catch {
        throw new Error(`Invalid storageState JSON: ${jsonErr.message}`);
      }
    } else {
      throw new Error(`Invalid storageState JSON: ${jsonErr.message}`);
    }
  }

  if (!parsed || !Array.isArray(parsed.cookies)) {
    throw new Error('Invalid storageState structure: missing "cookies" array');
  }

  const liAtCookies = parsed.cookies.filter(
    (c) => c && c.name === 'li_at' && typeof c.domain === 'string' && c.domain.includes('linkedin.com')
  );
  const nowSec = Date.now() / 1000;
  const activeLiAt = liAtCookies.some((c) => !c.expires || c.expires <= 0 || c.expires > nowSec);

  return {
    parsed,
    hasLiAt: liAtCookies.length > 0,
    liAtExpired: liAtCookies.length > 0 && !activeLiAt,
  };
}

function buildStorageStateFromLiAt(liAtToken) {
  const expires = Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60;
  return {
    cookies: [
      {
        name: 'li_at',
        value: liAtToken.trim(),
        domain: '.www.linkedin.com',
        path: '/',
        expires,
        httpOnly: true,
        secure: true,
        sameSite: 'None',
      },
    ],
    origins: [],
  };
}

function hydrateLinkedInAuthSession(options = {}) {
  const authPath = options.authPath || path.resolve(__dirname, '../data/linkedin-auth.json');
  const dataDir = path.dirname(authPath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const envAuth =
    options.envAuth !== undefined
      ? options.envAuth
      : (process.env.LINKEDIN_AUTH_JSON || process.env.LINKEDIN_AUTH_DATA);
  const envLiAt =
    options.envLiAt !== undefined
      ? options.envLiAt
      : (process.env.LINKEDIN_LI_AT || '');
  const isCI = options.isCI !== undefined ? options.isCI : process.env.CI === 'true';

  if (envAuth && envAuth.trim()) {
    try {
      const inspected = parseStorageState(envAuth);
      if (isCI || !fs.existsSync(authPath)) {
        console.log('💧 Hydrating LinkedIn auth session from environment variable...');
        fs.writeFileSync(authPath, JSON.stringify(inspected.parsed));
      }
      if (!inspected.hasLiAt || inspected.liAtExpired) {
        return {
          authPath,
          valid: false,
          source: 'env',
          error: !inspected.hasLiAt
            ? 'LINKEDIN_AUTH_JSON does not contain a LinkedIn li_at cookie.'
            : 'LinkedIn li_at cookie inside LINKEDIN_AUTH_JSON is expired.',
        };
      }
      return { authPath, valid: true, source: 'env' };
    } catch (err) {
      return {
        authPath,
        valid: false,
        source: 'env',
        error: `Could not parse LINKEDIN_AUTH_JSON: ${err.message}`,
      };
    }
  }

  if (envLiAt && envLiAt.trim()) {
    try {
      const state = buildStorageStateFromLiAt(envLiAt);
      if (isCI || !fs.existsSync(authPath)) {
        console.log('💧 Hydrating LinkedIn auth session from LINKEDIN_LI_AT...');
        fs.writeFileSync(authPath, JSON.stringify(state));
      }
      return { authPath, valid: true, source: 'li_at' };
    } catch (err) {
      return {
        authPath,
        valid: false,
        source: 'li_at',
        error: `Could not hydrate LINKEDIN_LI_AT: ${err.message}`,
      };
    }
  }

  if (fs.existsSync(authPath)) {
    try {
      const rawFile = fs.readFileSync(authPath, 'utf8');
      const inspected = parseStorageState(rawFile);
      if (!inspected.hasLiAt || inspected.liAtExpired) {
        return {
          authPath,
          valid: false,
          source: 'file',
          error: !inspected.hasLiAt
            ? 'data/linkedin-auth.json does not contain a LinkedIn li_at cookie.'
            : 'LinkedIn li_at cookie in data/linkedin-auth.json is expired.',
        };
      }
      return { authPath, valid: true, source: 'file' };
    } catch (err) {
      return {
        authPath,
        valid: false,
        source: 'file',
        error: `Invalid data/linkedin-auth.json: ${err.message}`,
      };
    }
  }

  return {
    authPath,
    valid: false,
    source: 'none',
    error: 'No LinkedIn session found in LINKEDIN_AUTH_JSON or data/linkedin-auth.json.',
  };
}

function isAuthWallUrl(url) {
  if (!url) return false;
  if (/\/(login|authwall|checkpoint|uas\/login|challenge|check|signup)(\/|\?|$)/i.test(url)) {
    return true;
  }
  return /^https:\/\/(www\.)?linkedin\.com\/?(\?.*)?$/i.test(url);
}

async function resolveStealthUserAgent(browser) {
  if (process.env.LINKEDIN_USER_AGENT) {
    return process.env.LINKEDIN_USER_AGENT.trim();
  }
  const probeContext = await browser.newContext();
  try {
    const probePage = await probeContext.newPage();
    const rawUa = await probePage.evaluate(() => navigator.userAgent);
    return rawUa.replace(/HeadlessChrome\//g, 'Chrome/');
  } finally {
    await probeContext.close().catch(() => {});
  }
}

function resolveCompanyPages(excludedOrgIds = new Set()) {
  const pages = [];
  const seenKeys = new Set();

  const addPage = (page) => {
    const dedupeKey = page.orgId || page.slug || page.adminUrl;
    if (seenKeys.has(dedupeKey)) return;
    if (page.orgId && excludedOrgIds.has(String(page.orgId))) return;
    seenKeys.add(dedupeKey);
    pages.push(page);
  };

  const customUrls = (process.env.LINKEDIN_COMPANY_URL || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const url of customUrls) {
    const trimmed = url.replace(/\/+$/, '');
    const match = trimmed.match(/^(https?:\/\/[^/]+\/company\/([^/]+))(\/admin(?:\/.*)?)?$/i);
    const baseUrl = match ? match[1] : trimmed;
    const slugOrId = match ? match[2] : trimmed.split('/').pop();
    const hasAdminSubpath = Boolean(match?.[3] && match[3].length > '/admin'.length);
    const known = COMPANY_PAGES.find(
      (p) => p.orgId === slugOrId || p.slug.toLowerCase() === String(slugOrId).toLowerCase()
    );
    const inferredOrgId = /^\d+$/.test(slugOrId) ? slugOrId : (known?.orgId || null);

    addPage({
      name: known?.name || `Company Page (${slugOrId})`,
      slug: slugOrId,
      orgId: inferredOrgId,
      adminUrl: hasAdminSubpath ? `${trimmed}/` : `${baseUrl}/admin/page-posts/published/`,
      dashboardUrl: `${baseUrl}/admin/dashboard/`,
      feedAdminUrl: `${baseUrl}/admin/feed/`,
      adminRootUrl: `${baseUrl}/admin/`,
    });
  }

  for (const orgId of parseOrgIds(process.env.LINKEDIN_COMPANY_ORG_IDS || '')) {
    const known = COMPANY_PAGES.find((p) => p.orgId === orgId);
    addPage(
      known || {
        name: `Company Page (${orgId})`,
        slug: orgId,
        orgId,
        adminUrl: `https://www.linkedin.com/company/${orgId}/admin/page-posts/published/`,
        dashboardUrl: `https://www.linkedin.com/company/${orgId}/admin/dashboard/`,
        feedAdminUrl: `https://www.linkedin.com/company/${orgId}/admin/feed/`,
        adminRootUrl: `https://www.linkedin.com/company/${orgId}/admin/`,
      }
    );
  }

  if (pages.length === 0 && customUrls.length === 0) {
    for (const def of COMPANY_PAGES) {
      addPage(def);
    }
  }

  return pages;
}

async function waitForAutoSignInIfNeeded(page, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const currentUrl = page.url();
    if (!/\/(uas\/)?login/i.test(currentUrl)) {
      return;
    }

    const state = await page
      .evaluate(() => {
        const text = (document.body?.innerText || '').toLowerCase();
        const hasPasswordForm = Boolean(document.querySelector('input#username, input#password, form[action*="login-submit"]'));
        const isAutoSigningIn =
          text.includes('signing you in') ||
          text.includes('remain on this page') ||
          text.includes('cancel sign in');
        return { hasPasswordForm, isAutoSigningIn };
      })
      .catch(() => ({ hasPasswordForm: false, isAutoSigningIn: true }));

    // If an interactive password form is shown (and not the auto-signin screen), fail fast
    if (state.hasPasswordForm && !state.isAutoSigningIn) {
      return;
    }

    await page.waitForTimeout(500);
  }
}

async function assertLinkedInAuthenticated(page, contextLabel) {
  await waitForAutoSignInIfNeeded(page, 15000);
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});

  const currentUrl = page.url();
  if (currentUrl.includes('/checkpoint/') || currentUrl.includes('/challenge')) {
    throw new Error(
      `LinkedIn security checkpoint triggered on ${contextLabel} (${currentUrl}). Re-run \`npm run linkedin:login\` or configure official Community Management API (LINKEDIN_ORG_ID).`
    );
  }

  const hasLoginForm =
    (await page
      .locator('input#username, form[action*="login"], a[href*="/login"]:text-is("Sign in")')
      .count()
      .catch(() => 0)) > 0;
  if (isAuthWallUrl(currentUrl) || hasLoginForm) {
    throw new Error(
      `Session redirected to LinkedIn auth wall (${currentUrl}) while opening ${contextLabel}.`
    );
  }
}

function buildBrowserUserAgent(chromiumVersion, platform = process.platform) {
  if (process.env.LINKEDIN_USER_AGENT) {
    return process.env.LINKEDIN_USER_AGENT.trim();
  }
  const major = String(chromiumVersion || '131').split('.')[0] || '131';
  if (platform === 'linux') {
    return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
  }
  if (platform === 'win32') {
    return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
  }
  return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}

function parseOrgIds(rawOrgId) {
  if (!rawOrgId || typeof rawOrgId !== 'string') return [];
  return Array.from(
    new Set(
      rawOrgId
        .split(/[,\s]+/)
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );
}

function parseProxyUrl(rawProxyUrl) {
  if (!rawProxyUrl || typeof rawProxyUrl !== 'string' || !rawProxyUrl.trim()) {
    return undefined;
  }
  try {
    const parsed = new URL(rawProxyUrl.trim());
    const proxy = { server: `${parsed.protocol}//${parsed.host}` };
    if (parsed.username) proxy.username = decodeURIComponent(parsed.username);
    if (parsed.password) proxy.password = decodeURIComponent(parsed.password);
    return proxy;
  } catch (err) {
    console.warn(`⚠️ Ignoring invalid LINKEDIN_PROXY_URL: ${err.message}`);
    return undefined;
  }
}

function extractTimezoneFromStorageState(authFile) {
  const envTz = process.env.LINKEDIN_TIMEZONE;
  const candidates = [];
  if (envTz && envTz.trim()) {
    candidates.push(envTz.trim());
  }
  try {
    const state = JSON.parse(fs.readFileSync(authFile, 'utf8'));
    const tzCookie = (state.cookies || []).find((c) => c && c.name === 'timezone' && c.value);
    if (tzCookie) {
      candidates.push(decodeURIComponent(String(tzCookie.value).trim()));
    }
  } catch {
    // ignore unreadable auth file
  }

  for (const tz of candidates) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return tz;
    } catch {
      // ignore invalid IANA timezone name
    }
  }
  return undefined;
}

async function saveDebugScreenshot(page, fileName, debugDir = DEBUG_DIR) {
  try {
    if (!fs.existsSync(debugDir)) {
      fs.mkdirSync(debugDir, { recursive: true });
    }
    const targetPath = path.join(debugDir, fileName);
    await page.screenshot({ path: targetPath, fullPage: false });
    console.log(`   📸 Saved debug screenshot: ${path.relative(path.resolve(__dirname, '..'), targetPath)}`);
  } catch (err) {
    console.warn(`   ⚠️ Failed to capture debug screenshot (${fileName}): ${err.message}`);
  }
}

async function findVisibleLocator(root, selectors, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const selector of selectors) {
      const locator = root.locator(selector).first();
      try {
        if (await locator.isVisible()) {
          return locator;
        }
      } catch {
        // Ignore transient detached/navigation errors while polling
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}

async function dismissBlockingOverlays(page) {
  const safeDismissSelectors = [
    'button[action-type="ACCEPT"]',
    'button[data-control-name="ga-cookie.consent.accept.v4"]',
    'button:text-is("Accept")',
    'button:text-is("Got it")',
    'button:text-is("Not now")',
  ];

  for (const selector of safeDismissSelectors) {
    try {
      const btn = page.locator(selector).first();
      if (await btn.isVisible()) {
        await btn.click({ timeout: 1500 });
        await page.waitForTimeout(300);
      }
    } catch {
      // ignore non-critical overlays
    }
  }

  // Close non-composer announcement/feedback dialogs that may intercept clicks
  try {
    const dialogs = page.locator('[role="dialog"], .artdeco-modal');
    const count = await dialogs.count();
    for (let i = 0; i < count; i++) {
      const dialog = dialogs.nth(i);
      const isComposer = (await dialog.locator('[contenteditable="true"], [role="textbox"], div.ql-editor').count()) > 0;
      if (isComposer) continue;

      const closeBtn = dialog.locator('button[aria-label="Dismiss"], button[data-test-modal-close-btn], button[aria-label="Close"]').first();
      if (await closeBtn.isVisible().catch(() => false)) {
        await closeBtn.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(300);
      }
    }
  } catch {
    // ignore non-critical overlays
  }
}

async function clickFirstVisible(locators, timeoutMs = 4000) {
  for (const locator of locators) {
    const candidate = locator.filter({ visible: true }).first();
    try {
      await candidate.waitFor({ state: 'visible', timeout: timeoutMs });
      await candidate.click();
      return true;
    } catch {
      // Try next locator
    }
  }
  return false;
}

async function waitForComposerEditor(page, timeoutMs = 9000) {
  const editor = page
    .locator(
      '.share-box-v2__modal div.ql-editor[contenteditable="true"], .share-box-v2__modal div[role="textbox"][contenteditable="true"], [role="dialog"] div.ql-editor[contenteditable="true"], [role="dialog"] div[role="textbox"][contenteditable="true"]'
    )
    .filter({ visible: true })
    .first();

  try {
    await editor.waitFor({ state: 'visible', timeout: timeoutMs });
    const modal = editor.locator(
      'xpath=ancestor::*[@role="dialog" or contains(@class, "share-box-v2__modal")][1]'
    );
    const hasModal = (await modal.count().catch(() => 0)) > 0;
    return {
      editor,
      modal: hasModal ? modal : page,
    };
  } catch {
    return null;
  }
}

async function openCompanyPostModal(page, comp, debugDir = DEBUG_DIR) {
  const candidateUrls = Array.from(
    new Set([comp.adminUrl, comp.dashboardUrl, comp.feedAdminUrl, comp.adminRootUrl].filter(Boolean))
  );

  for (const targetUrl of candidateUrls) {
    console.log(`   Navigating to admin view: ${targetUrl}...`);
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
    try {
      await assertLinkedInAuthenticated(page, comp.name);
    } catch (authErr) {
      await saveDebugScreenshot(page, `company-${comp.orgId}-auth-wall.png`, debugDir);
      throw authErr;
    }

    const landedUrl = page.url();
    if (!landedUrl.includes('/admin')) {
      console.warn(`   ⚠️ Redirected away from /admin to ${landedUrl}. Account may lack Admin role for ${comp.name}.`);
    }

    await dismissBlockingOverlays(page);

    // Strategy 1: Direct "Start a post" / "Create a post" trigger on Company Admin page
    const clickedDirect = await clickFirstVisible(
      [
        page.getByRole('button', { name: /^(start|create|share) a post/i }),
        page.locator('button.share-box-feed-entry__trigger'),
        page.locator('[role="button"]:has-text("Start a post"), [role="button"]:has-text("Create a post")'),
      ],
      6000
    );
    if (clickedDirect) {
      console.log('   Clicked direct post trigger, waiting for composer...');
      const composer = await waitForComposerEditor(page, 9000);
      if (composer) return composer;
    }

    // Strategy 2: Sidebar/toolbar "Create" button -> "Start a post" menu item
    const clickedCreate = await clickFirstVisible(
      [
        page.getByRole('button', { name: /^create$/i }),
        page.locator('button:text-is("Create"), a:text-is("Create"), [role="button"]:text-is("Create"), button[aria-label="Create"]'),
      ],
      4000
    );
    if (clickedCreate) {
      console.log('   Clicked "Create" menu button...');
      await page.waitForTimeout(800);

      const immediateComposer = await waitForComposerEditor(page, 2000);
      if (immediateComposer) return immediateComposer;

      const clickedMenuOption = await clickFirstVisible(
        [
          page.getByRole('menuitem', { name: /^(start|create) a post/i }),
          page.getByRole('button', { name: /^(start|create) a post/i }),
          page.locator('[role="dialog"] button:has-text("Start a post"), [role="menu"] :text-is("Start a post")'),
          page.getByText('Start a post', { exact: true }),
          page.getByText('Create a post', { exact: true }),
        ],
        4000
      );
      if (clickedMenuOption) {
        console.log('   Selected "Start a post" from Create menu...');
        const composer = await waitForComposerEditor(page, 9000);
        if (composer) return composer;
      }
    }
  }

  const pageTitle = await page.title().catch(() => 'unknown');
  const visibleButtons = await page
    .evaluate(() =>
      Array.from(document.querySelectorAll('button, a[role="button"], [role="button"]'))
        .filter((el) => el.offsetParent !== null)
        .map((el) => (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' '))
        .filter(Boolean)
        .slice(0, 20)
    )
    .catch(() => []);
  console.warn(`   🔎 Landed URL: ${page.url()} | Title: ${pageTitle}`);
  console.warn(`   🔎 Visible controls: ${JSON.stringify(visibleButtons)}`);
  await saveDebugScreenshot(page, `company-${comp.orgId}-no-composer.png`, debugDir);

  throw new Error(`Could not open post composer on ${comp.name} (landed on ${page.url()}).`);
}

async function enterComposerText(page, editor, cleanText) {
  await editor.click();
  await page.waitForTimeout(300);

  const lines = cleanText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length > 0) {
      await page.keyboard.insertText(lines[i]);
    }
    if (i < lines.length - 1) {
      await page.keyboard.press('Enter');
    }
  }
  await page.waitForTimeout(700);

  let enteredLength = await editor.evaluate((el) => (el.innerText || el.textContent || '').trim().length);
  if (enteredLength < Math.min(50, cleanText.length)) {
    await editor.fill(cleanText);
    await page.waitForTimeout(700);
    enteredLength = await editor.evaluate((el) => (el.innerText || el.textContent || '').trim().length);
  }
  if (enteredLength < Math.min(50, cleanText.length)) {
    throw new Error(`Editor text verification failed (entered ${enteredLength} chars)`);
  }
}

async function postToCompanyPagesWithPlaywright(postText, pages = COMPANY_PAGES, options = {}) {
  const hydration = hydrateLinkedInAuthSession(options);
  const debugDir = options.debugDir || DEBUG_DIR;

  if (!hydration.valid) {
    if (hydration.source === 'none') {
      console.log(`ℹ️  Skipping Playwright company page posting: ${hydration.error}`);
      return { successCount: 0, totalPages: pages.length, attempted: false, authFailed: true, reason: hydration.error };
    }
    console.error(`❌ Invalid or expired LinkedIn session: ${hydration.error}`);
    console.error('💡 Refresh your session with `npm run linkedin:login` and update the GitHub Secret LINKEDIN_AUTH_JSON.');
    return { successCount: 0, totalPages: pages.length, attempted: true, authFailed: true, reason: hydration.error };
  }

  const authFile = hydration.authPath;

  console.log('\n🎭 Starting Playwright automated company page poster...');
  console.log(`📋 Target Company Pages (${pages.length}):`);
  pages.forEach((p, idx) => console.log(`   ${idx + 1}. ${p.name} (${p.orgId})`));

  // Browser launch mode (headed by default for local reliability, headless in CI or when specified)
  const hasHeadedFlag = process.argv.includes('--headed') || process.env.HEADED === 'true';
  const hasHeadlessFlag = process.argv.includes('--headless') || process.env.HEADLESS === 'true';
  const isHeadless = options.headless !== undefined
    ? options.headless
    : (hasHeadlessFlag || (process.env.CI === 'true' && !hasHeadedFlag));

  console.log(`🖥️  Browser mode: ${isHeadless ? 'HEADLESS' : 'HEADED (visible window)'}`);

  const proxyConfig = parseProxyUrl(options.proxyUrl !== undefined ? options.proxyUrl : process.env.LINKEDIN_PROXY_URL);
  if (proxyConfig) {
    console.log(`🌐 Using Playwright proxy: ${proxyConfig.server}`);
  }

  const browser = await chromium.launch({
    headless: isHeadless,
    slowMo: isHeadless ? 30 : 100,
    ...(proxyConfig ? { proxy: proxyConfig } : {}),
    args: [
      '--disable-blink-features=AutomationControlled',
      ...(isHeadless
        ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
        : ['--start-maximized']),
    ],
  });

  let successCount = 0;
  let authFailed = false;

  try {
    const userAgent = options.userAgent || (await resolveStealthUserAgent(browser));
    const timezoneId = extractTimezoneFromStorageState(authFile);
    const context = await browser.newContext({
      storageState: authFile,
      viewport: isHeadless ? { width: 1280, height: 800 } : null,
      locale: 'en-US',
      ...(timezoneId ? { timezoneId } : {}),
      userAgent,
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    });

    const page = await context.newPage();

    if (!options.skipFeedWarmup) {
      console.log('🔐 Verifying LinkedIn session on feed...');
      try {
        await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded', timeout: 35000 });
        await assertLinkedInAuthenticated(page, 'LinkedIn Feed');
      } catch (feedErr) {
        console.error(`❌ ${feedErr.message}`);
        await saveDebugScreenshot(page, 'feed-auth-error.png', debugDir);
        return {
          successCount: 0,
          totalPages: pages.length,
          attempted: true,
          authFailed: true,
          reason: feedErr.message,
        };
      }
    }

    const cleanText = sanitizeForLinkedIn(postText);

    // Post to each company page
    for (let i = 0; i < pages.length; i++) {
      const comp = pages[i];
      console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`🏢 [${i + 1}/${pages.length}] Target Company Page: ${comp.name}`);
      console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

      if (i > 0 && !options.skipInterPageDelay) {
        console.log('   ⏳ Waiting 12s before posting to next company page to avoid rate limits...');
        await page.waitForTimeout(12000);
      }

      try {
        const { modal, editor } = await openCompanyPostModal(page, comp, debugDir);

        console.log('   Focusing post editor and inserting content...');
        await enterComposerText(page, editor, cleanText);
        await editor.evaluate((el) => {
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }).catch(() => {});

        const postBtn = modal
          .locator('button.share-actions__primary-action, button[aria-label="Post"]')
          .or(modal.getByRole('button', { name: /^post$/i }))
          .filter({ visible: true })
          .first();
        await postBtn.waitFor({ state: 'visible', timeout: 8000 });

        let isPostReady = false;
        for (let attempt = 0; attempt < 16; attempt++) {
          isPostReady = await postBtn.evaluate((btn) => !btn.disabled && btn.getAttribute('aria-disabled') !== 'true').catch(() => false);
          if (isPostReady) break;
          if (attempt === 5) {
            await page.keyboard.press('Space');
            await page.keyboard.press('Backspace');
          }
          await page.waitForTimeout(500);
        }

        if (!isPostReady) {
          await saveDebugScreenshot(page, `company-${comp.orgId}-post-disabled.png`, debugDir);
          throw new Error(`"Post" button remained disabled after inserting content on ${comp.name}.`);
        }

        const shareApiFailures = [];
        const onResponse = (res) => {
          const req = res.request();
          const url = res.url();
          if (
            req.method() === 'POST' &&
            (url.includes('/voyager/api/contentcreation/') ||
              url.includes('/normShares') ||
              url.includes('/ugcPosts')) &&
            res.status() >= 400
          ) {
            shareApiFailures.push(`${res.status()} ${url}`);
          }
        };
        page.on('response', onResponse);

        console.log('   🚀 Submitting post to ' + comp.name + '...');
        try {
          await postBtn.click();

          console.log('   ⏳ Waiting for post publication confirmation...');
          let isPublished = false;
          let publishError = null;

          for (let waitStep = 0; waitStep < 50; waitStep++) {
            await page.waitForTimeout(500);

            const editorStillVisible = await editor.isVisible().catch(() => false);
            const feedback = await page.evaluate(() => {
              const alerts = Array.from(document.querySelectorAll('.artdeco-toast-item, .artdeco-inline-feedback, [role="alert"]'))
                .map((a) => (a.innerText || '').trim().toLowerCase())
                .filter(Boolean);
              const hasSuccess = alerts.some((t) =>
                t.includes('post successful') || t.includes('shared') || t.includes('published') || t.includes('view post')
              );
              const errorText = alerts.find((t) =>
                t.includes('something went wrong') || t.includes('couldn\'t share') || t.includes('failed') || t.includes('unable to')
              );
              return { hasSuccess, errorText: errorText || null };
            }).catch(() => ({ hasSuccess: false, errorText: null }));

            if (feedback.errorText) {
              publishError = feedback.errorText;
              break;
            }

            if (feedback.hasSuccess || !editorStillVisible) {
              isPublished = true;
              break;
            }
          }

          if (publishError) {
            await saveDebugScreenshot(page, `company-${comp.orgId}-publish-error.png`, debugDir);
            throw new Error(`LinkedIn displayed error toast on ${comp.name}: ${publishError}`);
          }

          if (!isPublished) {
            await saveDebugScreenshot(page, `company-${comp.orgId}-publish-timeout.png`, debugDir);
            const errDetails = shareApiFailures.length > 0 ? ` (${shareApiFailures.join('; ')})` : '';
            throw new Error(`Composer did not close or publish confirmation timed out on ${comp.name}${errDetails}.`);
          }
        } finally {
          page.off('response', onResponse);
        }

        if (shareApiFailures.length > 0) {
          await saveDebugScreenshot(page, `company-${comp.orgId}-share-api-error.png`, debugDir);
          throw new Error(`LinkedIn web share API returned error: ${shareApiFailures.join(', ')}`);
        }

        console.log(`   ✅ Successfully published post to company page "${comp.name}"!`);
        successCount++;
      } catch (err) {
        console.error(`   ❌ Failed to post on "${comp.name}":`, err.message);
        if (err.message.includes('auth wall') || err.message.includes('checkpoint')) {
          authFailed = true;
          break;
        }
        // Attempt to dismiss modal if stuck
        try {
          await page.keyboard.press('Escape');
          const discardBtn = page.locator('button:text-is("Discard"), button:has-text("Discard")').first();
          if (await discardBtn.isVisible().catch(() => false)) {
            await discardBtn.click();
          }
        } catch (_) {}
      }
    }

    // Save updated session state
    try {
      await context.storageState({ path: authFile });
    } catch (_) {}

  } finally {
    await browser.close().catch(() => {});
  }

  return { successCount, totalPages: pages.length, attempted: true, authFailed };
}

// ─── Main Execution ──────────────────────────────────────────

async function runSinglePostingCycle() {
  if (!GEMINI_API_KEY) {
    throw new Error('Missing GEMINI_API_KEY environment variable');
  }

  console.log('\n🚀 Starting LinkedIn Post Cycle...');
  console.log(`⏰ Current Timestamp: ${new Date().toISOString()}`);
  console.log('═'.repeat(65));
  if (DRY_RUN) console.log('⚠️  DRY RUN MODE - will not publish to LinkedIn\n');
  if (IS_LONG) {
    console.log('📝 Long-form mode active (1,100-1,500 characters, high-engagement layout)\n');
  } else {
    console.log('📝 Compact mode active (700-950 characters)\n');
  }

  // 1. Generate single post with Gemini AI
  console.log('🤖 Generating LinkedIn post with Gemini AI...');
  const post = await generatePostWithGemini();

  console.log('\n📄 Generated LinkedIn Post:');
  console.log('─'.repeat(65));
  console.log(sanitizeForLinkedIn(post));
  console.log('─'.repeat(65));
  console.log(`Length: ${post.length} chars`);

  if (DRY_RUN) {
    console.log('\n✅ LinkedIn DRY RUN complete. Post successfully generated!');
    console.log('\n📋 Configured Target Destinations:');
    if (!COMPANY_PAGES_ONLY && LINKEDIN_ACCESS_TOKEN && (LINKEDIN_PERSON_ID || LINKEDIN_ORG_ID)) {
      console.log('   🔹 LinkedIn REST API targets:');
      if (LINKEDIN_PERSON_ID) console.log(`      - Personal Profile (urn:li:person:${LINKEDIN_PERSON_ID})`);
      for (const orgId of parseOrgIds(LINKEDIN_ORG_ID)) {
        console.log(`      - Organization (urn:li:organization:${orgId})`);
      }
    }
    if (!SKIP_COMPANY_PAGES) {
      const sessionStatus = hydrateLinkedInAuthSession();
      console.log(`   🔹 Playwright Company Pages (local session cookie: ${sessionStatus.valid ? 'PRESENT' : `MISSING/EXPIRED - ${sessionStatus.error}`}):`);
      resolveCompanyPages().forEach((p, idx) => console.log(`      ${idx + 1}. ${p.name} (${p.adminUrl})`));
    }
    return;
  }

  let totalPublished = 0;
  const publishedOrgIds = new Set();

  // 2. Discover and publish to configured LinkedIn REST API accounts
  if (!COMPANY_PAGES_ONLY) {
    const accounts = [];

    // Primary Account
    if (LINKEDIN_ACCESS_TOKEN && (LINKEDIN_PERSON_ID || LINKEDIN_ORG_ID)) {
      accounts.push({
        token: LINKEDIN_ACCESS_TOKEN,
        personId: LINKEDIN_PERSON_ID,
        orgIds: parseOrgIds(LINKEDIN_ORG_ID),
        name: 'Primary Account'
      });
    }

    // Additional Accounts (e.g., LINKEDIN_ACCESS_TOKEN_2, _3, etc.)
    let idx = 2;
    while (process.env[`LINKEDIN_ACCESS_TOKEN_${idx}`]) {
      const pId = process.env[`LINKEDIN_PERSON_ID_${idx}`];
      const oIds = parseOrgIds(process.env[`LINKEDIN_ORG_ID_${idx}`]);
      if (pId || oIds.length > 0) {
        accounts.push({
          token: process.env[`LINKEDIN_ACCESS_TOKEN_${idx}`],
          personId: pId,
          orgIds: oIds,
          name: `Account ${idx}`
        });
      }
      idx++;
    }

    if (accounts.length > 0) {
      console.log(`\n📤 Publishing post via REST API to ${accounts.length} LinkedIn account(s)...`);

      for (const acc of accounts) {
        console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
        console.log(`➡️  Target Account (REST API): ${acc.name}`);
        console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

        // Target URNs for this account
        const targets = [];
        if (acc.personId) targets.push({ type: 'Personal Profile', urn: `urn:li:person:${acc.personId}` });
        for (const orgId of acc.orgIds) {
          targets.push({ type: 'Company Page', urn: `urn:li:organization:${orgId}`, orgId });
        }

        for (let i = 0; i < targets.length; i++) {
          const target = targets[i];
          if (i > 0) {
            console.log('   ⏳ Waiting 10s before publishing to next target...');
            await new Promise(r => setTimeout(r, 10000));
          }

          try {
            console.log(`\n   Posting to ${target.type} (${target.urn})...`);
            const res = await postToLinkedIn(post, target.urn, acc.token);
            console.log(`   ✅ Successfully posted! Post ID: ${res.postId}`);
            totalPublished++;
            if (target.orgId) {
              publishedOrgIds.add(String(target.orgId));
            }
          } catch (err) {
            if (err.message.includes('AUTHENTICATION_FAILED') || err.message.includes('RESTRICTED_MEMBER') || err.message.includes('401')) {
              console.warn(`   ⚠️ Authentication failed for ${acc.name} (${target.type}): Account token is expired or restricted.`);
              console.warn(`   💡 Run 'npm run linkedin:auth' to re-authenticate this account.`);
            } else {
              console.error(`   ❌ Failed to post to ${target.type}: ${err.message}`);
            }
          }
        }
      }
    }
  }

  // 3. Publish to remaining Company Pages via Playwright
  let companyPagesFailed = false;
  if (!SKIP_COMPANY_PAGES) {
    const pagesForPlaywright = resolveCompanyPages(publishedOrgIds);
    if (pagesForPlaywright.length > 0) {
      const pwResult = await postToCompanyPagesWithPlaywright(post, pagesForPlaywright);
      totalPublished += pwResult.successCount;
      if (pwResult.successCount < pwResult.totalPages && (COMPANY_PAGES_ONLY || process.env.CI === 'true' || pwResult.attempted)) {
        companyPagesFailed = true;
      }
    }
  }

  if (companyPagesFailed) {
    console.error('\n❌ Company page posting did not complete for all configured company pages.');
    if (!LOOP_INTERVAL_MINUTES) {
      process.exit(1);
    }
  }

  if (totalPublished > 0) {
    console.log(`\n🎉 Successfully published post to LinkedIn (${totalPublished} destination(s))!`);
  } else {
    console.error('\n❌ No posts were published successfully.');
    if (!LOOP_INTERVAL_MINUTES) {
      process.exit(1);
    }
  }

  console.log('\n✅ LinkedIn posting complete!');
}

async function main() {
  if (!GEMINI_API_KEY) {
    console.error('❌ Missing GEMINI_API_KEY environment variable');
    process.exit(1);
  }

  if (LOOP_INTERVAL_MINUTES) {
    console.log(`🔁 Hourly continuous loop mode enabled: running every ${LOOP_INTERVAL_MINUTES} minutes.`);
    while (true) {
      try {
        await runSinglePostingCycle();
      } catch (err) {
        console.error('❌ Cycle encountered an error:', err.message || err);
      }
      const nextTime = new Date(Date.now() + LOOP_INTERVAL_MINUTES * 60 * 1000).toLocaleTimeString();
      console.log(`\n⏳ Next hourly cycle will run in ${LOOP_INTERVAL_MINUTES} minutes (at ${nextTime}). Sleeping...`);
      await new Promise(r => setTimeout(r, LOOP_INTERVAL_MINUTES * 60 * 1000));
    }
  } else {
    await runSinglePostingCycle();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('❌ Fatal error:', err);
    process.exit(1);
  });
}

module.exports = {
  COMPANY_PAGES,
  assertLinkedInAuthenticated,
  buildBrowserUserAgent,
  buildStorageStateFromLiAt,
  enforceAllowedLinks,
  enterComposerText,
  extractTimezoneFromStorageState,
  hydrateLinkedInAuthSession,
  isAuthWallUrl,
  openCompanyPostModal,
  parseOrgIds,
  parseProxyUrl,
  parseStorageState,
  postToCompanyPagesWithPlaywright,
  resolveCompanyPages,
  sanitizeForLinkedIn,
  waitForAutoSignInIfNeeded,
};
