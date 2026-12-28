#!/usr/bin/env node
/**
 * Unified Master Scraper Runner (100% Public APIs — Zero Browser / Zero Auth)
 * ─────────────────────────────────────────────────────────────────────────────
 * Runs:
 * 1. Public Remote Job APIs & Feeds (RemoteFirstJobs, RemoteOK, Jobicy, Remotive,
 *    Himalayas, Arbeitnow, WeWorkRemotely, WorkingNomads, 4DayWeek, Landing.jobs,
 *    RealWorkFromAnywhere, VueJobs, NoDesk, CryptocurrencyJobs, Direct ATS Boards)
 * 2. LinkedIn Public Guest Jobs API (jobs-guest/jobs/api)
 *
 * Usage:
 *   node scripts/scrape-all-jobs.js
 *   npm run scrape
 */

process.env.MAX_PAGES = process.env.MAX_PAGES || '3';

const { runApiScraper } = require('./api-scraper.js');
const { runLinkedInPublicScraper } = require('./linkedin-public-scraper.js');

async function main() {
  console.log('═'.repeat(70));
  console.log('🚀 MULTI-SOURCE PUBLIC API SCRAPER PIPELINE (Job APIs + LinkedIn Public API)');
  console.log('═'.repeat(70));

  // 1. Run all public remote job APIs & feeds
  console.log('\n[PHASE 1/2] Scraping All Public Remote Job APIs & ATS Feeds...');
  try {
    await runApiScraper();
  } catch (err) {
    console.error('⚠️ Public API Scraper encountered an issue:', err.message);
  }

  // 2. Run LinkedIn Public Guest API scraper
  console.log('\n[PHASE 2/2] Scraping LinkedIn Public Guest Jobs API...');
  try {
    await runLinkedInPublicScraper();
  } catch (err) {
    console.error('⚠️ LinkedIn Public API Scraper encountered an issue:', err.message);
  }

  console.log('\n' + '═'.repeat(70));
  console.log('🎉 Public API scraper pipeline finished successfully!');
  console.log('═'.repeat(70) + '\n');
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Fatal Pipeline Error:', err);
    process.exit(1);
  });
}

module.exports = { runPipeline: main };
