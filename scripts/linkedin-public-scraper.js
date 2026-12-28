#!/usr/bin/env node
/**
 * LinkedIn Public Guest Jobs API Scraper
 * ─────────────────────────────────────────────────────────────────────────────
 * Scrapes remote frontend developer jobs from LinkedIn's public unauthenticated
 * Guest Jobs API (`jobs-guest/jobs/api/seeMoreJobPostings/search` and
 * `jobs-guest/jobs/api/jobPosting/{id}`) with ZERO Playwright and ZERO cookies.
 *
 * Features:
 * - Zero browser automation / zero LinkedIn login required
 * - Prioritized country cycle (Worldwide + 45 top remote tech hubs + all countries)
 * - Card-first pre-filtering (skips seen IDs, >30d jobs, and non-frontend titles before detail calls)
 * - Skips Easy Apply roles; extracts offsite apply links when exposed or canonical job URLs
 * - Polite request pacing with automatic 429 exponential backoff
 * - Strict frontend + remote-only filtering and regex AI tag enrichment
 *
 * Usage:
 *   node scripts/linkedin-public-scraper.js
 *   npm run scrape:linkedin
 *   MAX_PAGES=3 MAX_COUNTRIES=15 node scripts/linkedin-public-scraper.js
 *   COUNTRY="United States" node scripts/linkedin-public-scraper.js
 */

const fs = require('fs');
const path = require('path');
const {
  HEADERS,
  sleep,
  decodeHtmlEntities,
  cleanHtmlText,
  normalizeUrlKey,
  isFreshDate,
  isExplicitlyNonRemote,
  isStrictFrontend,
  buildDedupeContext,
  buildAndSaveJob,
  loadJobs,
  saveJobs,
  loadState,
  saveState
} = require('./api-scraper.js');

// Load .env if present
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  try {
    require('dotenv').config({ path: envPath });
  } catch (_) {}
}

// ─── Config ───────────────────────────────────────────────────────────
const ALL_COUNTRIES = [
  'Worldwide',
  'United States',
  'United Kingdom',
  'Canada',
  'Germany',
  'India',
  'Australia',
  'Netherlands',
  'France',
  'Spain',
  'Ireland',
  'Switzerland',
  'Poland',
  'Brazil',
  'Singapore',
  'Sweden',
  'Japan',
  'Israel',
  'Italy',
  'Mexico',
  'Romania',
  'Portugal',
  'Austria',
  'Denmark',
  'Norway',
  'Finland',
  'New Zealand',
  'Argentina',
  'Colombia',
  'Chile',
  'Czech Republic',
  'Belgium',
  'South Africa',
  'United Arab Emirates',
  'Estonia',
  'Greece',
  'Hungary',
  'Indonesia',
  'Malaysia',
  'Philippines',
  'Taiwan',
  'Thailand',
  'Turkey',
  'Ukraine',
  'Vietnam',
  'Nigeria',
  'Pakistan',
  'Egypt',
  'Kenya',
  'Saudi Arabia',
  'South Korea',
  'Hong Kong'
];

const LINKEDIN_GEO_IDS = {
  'United States': '103644278',
  'United Kingdom': '101165590',
  'Canada': '101174742',
  'Germany': '101282230',
  'India': '102713980',
  'Australia': '101452733',
  'Netherlands': '102890719',
  'France': '105015875',
  'Spain': '105646813',
  'Ireland': '104738515',
  'Switzerland': '106693272',
  'Poland': '105072130',
  'Brazil': '106057199',
  'Singapore': '102454443',
  'Sweden': '105117694',
  'Japan': '101355337',
  'Israel': '101620260',
  'Italy': '103350119',
  'Mexico': '103323778',
  'Romania': '106670623',
  'Portugal': '100364837',
  'Austria': '103883259',
  'Denmark': '104514075',
  'Norway': '103819153',
  'Finland': '100456013',
  'New Zealand': '105490917',
  'Argentina': '100446943',
  'Colombia': '100876405',
  'Chile': '104621616',
  'Czech Republic': '104769905',
  'Belgium': '100565514',
  'South Africa': '105365761',
  'United Arab Emirates': '104305770',
  'Estonia': '104990846',
  'Greece': '104677530',
  'Hungary': '100288700',
  'Indonesia': '102478259',
  'Malaysia': '106808692',
  'Philippines': '103121230',
  'Taiwan': '104187078',
  'Thailand': '105146118',
  'Turkey': '102105699',
  'Ukraine': '102264497',
  'Vietnam': '104195383',
  'Nigeria': '102410884',
  'Pakistan': '101022442',
  'Egypt': '106155005',
  'Kenya': '100710459',
  'Saudi Arabia': '100459316',
  'South Korea': '105149562',
  'Hong Kong': '103291313'
};

