#!/usr/bin/env node
/**
 * Multi-Source Remote Frontend Developer Job Scraper (Public APIs & Feeds)
 *
 * Public No-Auth APIs & Feeds:
 *  1. RemoteFirstJobs API (multi-keyword + recent feed)
 *  2. Remote OK API (/api + frontend/react/dev/js/ts/vue/angular tags)
 *  3. Jobicy Unified Jobs API (https://jobicy.com/api/jobs with cursor pagination)
 *  4. Remotive API (?category=software-dev)
 *  5. Himalayas API (multi-keyword search + /jobs/api cursor feed)
 *  6. Arbeitnow API (full pagination, remote=true)
 *  7. We Work Remotely RSS (front-end, programming, full-stack, and all-remote feeds)
 *  8. Working Nomads API (https://www.workingnomads.com/api/exposed_jobs/)
 *  9. 4DayWeek.io API (https://4dayweek.io/api/v2/jobs?work_arrangement=remote)
 * 10. Landing.jobs API (https://landing.jobs/api/v1/jobs, remote=true)
 * 11. RealWorkFromAnywhere RSS (https://www.realworkfromanywhere.com/rss.xml)
 * 12. VueJobs RSS (https://vuejobs.com/feed, strictly verified remote)
 * 13. NoDesk RSS (https://nodesk.co/remote-jobs/index.xml)
 * 14. CryptocurrencyJobs RSS (https://cryptocurrencyjobs.co/index.xml, strictly verified remote)
 * 15. Direct Company Public ATS APIs (Greenhouse, Ashby, Lever)
 *
 * Strict Frontend Filtering:
 * - Title MUST match frontend / core frontend UI frameworks
 * - Title MUST NOT match Full Stack, Backend, or non-frontend stacks
 * - MUST NOT be Hybrid, On-site, or In-office
 * - Age <= 30 days
 * - Auto-enriches all new jobs with fast regex metadata
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { extractTags } = require('./enrich-jobs-ai.js');

// ─── Config & Paths ───────────────────────────────────────────────────
const DB_FILE = path.join(__dirname, '..', 'data', 'jobs.json');
const STATE_FILE = path.join(__dirname, '..', 'data', 'scraper-state.json');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// Targeted job IDs / slugs to strictly permanently exclude
const BLOCKED_TARGETS = [
  '58c63410',
  'eb615191',
  '1d9d3706'
];

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/html, application/xhtml+xml, application/xml;q=0.9, */*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9'
};

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'ref', 'refid', 'trackingid', 'trk', 'position', 'pagenum', 'gh_src', 'lever-source'
]);

const REGION_DISPLAY_NAMES = typeof Intl !== 'undefined' && Intl.DisplayNames
  ? new Intl.DisplayNames(['en'], { type: 'region' })
  : null;

// Verified public ATS board slugs for remote-first and major tech employers
const ATS_BOARDS = {
  greenhouse: [
    'gitlab', 'vercel', 'coinbase', 'datadog', 'cloudflare', 'figma', 'stripe',
    'netlify', 'grafanalabs', 'canonical', 'elastic', 'mongodb', 'anthropic',
    'airtable', 'cockroachlabs', 'sourcegraph91', 'mixpanel', 'reddit', 'discord',
    'twitch', 'contentful', 'algolia', 'launchdarkly', 'fastly', 'gusto', 'brex',
    'mercury', 'lattice', 'calendly', 'tailscale', 'mozilla', 'duolingo', 'roblox',
    'airbnb', 'lyft', 'pinterest', 'dropbox', 'asana', 'chime', 'affirm',
    'robinhood', 'okta', 'zscaler', 'intercom', 'hubspotjobs', 'block', 'twilio',
    'scaleai', 'databricks'
  ],
  ashby: [
    'posthog', 'linear', 'supabase', 'ramp', 'notion', 'sentry', 'replit', 'coder',
    'resend', 'clerk', 'inngest', 'modal', 'sanity', 'oyster', 'render', 'railway',
    'neon', 'mintlify', 'workos'
  ],
  lever: [
    'wealthfront', 'mistplay', 'binance'
  ]
};

// ─── Helpers ──────────────────────────────────────────────────────────
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateId(url) {
  return crypto.createHash('sha256').update(url).digest('hex');
}