function resolveCountries() {
  if (process.env.COUNTRIES) {
    return process.env.COUNTRIES.split(',').map((s) => s.trim()).filter(Boolean);
  }
  const positional = process.argv.slice(2).find((arg) => !arg.startsWith('-'));
  if (process.env.COUNTRY || positional) {
    const raw = process.env.COUNTRY || positional;
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return ALL_COUNTRIES;
}

const COUNTRIES = resolveCountries();
const MAX_PAGES_PER_QUERY = parseInt(process.env.MAX_PAGES || '3', 10);
const MAX_COUNTRIES_PER_RUN = process.env.MAX_COUNTRIES === 'all'
  ? Infinity
  : parseInt(process.env.MAX_COUNTRIES || '15', 10);
const MAX_RUNTIME_MINUTES = parseInt(process.env.MAX_RUNTIME_MINUTES || '12', 10);

const LINKEDIN_PAGE_SIZE = 10; // Guest search API returns 10 cards per offset step
const SEARCH_DELAY_MS = 1100;
const DETAIL_DELAY_MS = 1300;
const MAX_CONSECUTIVE_429 = 5;

// ─── HTTP & HTML Parsing Helpers ──────────────────────────────────────
async function fetchGuestHtml(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: HEADERS,
        signal: AbortSignal.timeout(15000)
      });
      if (res.status === 429) {
        if (attempt < 2) {
          const waitMs = (attempt + 1) * 4000;
          console.log(`   ⏳ Rate limited (HTTP 429), backing off ${waitMs / 1000}s...`);
          await sleep(waitMs);
          continue;
        }
        return { status: 429, html: '' };
      }
      if (!res.ok) return { status: res.status, html: '' };
      return { status: res.status, html: await res.text() };
    } catch (_) {
      if (attempt === 2) return { status: 0, html: '' };
      await sleep(1500);
    }
  }
  return { status: 0, html: '' };
}