function generateSlug(title, company, id) {
  const cleanTitle = (title || 'frontend-developer')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const cleanCompany = (company || 'company')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${cleanTitle}-${cleanCompany}-${(id || '').substring(0, 8)}`;
}

function stripCdata(value) {
  if (!value) return '';
  return String(value)
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .trim();
}

function decodeHtmlEntities(text) {
  if (!text) return '';
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&nbsp;/g, ' ');
}

function cleanHtmlText(html) {
  if (!html) return '';
  return decodeHtmlEntities(stripCdata(html))
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .trim();
}

function normalizeUrlKey(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    const kept = new URLSearchParams();
    for (const [k, v] of parsed.searchParams.entries()) {
      if (!TRACKING_QUERY_PARAMS.has(k.toLowerCase())) {
        kept.append(k, v);
      }
    }
    const qs = kept.toString();
    const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.origin.toLowerCase()}${cleanPath}${qs ? `?${qs}` : ''}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

function isFreshDate(dateInput) {
  if (!dateInput) return true;
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return true;
  return (Date.now() - ts) <= THIRTY_DAYS_MS;
}

function isExplicitlyNonRemote(description = '', title = '', location = '') {
  const t = (title || '').trim();
  const loc = (location || '').toLowerCase();
  const d = (description || '').toLowerCase();

  if (/\b(hybrid|on-?site|relocation\s+provided|in-?office)\b/i.test(t)) return true;
  if (/\b(on-?site|hybrid|in-?office)\b/i.test(loc)) return true;

  if (!d) return false;
  if (
    /\bthis\s+(?:role|position)\s+is\s+(?:hybrid|on-?site|in-?office)\b/i.test(d) ||
    /\b(?:work|location|workplace)\s+(?:type|arrangement|model|schedule|environment|location)\s*[:\-]\s*(?:hybrid|on-?site|onsite|in-?office)\b/i.test(d) ||
    /\b(?:hybrid|on-?site|onsite)\s+(?:role|position|opportunity|schedule|model|policy|requirement|working|work\s+environment|office)\b/i.test(d) ||
    /\b(?:on-?site\s+or\s+hybrid|hybrid\s+or\s+on-?site|remote\s+or\s+hybrid|flexible\s+remote\s+and\s+hybrid|choose\s+between\s+remote,\s+hybrid|work-from-home,\s+hybrid,\s+or\s+work-from-the-office|remote,\s+hybrid,\s+or\s+on-?site)\b/i.test(d) ||
    /\bhybrid\s+work(?:ing)?\s+(?:model|practices?|options?|arrangement|schedule)\b/i.test(d) ||
    /\bhybrid,\s+[a-z]{3,}/i.test(d) ||
    /\bare\s+(?:onsite|on-?site|hybrid)\s+(?:monday|tuesday|wednesday|thursday|friday|\d+\s+days)\b/i.test(d) ||
    /\bbased\s+in\s+(?:an|our)\s+office\b/i.test(d) ||
    /\b\d+\s*(?:\+|\-\s*\d+)?\s*days?\s+(?:a|per)\s+week\s+(?:in|at|from)\s+(?:the\s+)?office\b/i.test(d) ||
    /\bon-?site\s+(?:presence|attendance)\s+(?:is\s+)?required\b/i.test(d) ||
    /\bin-?office\s+(?:days|perk|presence|attendance|requirement)\b/i.test(d)
  ) {
    return true;
  }
  return false;
}

/**
 * Strict filtering rules:
 * 1. Title MUST have "frontend" / "front-end" / "front end" or core UI technologies
 * 2. Title MUST NOT contain backend, fullstack, DevOps, QA, data/ML, analyst, chip/RTL, or ERP technologies
 * 3. Title, Location, and Description MUST NOT indicate Hybrid or On-site
 * 4. Must not match blocked IDs/slugs
 */
function isStrictFrontend(title, location = '', description = '', checkId = '') {
  if (!title) return false;
  const t = title.trim();

  // Check blocked targets
  if (checkId && BLOCKED_TARGETS.some((b) => checkId.includes(b))) return false;

  // 1. MUST contain frontend or pure UI frontend technologies
  const isFrontendRole = /(front[\s-]*end|react(\.js)?\b|next\.?js|vue(\.js)?\b|angular\b|svelte\b|ui\s+(developer|engineer)|web\s+developer|client[\s-]*side)/i.test(t);
  if (!isFrontendRole) return false;

  // 2. Negative filter: Backend, fullstack, hardware/chip, analyst, and non-frontend tech in title
  if (/(?:^|[^a-z0-9])c#(?![a-z0-9])/i.test(t)) return false;
  if (/\b(csharp|c-sharp)\b/i.test(t)) return false;
  if (/\b(python|flask|django|fastapi)\b/i.test(t)) return false;
  if (/\b(back[\s-]*end|backend|back\s+end)\b/i.test(t)) return false;
  if (/\b(full[\s-]*stack|fullstack|full\s+stack)\b/i.test(t)) return false;
  if (/\bjava\b(?!script)/i.test(t)) return false;
  if (/\b(spring[\s-]*boot|spring|j2ee|hibernate)\b/i.test(t)) return false;
  if (/(?:^|[^a-z0-9])\.net\b/i.test(t)) return false;
  if (/\b(dotnet|asp\.net|c\+\+|embedded|firmware)\b/i.test(t)) return false;
  if (/\b(php|laravel|symfony|codeigniter|wordpress)\b/i.test(t)) return false;
  if (/\b(ruby|rails)\b/i.test(t)) return false;
  if (/\b(golang|go\s+developer|go\s+engineer|rust)\b/i.test(t)) return false;
  if (/\b(node(\.js)?|nodejs|express(\.js)?|nest(\.js)?|nestjs)\b/i.test(t)) return false;
  if (/\b(mern|mean|lamp)\b/i.test(t)) return false;
  if (/\b(blazor|sharepoint|salesforce|sap|erp|odoo|netsuite)\b/i.test(t)) return false;
  if (/\b(devops|sre|sysadmin|infrastructure|kubernetes|docker|terraform|cloud\s+engineer|aws\s+cloud)\b/i.test(t)) return false;
  if (/\b(data\s+engineer|data\s+scientist|machine\s+learning|\bai\/ml\b|\bml\b|big\s+data|etl|database|dba|postgres|sql|mongodb)\b/i.test(t)) return false;
  if (/\b(qa\b|sdet|quality\s+assurance|test\s+engineer|test\s+automation)\b/i.test(t)) return false;
  if (/\b(chip\s+design|silicon|rtl|soc\s+integration|asic|fpga|verilog|vlsi)\b/i.test(t)) return false;
  if (/\banalyst\b|\bproduct\s+compliance\b|\binfrastructure\s+manager\b/i.test(t)) return false;
  if (/\bapplication\s+support\b/i.test(t)) return false;

  // 3. Negative filter: NO On-site / Hybrid / Relocation
  if (isExplicitlyNonRemote(description, t, location)) {
    return false;
  }

  // 4. Check description for non-frontend role labels
  if (description) {
    const d = description.toLowerCase();
    if (/\b(full[\s-]*stack engineer|full[\s-]*stack developer|backend engineer|backend developer|java developer|c# developer|\.net developer|python developer|django developer)\b/i.test(d)) {
      return false;
    }
  }

  return true;
}

function summarizeMultiCountry(rawValue = '') {
  const parts = rawValue
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 3) return rawValue.trim();

  const lower = rawValue.toLowerCase();
  if (parts.length >= 100) return 'Multi-Region';

  const hasEurope = /\b(germany|france|poland|spain|italy|netherlands|austria|sweden|united kingdom)\b/.test(lower);
  const hasLatam = /\b(brazil|mexico|colombia|argentina|chile|peru)\b/.test(lower);
  const hasApac = /\b(australia|india|japan|singapore|philippines|vietnam|indonesia)\b/.test(lower);
  const hasAfrica = /\b(nigeria|kenya|south africa|ghana|egypt|morocco)\b/.test(lower);

  if (hasEurope && hasAfrica && !hasLatam) return 'EMEA';
  if (hasEurope && !hasLatam && !hasApac) return 'Europe';
  if (hasLatam && !hasEurope && !hasApac) return 'LATAM';
  if (hasApac && !hasEurope && !hasLatam) return 'Asia-Pacific';
  if (hasAfrica && !hasEurope && !hasLatam) return 'Africa';
  return 'Multi-Region';
}

function isValidCompanyName(companyName = '', title = '') {
  const cleanCompany = decodeHtmlEntities(companyName).replace(/\s+/g, ' ').trim();
  const cleanTitle = decodeHtmlEntities(title).replace(/\s+/g, ' ').trim();
  if (!cleanCompany || cleanCompany.length < 2) return false;
  if (/^(unknown|unknown company|company|technology company|confidential|n\/a|none)$/i.test(cleanCompany)) {
    return false;
  }
  if (cleanTitle && cleanCompany.toLowerCase() === cleanTitle.toLowerCase()) {
    return false;
  }
  return true;
}

function normalizeLocationAndCountry(rawLocation = '', rawCountry = '') {
  const loc = decodeHtmlEntities(stripCdata(rawLocation)).trim();
  const ctry = decodeHtmlEntities(stripCdata(rawCountry)).trim();

  const isGlobalTerm = (v) => /^(worldwide|global|anywhere|anywhere in the world|remote\s*[-–]\s*(worldwide|global|anywhere)|remote\s*\((global|worldwide)\))$/i.test(v);
  const isGenericRemote = (v) => !v || /^(remote|100%\s*remote|fully\s*remote|work\s*from\s*anywhere|flexible)$/i.test(v);

  if (isGlobalTerm(ctry) || isGlobalTerm(loc)) {
    return { location: 'Remote - Global', country: 'Global' };
  }

  if (ctry && !isGenericRemote(ctry)) {
    const cleanCountry = summarizeMultiCountry(ctry);
    const cleanLoc = loc && !isGenericRemote(loc) ? summarizeMultiCountry(loc) : '';
    const finalLoc = cleanLoc
      ? (cleanLoc.toLowerCase().includes('remote') ? cleanLoc : `Remote - ${cleanLoc}`)
      : `Remote - ${cleanCountry}`;
    return { location: finalLoc, country: cleanCountry };
  }

  if (loc && !isGenericRemote(loc)) {
    const cleanLoc = summarizeMultiCountry(loc.replace(/^remote\s*[-–]\s*/i, '').trim());
    return {
      location: loc.toLowerCase().includes('remote') && !loc.includes(',') ? loc : `Remote - ${cleanLoc}`,
      country: cleanLoc || 'Remote'
    };
  }

  return { location: 'Remote', country: 'Remote' };
}

function parseRssTag(itemXml, tagName) {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = itemXml.match(regex);
  return match ? decodeHtmlEntities(stripCdata(match[1])) : '';
}

function parseRssItems(xml) {
  if (!xml) return [];
  return xml.split(/<item\b[^>]*>/i).slice(1).map((raw) => {
    const item = raw.split(/<\/item>/i)[0] || raw;
    return {
      title: parseRssTag(item, 'title'),
      link: parseRssTag(item, 'link'),
      guid: parseRssTag(item, 'guid'),
      pubDate: parseRssTag(item, 'pubDate'),
      region: parseRssTag(item, 'region'),
      location: parseRssTag(item, 'location'),
      company: parseRssTag(item, 'company') || parseRssTag(item, 'dc:creator'),
      description: parseRssTag(item, 'content:encoded') || parseRssTag(item, 'description'),
      raw: item
    };
  });
}

function splitTitleAtCompany(rawTitle) {
  const cleaned = decodeHtmlEntities(stripCdata(rawTitle)).replace(/\s+/g, ' ').trim();
  const atMatch = cleaned.match(/^(.+?)\s+at\s+([^|]+)$/i);
  if (atMatch) {
    const title = atMatch[1].replace(/\(\s*remote\s*\)/gi, '').trim();
    const company = atMatch[2].trim();
    return { title, company };
  }
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':');
    return {
      company: parts[0].trim(),
      title: parts.slice(1).join(':').trim()
    };
  }
  return { title: cleaned, company: '' };
}

function countryNameFromCode(code) {
  if (!code || typeof code !== 'string') return '';
  const upper = code.trim().toUpperCase();
  if (upper === 'UK') return 'United Kingdom';
  if (REGION_DISPLAY_NAMES && /^[A-Z]{2}$/.test(upper)) {
    try {
      return REGION_DISPLAY_NAMES.of(upper) || upper;
    } catch {
      return upper;
    }
  }
  return code.trim();
}

// ─── State & Database Management ──────────────────────────────────────
function loadState() {
  if (fs.existsSync(STATE_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      return {
        processedJobIds: Array.isArray(data.processedJobIds) ? data.processedJobIds : [],
        completedCountries: Array.isArray(data.completedCountries) ? data.completedCountries : []
      };
    } catch (_) {}
  }
  return { processedJobIds: [], completedCountries: [] };
}

function saveState(state) {
  try {
    if (Array.isArray(state.processedJobIds) && state.processedJobIds.length > 50000) {
      state.processedJobIds = state.processedJobIds.slice(-40000);
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (_) {}
}

function loadJobs() {
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      const now = Date.now();
      return raw.filter((j) => {
        const t = new Date(j.postedAt).getTime();
        return !isNaN(t) && (now - t) <= THIRTY_DAYS_MS;
      });
    } catch (_) {}
  }
  return [];
}

function saveJobs(jobs) {
  const now = Date.now();
  const fresh = jobs.filter((j) => {
    const t = new Date(j.postedAt).getTime();
    return !isNaN(t) && (now - t) <= THIRTY_DAYS_MS;
  });
  fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2) + '\n');
}

function normalizeTitleKey(title = '') {
  return decodeHtmlEntities(title)
    .toLowerCase()
    .replace(/\s*[-|]\s*remote\s*(work)?/gi, '')
    .replace(/\s*[-|]\s*trabajo\s*remoto/gi, '')
    .replace(/\s*[-|]\s*work\s*from\s*home/gi, '')
    .replace(/\s*\|\s*ref#?\d+/gi, '')
    .replace(/\s*ref#?\d+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildDedupeContext(jobs) {
  const existingApplyUrls = new Set();
  const existingNormUrls = new Set();
  const existingHashes = new Set();
  const existingTitleCompanyKeys = new Set();
  for (const job of jobs) {
    if (job.applyUrl) {
      existingApplyUrls.add(job.applyUrl);
      existingNormUrls.add(normalizeUrlKey(job.applyUrl));
    }
    if (job.sourceHash) {
      existingHashes.add(job.sourceHash);
    }
    const comp = (job.company?.name || '').toLowerCase().trim();
    const normTitle = normalizeTitleKey(job.title || '');
    if (comp && normTitle) {
      existingTitleCompanyKeys.add(`${comp}:::${normTitle}`);
    }
  }
  existingHashes._titleCompanyKeys = existingTitleCompanyKeys;
  return { existingApplyUrls, existingNormUrls, existingHashes, existingTitleCompanyKeys };
}

// ─── Job Normalizer & Saver ───────────────────────────────────────────
function buildAndSaveJob({
  title,
  companyName,
  applyUrl,
  description,
  location,
  country,
  logoUrl,
  companyWebsite,
  industry,
  postedAt
}, jobs, existingApplyUrls, existingHashes, state, sourceJobId = '', existingNormUrls = null) {
  if (!applyUrl || !applyUrl.trim().startsWith('http')) {
    return false;
  }

  if (postedAt && !isFreshDate(postedAt)) {
    return false;
  }

  if (!isStrictFrontend(title, location, description, sourceJobId || applyUrl)) {
    return false;
  }

  const cleanUrl = applyUrl.trim();
  const normUrl = normalizeUrlKey(cleanUrl);
  const sourceHash = generateId(cleanUrl);
  const normHash = generateId(normUrl);

  const cleanTitle = decodeHtmlEntities(title).replace(/\s+/g, ' ').trim();
  const cleanCompany = decodeHtmlEntities(companyName || '').replace(/\s+/g, ' ').trim();
  if (!isValidCompanyName(cleanCompany, cleanTitle)) {
    return false;
  }

  const normalizedLoc = normalizeLocationAndCountry(location, country);
  const tcKey = `${cleanCompany.toLowerCase()}:::${normalizeTitleKey(cleanTitle)}`;
  const tcSet = existingHashes._titleCompanyKeys;

  if (
    existingApplyUrls.has(cleanUrl) ||
    existingHashes.has(sourceHash) ||
    existingHashes.has(normHash) ||
    (existingNormUrls && existingNormUrls.has(normUrl)) ||
    (tcSet && tcSet.has(tcKey))
  ) {
    return false;
  }

  const companyDomain = cleanCompany.toLowerCase().replace(/[^a-z0-9]/g, '') + '.com';
  const jobSlug = generateSlug(cleanTitle, cleanCompany, sourceHash);
  const safeLogoUrl = logoUrl && !String(logoUrl).includes('logo.clearbit.com') ? logoUrl : null;

  const parsedPosted = postedAt ? new Date(postedAt) : new Date();
  const postedIso = Number.isNaN(parsedPosted.getTime()) ? new Date().toISOString() : parsedPosted.toISOString();

  const newJob = {
    id: sourceHash,
    title: cleanTitle,
    applyUrl: cleanUrl,
    description: description ? cleanHtmlText(description) : '',
    location: normalizedLoc.location,
    country: normalizedLoc.country,
    remoteType: 'REMOTE',
    postedAt: postedIso,
    sourceHash: sourceHash,
    company: {
      id: companyDomain.split('.')[0] || 'company',
      name: cleanCompany,
      logoUrl: safeLogoUrl,
      industry: industry || 'Technology',
      website: companyWebsite || null
    },
    slug: jobSlug
  };

  newJob.aiTags = extractTags(newJob);

  jobs.unshift(newJob);
  existingApplyUrls.add(cleanUrl);
  existingHashes.add(sourceHash);
  existingHashes.add(normHash);
  if (tcSet) tcSet.add(tcKey);
  if (existingNormUrls) existingNormUrls.add(normUrl);
  if (sourceJobId && state && Array.isArray(state.processedJobIds)) {
    state.processedJobIds.push(sourceJobId);
  }

  return true;
}

// ─── Network Helpers ──────────────────────────────────────────────────
async function fetchSafeText(url, options = {}) {
  try {
    const res = await fetch(url, {
      headers: { ...HEADERS, ...(options.headers || {}) },
      signal: AbortSignal.timeout(options.timeoutMs || 15000)
    });
    if (!res.ok) return { status: res.status, text: '' };
    const text = await res.text();
    return { status: res.status, text };
  } catch (_) {
    return { status: 0, text: '' };
  }
}

async function fetchSafeJson(url, options = {}) {
  try {
    const res = await fetch(url, {
      headers: { ...HEADERS, ...(options.headers || {}) },
      signal: AbortSignal.timeout(options.timeoutMs || 15000)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

async function runWithConcurrency(items, limit, worker) {
  const results = [];
  for (let i = 0; i < items.length; i += limit) {
    const batch = items.slice(i, i + limit);
    const batchResults = await Promise.all(batch.map(worker));
    results.push(...batchResults);
  }
  return results;
}

// ─── Source 1: RemoteFirstJobs API ────────────────────────────────────
async function scrapeRemoteFirstJobs(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [1/15] Scraping RemoteFirstJobs API (multi-keyword + recent feed)...');
  let added = 0;
  const queries = ['', 'frontend', 'react', 'vue', 'angular', 'typescript', 'next', 'ui'];

  for (const query of queries) {
    const maxPages = query ? 10 : 3;
    for (let page = 1; page <= maxPages; page++) {
      try {
        const qs = query ? `query=${encodeURIComponent(query)}&page=${page}` : `page=${page}`;
        const data = await fetchSafeJson(`https://remotefirstjobs.com/api/search-jobs?${qs}`);
        if (!data || !Array.isArray(data.jobs) || data.jobs.length === 0) break;

        let allExpired = true;
        for (const job of data.jobs) {
          const title = job.title || '';
          const company = job.company_name || '';
          const applyUrl = job.url || '';
          const description = job.description || job.body || '';
          const location = Array.isArray(job.locations) && job.locations.length > 0 ? job.locations.join(', ') : 'Global';
          const logo = job.company_logo || '';
          const publishedAt = job.published_at || '';

          if (isFreshDate(publishedAt)) allExpired = false;

          const saved = buildAndSaveJob({
            title,
            companyName: company,
            applyUrl,
            description,
            location,
            country: location,
            logoUrl: logo,
            postedAt: publishedAt
          }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

          if (saved) {
            added++;
            console.log(`  ✅ Saved: ${title} @ ${company}`);
          }
        }

        if (allExpired && data.jobs.length > 0) break;
      } catch (err) {
        console.log(`  ⚠️ RemoteFirstJobs error (${query || 'all'} p${page}): ${err.message}`);
        break;
      }
    }
  }
  console.log(`  ✨ RemoteFirstJobs completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 2: Remote OK API ──────────────────────────────────────────
async function scrapeRemoteOK(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [2/15] Scraping Remote OK API (/api + frontend/react/dev/js/ts/vue/angular tags)...');
  let added = 0;
  const endpoints = [
    'https://remoteok.com/api',
    'https://remoteok.com/api?tag=frontend',
    'https://remoteok.com/api?tag=react',
    'https://remoteok.com/api?tag=dev',
    'https://remoteok.com/api?tag=javascript',
    'https://remoteok.com/api?tag=typescript',
    'https://remoteok.com/api?tag=vue',
    'https://remoteok.com/api?tag=angular'
  ];

  for (const url of endpoints) {
    try {
      const data = await fetchSafeJson(url);
      if (!Array.isArray(data)) continue;

      for (const job of data.slice(1)) {
        const title = job.position || '';
        const company = job.company || '';
        const applyUrl = job.apply_url || job.url || `https://remoteok.com/remote-jobs/${job.id}`;
        const description = job.description || '';
        const location = job.location || 'Global';
        const logo = job.logo || '';
        const publishedAt = job.date || '';

        const saved = buildAndSaveJob({
          title,
          companyName: company,
          applyUrl,
          description,
          location,
          country: location,
          logoUrl: logo,
          postedAt: publishedAt
        }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

        if (saved) {
          added++;
          console.log(`  ✅ Saved: ${title} @ ${company}`);
        }
      }
      await sleep(250);
    } catch (err) {
      console.log(`  ⚠️ RemoteOK error for ${url}: ${err.message}`);
    }
  }
  console.log(`  ✨ RemoteOK completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 3: Jobicy Unified Jobs API ────────────────────────────────
async function scrapeJobicy(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [3/15] Scraping Jobicy Unified API (https://jobicy.com/api/jobs with cursor pagination)...');
  let added = 0;

  const processJobicyList = (list) => {
    let anyFresh = false;
    for (const job of list) {
      const publishedAt = job.pubDate || '';
      if (isFreshDate(publishedAt)) anyFresh = true;

      const title = job.jobTitle || '';
      const company = job.companyName || '';
      const applyUrl = job.url || '';
      const description = job.jobDescription || job.jobExcerpt || '';
      const location = job.jobGeo || 'Global';
      const logo = job.companyLogo || '';

      const saved = buildAndSaveJob({
        title,
        companyName: company,
        applyUrl,
        description,
        location,
        country: location,
        logoUrl: logo,
        postedAt: publishedAt
      }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

      if (saved) {
        added++;
        console.log(`  ✅ Saved: ${title} @ ${company}`);
      }
    }
    return anyFresh;
  };

  // Cursor-paginated unified dev & general feeds
  const cursorFeeds = [
    'https://jobicy.com/api/jobs?count=100&industry=dev',
    'https://jobicy.com/api/jobs?count=100'
  ];

  for (const baseUrl of cursorFeeds) {
    let cursor = null;
    for (let page = 1; page <= 15; page++) {
      try {
        const url = cursor ? `${baseUrl}&cursor=${encodeURIComponent(cursor)}` : baseUrl;
        const data = await fetchSafeJson(url);
        if (!data || !Array.isArray(data.jobs) || data.jobs.length === 0) break;

        const anyFresh = processJobicyList(data.jobs);
        if (!anyFresh || !data.hasMore || !data.nextCursor) break;
        cursor = data.nextCursor;
      } catch (err) {
        console.log(`  ⚠️ Jobicy error for ${baseUrl} (page ${page}): ${err.message}`);
        break;
      }
    }
  }

  // Targeted tag queries
  for (const tag of ['frontend', 'react', 'vue', 'angular', 'typescript']) {
    const data = await fetchSafeJson(`https://jobicy.com/api/jobs?count=100&tag=${encodeURIComponent(tag)}`);
    if (data && Array.isArray(data.jobs)) {
      processJobicyList(data.jobs);
    }
  }

  console.log(`  ✨ Jobicy completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 4: Remotive API ───────────────────────────────────────────
async function scrapeRemotive(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [4/15] Scraping Remotive API (?category=software-dev)...');
  let added = 0;
  try {
    const data = await fetchSafeJson('https://remotive.com/api/remote-jobs?category=software-dev');
    if (data && Array.isArray(data.jobs)) {
      for (const job of data.jobs) {
        const title = job.title || '';
        const company = job.company_name || '';
        const applyUrl = job.url || '';
        const description = job.description || '';
        const location = job.candidate_required_location || 'Worldwide';
        const logo = job.company_logo || '';
        const publishedAt = job.publication_date || '';

        const saved = buildAndSaveJob({
          title,
          companyName: company,
          applyUrl,
          description,
          location,
          country: location,
          logoUrl: logo,
          postedAt: publishedAt
        }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

        if (saved) {
          added++;
          console.log(`  ✅ Saved: ${title} @ ${company}`);
        }
      }
    }
  } catch (err) {
    console.log(`  ⚠️ Remotive error: ${err.message}`);
  }
  console.log(`  ✨ Remotive completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 5: Himalayas API ──────────────────────────────────────────
async function scrapeHimalayas(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [5/15] Scraping Himalayas API (expanded search + cursor feed)...');
  let added = 0;

  const saveHimalayasList = (list) => {
    let anyFresh = false;
    for (const job of list) {
      const publishedAt = job.pubDate ? new Date(job.pubDate * 1000).toISOString() : '';
      if (isFreshDate(publishedAt)) anyFresh = true;

      const title = job.title || '';
      const company = job.companyName || '';
      const applyUrl = job.applicationLink || job.guid || '';
      const description = job.description || job.excerpt || '';
      const location = Array.isArray(job.locationRestrictions) && job.locationRestrictions.length > 0
        ? job.locationRestrictions.join(', ')
        : 'Worldwide';
      const logo = job.companyLogo || '';

      const saved = buildAndSaveJob({
        title,
        companyName: company,
        applyUrl,
        description,
        location,
        country: location,
        logoUrl: logo,
        postedAt: publishedAt
      }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

      if (saved) {
        added++;
        console.log(`  ✅ Saved: ${title} @ ${company}`);
      }
    }
    return anyFresh;
  };

  // 1. Pull latest jobs from cursor feed (top 10 pages = 200 newest)
  let cursor = null;
  for (let page = 1; page <= 10; page++) {
    const url = cursor
      ? `https://himalayas.app/jobs/api?limit=20&cursor=${encodeURIComponent(cursor)}`
      : 'https://himalayas.app/jobs/api?limit=20';
    const data = await fetchSafeJson(url);
    if (!data || !Array.isArray(data.jobs) || data.jobs.length === 0) break;
    const anyFresh = saveHimalayasList(data.jobs);
    if (!anyFresh || !data.nextCursor) break;
    cursor = data.nextCursor;
  }

  // 2. Targeted keyword searches
  const queries = [
    'frontend', 'front-end', 'react', 'vue', 'angular',
    'nextjs', 'svelte', 'typescript', 'ui developer', 'ui engineer', 'web developer'
  ];

  for (const q of queries) {
    for (let page = 1; page <= 15; page++) {
      try {
        const url = `https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&page=${page}`;
        const data = await fetchSafeJson(url);
        if (!data || !Array.isArray(data.jobs) || data.jobs.length === 0) break;

        const anyFresh = saveHimalayasList(data.jobs);
        if (!anyFresh) break;
      } catch (err) {
        console.log(`  ⚠️ Himalayas error for ${q} (page ${page}): ${err.message}`);
        break;
      }
    }
  }
  console.log(`  ✨ Himalayas completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 6: Arbeitnow API ──────────────────────────────────────────
async function scrapeArbeitnow(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [6/15] Scraping Arbeitnow API (remote=true)...');
  let added = 0;
  let nextUrl = 'https://www.arbeitnow.com/api/job-board-api';
  let pageCount = 0;

  while (nextUrl && pageCount < 25) {
    pageCount++;
    try {
      const data = await fetchSafeJson(nextUrl);
      if (!data || !Array.isArray(data.data) || data.data.length === 0) break;

      let allExpired = true;
      for (const job of data.data) {
        const publishedAt = job.created_at ? new Date(job.created_at * 1000).toISOString() : '';
        if (isFreshDate(publishedAt)) allExpired = false;

        if (job.remote !== true) continue;

        const title = job.title || '';
        const company = job.company_name || '';
        const applyUrl = job.url || '';
        const description = job.description || '';
        const location = job.location || 'Remote';

        const saved = buildAndSaveJob({
          title,
          companyName: company,
          applyUrl,
          description,
          location,
          country: location,
          postedAt: publishedAt
        }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

        if (saved) {
          added++;
          console.log(`  ✅ Saved: ${title} @ ${company}`);
        }
      }

      if (allExpired && data.data.length > 0) break;
      nextUrl = data.links?.next || null;
    } catch (err) {
      console.log(`  ⚠️ Arbeitnow error: ${err.message}`);
      break;
    }
  }
  console.log(`  ✨ Arbeitnow completed. Added ${added} new jobs.`);
  return added;
}

// ─── Shared RSS Feed Scraper Helper ───────────────────────────────────
async function scrapeRssSource(label, url, jobs, existingApplyUrls, existingHashes, existingNormUrls, state, mapItem) {
  let added = 0;
  try {
    const res = await fetchSafeText(url);
    if (!res.text) return 0;

    const items = parseRssItems(res.text);
    for (const item of items) {
      const mapped = mapItem(item);
      if (!mapped) continue;

      const saved = buildAndSaveJob(
        mapped,
        jobs,
        existingApplyUrls,
        existingHashes,
        state,
        '',
        existingNormUrls
      );

      if (saved) {
        added++;
        console.log(`  ✅ Saved (${label}): ${mapped.title} @ ${mapped.companyName}`);
      }
    }
  } catch (err) {
    console.log(`  ⚠️ ${label} error: ${err.message}`);
  }
  return added;
}

// ─── Source 7: WeWorkRemotely RSS Feeds ───────────────────────────────
async function scrapeWeWorkRemotely(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [7/15] Scraping WeWorkRemotely RSS Feeds (front-end, programming, full-stack, all-remote)...');
  const feeds = [
    'https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss',
    'https://weworkremotely.com/categories/remote-programming-jobs.rss',
    'https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss',
    'https://weworkremotely.com/remote-jobs.rss'
  ];

  let added = 0;
  for (const feedUrl of feeds) {
    added += await scrapeRssSource('WWR', feedUrl, jobs, existingApplyUrls, existingHashes, existingNormUrls, state, (item) => {
      const { title, company } = splitTitleAtCompany(item.title);
      const loc = item.region || 'Worldwide';
      return {
        title,
        companyName: company,
        applyUrl: item.link || item.guid,
        description: item.description,
        location: loc,
        country: loc,
        postedAt: item.pubDate
      };
    });
  }
  console.log(`  ✨ WeWorkRemotely completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 8: Working Nomads API ─────────────────────────────────────
async function scrapeWorkingNomads(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [8/15] Scraping Working Nomads API...');
  let added = 0;
  try {
    const data = await fetchSafeJson('https://www.workingnomads.com/api/exposed_jobs/');
    if (Array.isArray(data)) {
      for (const job of data) {
        const saved = buildAndSaveJob({
          title: job.title || '',
          companyName: job.company_name || '',
          applyUrl: job.url || '',
          description: job.description || '',
          location: job.location || 'Worldwide',
          country: job.location || 'Worldwide',
          postedAt: job.pub_date || ''
        }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

        if (saved) {
          added++;
          console.log(`  ✅ Saved: ${job.title} @ ${job.company_name}`);
        }
      }
    }
  } catch (err) {
    console.log(`  ⚠️ WorkingNomads error: ${err.message}`);
  }
  console.log(`  ✨ Working Nomads completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 9: 4DayWeek.io API ────────────────────────────────────────
async function scrape4DayWeek(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [9/15] Scraping 4DayWeek.io API (work_arrangement=remote)...');
  let added = 0;
  const categories = [
    { category: 'engineering', maxPages: 12 },
    { category: 'design', maxPages: 2 }
  ];

  for (const { category, maxPages } of categories) {
    for (let page = 1; page <= maxPages; page++) {
      try {
        const url = `https://4dayweek.io/api/v2/jobs?limit=100&work_arrangement=remote&category=${category}&page=${page}`;
        const data = await fetchSafeJson(url);
        if (!data || !Array.isArray(data.data) || data.data.length === 0) break;

        let allExpired = true;
        for (const job of data.data) {
          const postedAt = job.posted_at || '';
          if (isFreshDate(postedAt)) allExpired = false;
          if ((job.work_arrangement || '').toLowerCase() !== 'remote') continue;

          const remoteLocs = Array.isArray(job.locations)
            ? job.locations
              .filter((l) => !l.work_arrangement || l.work_arrangement === 'remote')
              .map((l) => l.country || l.continent || '')
              .filter(Boolean)
            : [];
          const uniqueLocs = [...new Set(remoteLocs)];
          const locationStr = uniqueLocs.length > 0
            ? uniqueLocs.join(', ')
            : (job.company?.hires_worldwide ? 'Worldwide' : 'Remote');

          const companyName = job.company?.name || '';
          const saved = buildAndSaveJob({
            title: job.title || '',
            companyName,
            applyUrl: job.url || '',
            description: job.description || '',
            location: locationStr,
            country: uniqueLocs.length === 1 ? uniqueLocs[0] : locationStr,
            logoUrl: job.company?.logo_url || '',
            companyWebsite: job.company?.website || '',
            postedAt
          }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

          if (saved) {
            added++;
            console.log(`  ✅ Saved: ${job.title} @ ${companyName}`);
          }
        }

        if (allExpired || !data.has_more) break;
      } catch (err) {
        console.log(`  ⚠️ 4DayWeek error (${category} p${page}): ${err.message}`);
        break;
      }
    }
  }
  console.log(`  ✨ 4DayWeek.io completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 10: Landing.jobs API ──────────────────────────────────────
async function scrapeLandingJobs(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [10/15] Scraping Landing.jobs API (remote=true)...');
  let added = 0;

  for (let offset = 0; offset < 500; offset += 50) {
    try {
      const list = await fetchSafeJson(`https://landing.jobs/api/v1/jobs?limit=50&offset=${offset}`);
      if (!Array.isArray(list) || list.length === 0) break;

      let allExpired = true;
      for (const job of list) {
        const postedAt = job.published_at || job.updated_at || job.created_at || '';
        if (isFreshDate(postedAt)) allExpired = false;
        if (job.remote !== true) continue;

        let companyName = 'Tech Company';
        const slugMatch = (job.url || '').match(/\/at\/([^/]+)\//);
        if (slugMatch) {
          companyName = slugMatch[1]
            .split('-')
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');
        }

        const locs = Array.isArray(job.locations)
          ? [...new Set(job.locations.map((l) => countryNameFromCode(l.country_code) || l.city || '').filter(Boolean))]
          : [];
        const locationStr = locs.length > 0 ? locs.join(', ') : 'Remote';

        const description = [job.role_description, job.main_requirements, job.nice_to_have]
          .filter(Boolean)
          .join('\n\n');

        const saved = buildAndSaveJob({
          title: job.title || '',
          companyName,
          applyUrl: job.url || '',
          description,
          location: locationStr,
          country: locs.length === 1 ? locs[0] : locationStr,
          postedAt
        }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

        if (saved) {
          added++;
          console.log(`  ✅ Saved: ${job.title} @ ${companyName}`);
        }
      }

      if (allExpired || list.length < 50) break;
    } catch (err) {
      console.log(`  ⚠️ Landing.jobs error (offset=${offset}): ${err.message}`);
      break;
    }
  }
  console.log(`  ✨ Landing.jobs completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 11: RealWorkFromAnywhere RSS ──────────────────────────────
async function scrapeRealWorkFromAnywhere(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [11/15] Scraping RealWorkFromAnywhere RSS...');
  const added = await scrapeRssSource(
    'RealWork',
    'https://www.realworkfromanywhere.com/rss.xml',
    jobs,
    existingApplyUrls,
    existingHashes,
    existingNormUrls,
    state,
    (item) => {
      const { title, company } = splitTitleAtCompany(item.title);
      return {
        title,
        companyName: company,
        applyUrl: item.link || item.guid,
        description: item.description,
        location: 'Worldwide',
        country: 'Global',
        postedAt: item.pubDate
      };
    }
  );
  console.log(`  ✨ RealWorkFromAnywhere completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 12: VueJobs RSS ───────────────────────────────────────────
async function scrapeVueJobs(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [12/15] Scraping VueJobs RSS (strict remote filter)...');
  const added = await scrapeRssSource(
    'VueJobs',
    'https://vuejobs.com/feed',
    jobs,
    existingApplyUrls,
    existingHashes,
    existingNormUrls,
    state,
    (item) => {
      const employerMatch = item.description.match(/<strong>\s*Employer:\s*<\/strong>\s*([^<]+)/i);
      const locMatch = item.description.match(/<strong>\s*Location:\s*<\/strong>\s*([^<]+)/i);
      const companyName = employerMatch ? decodeHtmlEntities(employerMatch[1]).trim() : '';
      const rawLoc = locMatch ? decodeHtmlEntities(locMatch[1]).trim() : '';
      const cleanDesc = cleanHtmlText(item.description);

      const isVerifiedRemote =
        /\bremote\b/i.test(rawLoc) ||
        /\bremote\b/i.test(item.title) ||
        (/\b(?:100%|fully)\s+remote\b/i.test(cleanDesc) && !isExplicitlyNonRemote(cleanDesc, item.title, rawLoc));

      if (!isVerifiedRemote) return null;

      return {
        title: item.title,
        companyName,
        applyUrl: (item.guid && item.guid.startsWith('http')) ? item.guid : item.link,
        description: item.description,
        location: rawLoc || 'Remote',
        country: rawLoc || 'Remote',
        postedAt: item.pubDate
      };
    }
  );
  console.log(`  ✨ VueJobs completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 13: NoDesk RSS ────────────────────────────────────────────
async function scrapeNoDesk(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [13/15] Scraping NoDesk RSS...');
  const added = await scrapeRssSource(
    'NoDesk',
    'https://nodesk.co/remote-jobs/index.xml',
    jobs,
    existingApplyUrls,
    existingHashes,
    existingNormUrls,
    state,
    (item) => {
      const { title, company } = splitTitleAtCompany(item.title);
      return {
        title,
        companyName: item.company || company,
        applyUrl: item.link || item.guid,
        description: item.description,
        location: item.location || 'Remote',
        country: item.location || 'Remote',
        postedAt: item.pubDate
      };
    }
  );
  console.log(`  ✨ NoDesk completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 14: CryptocurrencyJobs RSS ────────────────────────────────
async function scrapeCryptoJobs(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [14/15] Scraping CryptocurrencyJobs RSS (strict remote filter)...');
  const added = await scrapeRssSource(
    'CryptoJobs',
    'https://cryptocurrencyjobs.co/index.xml',
    jobs,
    existingApplyUrls,
    existingHashes,
    existingNormUrls,
    state,
    (item) => {
      const { title, company } = splitTitleAtCompany(item.title);
      const cleanDesc = cleanHtmlText(item.description);
      const isVerifiedRemote =
        /\bremote\b/i.test(item.title) ||
        (/\bremote\b/i.test(cleanDesc) && !isExplicitlyNonRemote(cleanDesc, title, ''));

      if (!isVerifiedRemote) return null;

      return {
        title,
        companyName: company,
        applyUrl: item.link || item.guid,
        description: item.description,
        location: 'Remote',
        country: 'Remote',
        industry: 'Web3 / Blockchain',
        postedAt: item.pubDate
      };
    }
  );
  console.log(`  ✨ CryptocurrencyJobs completed. Added ${added} new jobs.`);
  return added;
}

// ─── Source 15: Direct Company Public ATS APIs (Greenhouse/Ashby/Lever)
function formatCompanyFromSlug(slug) {
  const overrides = {
    grafanalabs: 'Grafana Labs',
    cockroachlabs: 'Cockroach Labs',
    sourcegraph91: 'Sourcegraph',
    launchdarkly: 'LaunchDarkly',
    digitalocean: 'DigitalOcean',
    hubspotjobs: 'HubSpot',
    scaleai: 'Scale AI',
    '1password': '1Password',
    workos: 'WorkOS',
    posthog: 'PostHog',
    openai: 'OpenAI'
  };
  if (overrides[slug]) return overrides[slug];
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

async function scrapeDirectAtsBoards(jobs, existingApplyUrls, existingHashes, existingNormUrls, state) {
  console.log('\n🌐 [15/15] Scraping Direct Company Public ATS APIs (Greenhouse, Ashby, Lever)...');
  let added = 0;

  // 15a. Greenhouse
  await runWithConcurrency(ATS_BOARDS.greenhouse, 10, async (slug) => {
    const listData = await fetchSafeJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`, { timeoutMs: 8000 });
    if (!listData || !Array.isArray(listData.jobs)) return;

    const candidates = listData.jobs.filter((job) => {
      const locName = job.location?.name || '';
      const postedAt = job.first_published || job.updated_at || '';
      if (!isFreshDate(postedAt)) return false;
      if (!/\bremote\b/i.test(locName)) return false;
      if (!isStrictFrontend(job.title || '', locName, '')) return false;
      const url = job.absolute_url || '';
      if (!url || existingApplyUrls.has(url) || existingNormUrls.has(normalizeUrlKey(url))) return false;
      return true;
    });

    for (const candidate of candidates) {
      const detail = await fetchSafeJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${candidate.id}`, { timeoutMs: 8000 });
      const description = detail?.content || '';
      const companyName = detail?.company_name || formatCompanyFromSlug(slug);
      const locName = detail?.location?.name || candidate.location?.name || 'Remote';
      const postedAt = detail?.first_published || candidate.first_published || candidate.updated_at || '';

      const saved = buildAndSaveJob({
        title: candidate.title || '',
        companyName,
        applyUrl: candidate.absolute_url || '',
        description,
        location: locName,
        country: locName.replace(/remote\s*[-–,]?\s*/gi, '').trim() || 'Remote',
        postedAt
      }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

      if (saved) {
        added++;
        console.log(`  ✅ Saved (Greenhouse): ${candidate.title} @ ${companyName}`);
      }
    }
  });

  // 15b. Ashby
  await runWithConcurrency(ATS_BOARDS.ashby, 10, async (slug) => {
    const data = await fetchSafeJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`, { timeoutMs: 8000 });
    if (!data || !Array.isArray(data.jobs)) return;

    const companyName = formatCompanyFromSlug(slug);
    for (const job of data.jobs) {
      const isRemote = job.isRemote === true || /^remote$/i.test(job.workplaceType || '');
      if (!isRemote) continue;

      const loc = job.location || 'Remote';
      const saved = buildAndSaveJob({
        title: job.title || '',
        companyName,
        applyUrl: job.jobUrl || job.applyUrl || '',
        description: job.descriptionHtml || job.descriptionPlain || '',
        location: loc,
        country: loc.replace(/remote\s*[-–,]?\s*/gi, '').trim() || 'Remote',
        postedAt: job.publishedAt || ''
      }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

      if (saved) {
        added++;
        console.log(`  ✅ Saved (Ashby): ${job.title} @ ${companyName}`);
      }
    }
  });

  // 15c. Lever
  await runWithConcurrency(ATS_BOARDS.lever, 5, async (slug) => {
    const list = await fetchSafeJson(`https://api.lever.co/v0/postings/${slug}?mode=json`, { timeoutMs: 8000 });
    if (!Array.isArray(list)) return;

    const companyName = formatCompanyFromSlug(slug);
    for (const job of list) {
      const loc = job.categories?.location || job.country || 'Remote';
      const isRemote = (job.workplaceType || '').toLowerCase() === 'remote' || /\bremote\b/i.test(loc);
      if (!isRemote) continue;

      const postedAt = job.createdAt ? new Date(job.createdAt).toISOString() : '';
      const saved = buildAndSaveJob({
        title: job.text || '',
        companyName,
        applyUrl: job.hostedUrl || job.applyUrl || '',
        description: job.description || job.descriptionPlain || '',
        location: loc,
        country: job.country || loc,
        postedAt
      }, jobs, existingApplyUrls, existingHashes, state, '', existingNormUrls);

      if (saved) {
        added++;
        console.log(`  ✅ Saved (Lever): ${job.text} @ ${companyName}`);
      }
    }
  });

  console.log(`  ✨ Direct ATS APIs completed. Added ${added} new jobs.`);
  return added;
}

// ─── Main Orchestrator ────────────────────────────────────────────────
async function runApiScraper() {
  const startTime = Date.now();
  console.log('🚀 Starting Multi-Source Remote Frontend Job Scraper (Public Job APIs & Feeds)');
  console.log('═'.repeat(70));

  const state = loadState();
  const jobs = loadJobs();
  const initialCount = jobs.length;

  console.log(`📋 Loaded ${initialCount} active jobs (<= 30 days old).`);

  const { existingApplyUrls, existingNormUrls, existingHashes } = buildDedupeContext(jobs);

  await scrapeRemoteFirstJobs(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeRemoteOK(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeJobicy(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeRemotive(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeHimalayas(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeArbeitnow(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeWeWorkRemotely(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeWorkingNomads(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrape4DayWeek(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeLandingJobs(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeRealWorkFromAnywhere(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeVueJobs(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeNoDesk(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeCryptoJobs(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);
  await scrapeDirectAtsBoards(jobs, existingApplyUrls, existingHashes, existingNormUrls, state);

  saveJobs(jobs);
  saveState(state);

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
  const newJobsCount = jobs.length - initialCount;

  console.log('\n' + '═'.repeat(70));
  console.log(`🎉 Public Job APIs scraping finished in ${durationSec}s!`);
  console.log(`📊 Initial jobs: ${initialCount} | New jobs added: ${newJobsCount} | Total jobs now: ${jobs.length}`);

  return { initialCount, newJobsCount, totalJobs: jobs.length };
}

if (require.main === module) {
  runApiScraper().catch((err) => {
    console.error('Fatal API Scraper Error:', err);
    process.exit(1);
  });
}

module.exports = {
  THIRTY_DAYS_MS,
  HEADERS,
  sleep,
  generateId,
  generateSlug,
  stripCdata,
  decodeHtmlEntities,
  cleanHtmlText,
  normalizeUrlKey,
  isFreshDate,
  isExplicitlyNonRemote,
  isStrictFrontend,
  isValidCompanyName,
  normalizeTitleKey,
  normalizeLocationAndCountry,
  parseRssItems,
  fetchSafeText,
  fetchSafeJson,
  buildDedupeContext,
  buildAndSaveJob,
  loadJobs,
  saveJobs,
  loadState,
  saveState,
  runApiScraper
};