function parseLinkedInSearchCards(html) {
  if (!html) return [];
  const rawCards = html.split(/<li[\s>]/i).slice(1);
  const parsed = [];

  for (const card of rawCards) {
    const idMatch =
      card.match(/urn:li:jobPosting:(\d+)/) ||
      card.match(/\/jobs\/view\/[^"/?]+-(\d+)/);
    const jobId = idMatch ? idMatch[1] : '';

    const rawTitle = (card.match(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/i) || [])[1] || '';
    const title = decodeHtmlEntities(rawTitle.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

    const rawCompanyBlock = (card.match(/base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/i) || [])[1] || '';
    const company = decodeHtmlEntities(rawCompanyBlock.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

    const rawLoc = (card.match(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/i) || [])[1] || '';
    const cardLocation = decodeHtmlEntities(rawLoc.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

    const postedAt = (card.match(/<time[^>]*datetime="([^"]+)"/i) || [])[1] || '';
    const isEasyApplyCard = /easy\s*apply/i.test(card);

    if (jobId && title) {
      parsed.push({ jobId, title, company, cardLocation, postedAt, isEasyApplyCard });
    }
  }

  return parsed;
}

function parseLinkedInJobDetail(html) {
  if (!html) {
    return { isEasyApply: false, description: '', logoUrl: '', externalApplyUrl: '' };
  }

  const ctaSection = (html.match(/top-card-layout__cta-container[\s\S]{0,2500}/i) || [''])[0];
  const isOnsiteApply =
    html.includes('apply-link-onsite') ||
    /easy\s*apply/i.test(ctaSection);
  const isOffsiteApply =
    html.includes('apply-link-offsite') ||
    html.includes('offsite-apply-icon');
  const isEasyApply = isOnsiteApply && !isOffsiteApply;

  // Check if an offsite apply URL is exposed in code tags or safety/go links
  let externalApplyUrl = '';
  const applyCodeMatch = html.match(/<code[^>]*id="applyUrl"[^>]*>([\s\S]*?)<\/code>/i);
  if (applyCodeMatch) {
    const rawCode = applyCodeMatch[1].replace(/<!--|-->/g, '').trim().replace(/^"|"$/g, '');
    if (rawCode.startsWith('http') && !rawCode.includes('linkedin.com')) {
      externalApplyUrl = rawCode;
    }
  }
  if (!externalApplyUrl) {
    const safetyMatch = html.match(/href="(https?:\/\/[^"]*linkedin\.com\/safety\/go\/\?url=[^"]+)"/i);
    if (safetyMatch) {
      try {
        const parsed = new URL(decodeHtmlEntities(safetyMatch[1]));
        const dest = parsed.searchParams.get('url');
        if (dest && dest.startsWith('http') && !dest.includes('linkedin.com')) {
          externalApplyUrl = dest;
        }
      } catch (_) {}
    }
  }

  const descMatch = html.match(/show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/i);
  const description = descMatch ? cleanHtmlText(descMatch[1]) : '';

  const logoMatch =
    html.match(/artdeco-entity-image[^>]*data-delayed-url="([^"]+)"/i) ||
    html.match(/artdeco-entity-image[^>]*src="([^"]+)"/i);
  const logoUrl = logoMatch ? decodeHtmlEntities(logoMatch[1]) : '';

  return { isEasyApply, description, logoUrl, externalApplyUrl };
}

function buildSearchUrl(country, keyword, start) {
  const url = new URL('https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search');
  url.searchParams.set('keywords', keyword);
  url.searchParams.set('f_WT', '2'); // Remote workplace type
  url.searchParams.set('f_TPR', 'r2592000'); // Last 30 days
  url.searchParams.set('sortBy', 'DD'); // Most recent
  url.searchParams.set('start', String(start));

  if (country !== 'Worldwide') {
    const geoId = LINKEDIN_GEO_IDS[country];
    if (geoId) {
      url.searchParams.set('geoId', geoId);
    } else {
      url.searchParams.set('location', country);
    }
  }

  return url.toString();
}

function resolveLinkedInLocation(country, cardLocation, description) {
  if (country !== 'Worldwide') {
    return { location: `Remote - ${country}`, country };
  }
  const rawLoc = (cardLocation || '').trim();
  const combined = `${rawLoc} ${description || ''}`;
  if (/\b(worldwide|global|anywhere)\b/i.test(rawLoc) || /\bwork\s+from\s+anywhere\b/i.test(combined)) {
    return { location: 'Remote - Global', country: 'Global' };
  }
  if (
    /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)$/i.test(rawLoc) ||
    /\b(United States|USA|San Diego Metropolitan Area|San Francisco Bay Area|Greater Boston|Greater Seattle|Greater Chicago|New York City Metropolitan Area|Austin, Texas Metropolitan Area|Los Angeles Metropolitan Area|Dallas-Fort Worth Metroplex|Atlanta Metropolitan Area|Greater Tampa Bay Area|Salt Lake City Metropolitan Area)\b/i.test(rawLoc)
  ) {
    return { location: 'Remote - United States', country: 'United States' };
  }
  if (rawLoc) {
    return { location: `Remote - ${rawLoc}`, country: rawLoc };
  }
  return { location: 'Remote', country: 'Remote' };
}

function hasUnremoteOfficeSignal(cardLocation = '', description = '') {
  if (/\bremote\b/i.test(cardLocation)) return false;
  if (!description) return false;
  const mentionsOfficeOrOnsite = /\b(onsite|on-?site|hybrid|in-?office|in\s+our\s+[a-z\s,]+\s+office)\b/i.test(description);
  const explicitlyRemote = /\b(100%\s+remote|fully\s+remote|remote[\s-]first|remote\s+eligible|remote\s+position|work\s+from\s+home)\b/i.test(description);
  return mentionsOfficeOrOnsite && !explicitlyRemote;
}

// ─── Main Scraper ─────────────────────────────────────────────────────
async function runLinkedInPublicScraper() {
  console.log('\n🔗 Starting LinkedIn Public Guest API Scraper (No Playwright / No Auth)...');
  console.log('═'.repeat(70));

  const state = loadState();
  const processedJobIdsSet = new Set(state.processedJobIds);
  const jobs = loadJobs();
  const initialCount = jobs.length;
  const { existingApplyUrls, existingNormUrls, existingHashes } = buildDedupeContext(jobs);

  const startTime = Date.now();
  const maxRuntimeMs = isFinite(MAX_RUNTIME_MINUTES) ? MAX_RUNTIME_MINUTES * 60 * 1000 : Infinity;

  let addedTotal = 0;
  let countriesProcessed = 0;
  let consecutive429 = 0;
  let abortedForRateLimit = false;

  for (const country of COUNTRIES) {
    if (abortedForRateLimit) break;
    if (Date.now() - startTime >= maxRuntimeMs) {
      console.log(`\n⏰ Reached max runtime (${MAX_RUNTIME_MINUTES}m). Finishing LinkedIn run cleanly.`);
      break;
    }
    if (isFinite(MAX_COUNTRIES_PER_RUN) && countriesProcessed >= MAX_COUNTRIES_PER_RUN) {
      console.log(`\n🏁 Reached batch limit (${MAX_COUNTRIES_PER_RUN} countries). Remaining countries resume next run.`);
      break;
    }
    if (state.completedCountries.includes(country) && COUNTRIES.length > 1) {
      continue;
    }

    const keywordsList = country === 'Worldwide'
      ? ['frontend developer remote', 'react developer remote', 'vue developer remote', 'angular developer remote']
      : ['frontend developer'];

    console.log(`\n🌍 [LinkedIn Public API] Discovering remote frontend jobs in: ${country}`);

    for (const keyword of keywordsList) {
      if (abortedForRateLimit || Date.now() - startTime >= maxRuntimeMs) break;

      for (let pageIndex = 0; pageIndex < MAX_PAGES_PER_QUERY; pageIndex++) {
        if (abortedForRateLimit || Date.now() - startTime >= maxRuntimeMs) break;

        const start = pageIndex * LINKEDIN_PAGE_SIZE;
        const searchUrl = buildSearchUrl(country, keyword, start);
        const { status, html } = await fetchGuestHtml(searchUrl);

        if (status === 429) {
          consecutive429++;
          if (consecutive429 >= MAX_CONSECUTIVE_429) {
            console.log('   🛑 Persistent HTTP 429 rate limiting from LinkedIn Guest API. Saving progress and stopping cleanly.');
            abortedForRateLimit = true;
            break;
          }
          continue;
        }
        consecutive429 = 0;

        const cards = parseLinkedInSearchCards(html);
        if (cards.length === 0) break;

        console.log(`   📄 ${country} | "${keyword}" | start=${start} → ${cards.length} cards`);

        for (const card of cards) {
          if (abortedForRateLimit || Date.now() - startTime >= maxRuntimeMs) break;

          if (processedJobIdsSet.has(card.jobId)) continue;

          if (card.postedAt && !isFreshDate(card.postedAt)) {
            processedJobIdsSet.add(card.jobId);
            state.processedJobIds.push(card.jobId);
            continue;
          }

          if (card.isEasyApplyCard || !isStrictFrontend(card.title, card.cardLocation, '', card.jobId)) {
            processedJobIdsSet.add(card.jobId);
            state.processedJobIds.push(card.jobId);
            continue;
          }

          const canonicalUrl = `https://www.linkedin.com/jobs/view/${card.jobId}`;
          if (existingApplyUrls.has(canonicalUrl) || existingNormUrls.has(normalizeUrlKey(canonicalUrl))) {
            processedJobIdsSet.add(card.jobId);
            state.processedJobIds.push(card.jobId);
            continue;
          }

          // Fetch individual guest job detail for full description & Easy Apply verification
          await sleep(DETAIL_DELAY_MS);
          const detailRes = await fetchGuestHtml(
            `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${card.jobId}`
          );

          if (detailRes.status === 429) {
            consecutive429++;
            if (consecutive429 >= MAX_CONSECUTIVE_429) {
              console.log('   🛑 Persistent HTTP 429 on jobPosting detail endpoint. Stopping cleanly.');
              abortedForRateLimit = true;
              break;
            }
            continue;
          }
          consecutive429 = 0;

          const detail = parseLinkedInJobDetail(detailRes.html);

          if (detail.isEasyApply) {
            processedJobIdsSet.add(card.jobId);
            state.processedJobIds.push(card.jobId);
            continue;
          }

          if (
            isExplicitlyNonRemote(detail.description, card.title, card.cardLocation) ||
            hasUnremoteOfficeSignal(card.cardLocation, detail.description)
          ) {
            processedJobIdsSet.add(card.jobId);
            state.processedJobIds.push(card.jobId);
            continue;
          }

          if (!card.company || card.company.trim().toLowerCase() === card.title.trim().toLowerCase()) {
            processedJobIdsSet.add(card.jobId);
            state.processedJobIds.push(card.jobId);
            continue;
          }

          const finalApplyUrl = detail.externalApplyUrl || canonicalUrl;
          const locInfo = resolveLinkedInLocation(country, card.cardLocation, detail.description);

          const saved = buildAndSaveJob({
            title: card.title,
            companyName: card.company,
            applyUrl: finalApplyUrl,
            description: detail.description,
            location: locInfo.location,
            country: locInfo.country,
            logoUrl: detail.logoUrl,
            postedAt: card.postedAt || new Date().toISOString()
          }, jobs, existingApplyUrls, existingHashes, state, card.jobId, existingNormUrls);

          processedJobIdsSet.add(card.jobId);
          if (!state.processedJobIds.includes(card.jobId)) {
            state.processedJobIds.push(card.jobId);
          }

          if (saved) {
            addedTotal++;
            console.log(`      ✅ Saved (LinkedIn): ${card.title} @ ${card.company} [${locInfo.country}]`);
          }
        }

        await sleep(SEARCH_DELAY_MS);
      }
    }

    if (!abortedForRateLimit) {
      if (!state.completedCountries.includes(country)) {
        state.completedCountries.push(country);
      }
      countriesProcessed++;
      saveJobs(jobs);
      saveState(state);
    }
  }

  // Reset country cycle once all countries have been visited
  const remaining = COUNTRIES.filter((c) => !state.completedCountries.includes(c));
  if (remaining.length === 0) {
    console.log('\n🔄 Completed full LinkedIn country cycle; resetting for next cycle.');
    state.completedCountries = [];
  }

  saveJobs(jobs);
  saveState(state);

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log('\n' + '═'.repeat(70));
  console.log(`✨ LinkedIn Public API scraping finished in ${durationSec}s!`);
  console.log(`📊 Added ${addedTotal} new LinkedIn jobs (Total jobs now: ${jobs.length}, Initial: ${initialCount})`);

  return { initialCount, addedTotal, totalJobs: jobs.length };
}

if (require.main === module) {
  runLinkedInPublicScraper().catch((err) => {
    console.error('❌ Fatal LinkedIn Public Scraper Error:', err);
    process.exit(1);
  });
}

module.exports = {
  runLinkedInPublicScraper,
  parseLinkedInSearchCards,
  parseLinkedInJobDetail,
  buildSearchUrl,
  resolveLinkedInLocation,
  hasUnremoteOfficeSignal
};
