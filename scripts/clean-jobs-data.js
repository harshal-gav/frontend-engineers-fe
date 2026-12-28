#!/usr/bin/env node
/**
 * scripts/clean-jobs-data.js
 *
 * Cleans data/jobs.json using the hardened scraper rules:
 * - Removes Unknown / generic / title-repeating companies
 * - Removes hybrid / on-site / non-frontend leaks
 * - Collapses multi-city / multi-country duplicates (keeping newest)
 * - Normalizes multi-country comma strings into clean region names
 * - Strips leftover HTML tags in descriptions & dead Clearbit logo URLs
 * - Re-enriches aiTags cleanly
 */

const fs = require('fs');
const path = require('path');
const {
  cleanHtmlText,
  normalizeUrlKey,
  normalizeLocationAndCountry,
  normalizeTitleKey,
  isExplicitlyNonRemote,
  isStrictFrontend,
  isValidCompanyName,
} = require('./api-scraper.js');
const { extractTags } = require('./enrich-jobs-ai.js');

const JOBS_PATH = path.join(__dirname, '..', 'data', 'jobs.json');

function main() {
  const raw = JSON.parse(fs.readFileSync(JOBS_PATH, 'utf-8'));

  let droppedInvalidCompany = 0;
  let droppedHybridOrNonFrontend = 0;
  let droppedDuplicates = 0;
  let cleanedDescriptions = 0;
  let normalizedLocations = 0;
  let clearedLogos = 0;

  // Sort newest first so deduplication always keeps the freshest listing
  const sorted = [...raw].sort((a, b) => {
    const timeA = a.postedAt ? new Date(a.postedAt).getTime() : 0;
    const timeB = b.postedAt ? new Date(b.postedAt).getTime() : 0;
    return timeB - timeA;
  });

  const seenUrls = new Set();
  const seenTitleCompany = new Set();
  const cleaned = [];

  for (const job of sorted) {
    if (job.isDead) continue;

    const title = (job.title || '').trim();
    const companyName = (job.company?.name || '').trim();

    if (!isValidCompanyName(companyName, title)) {
      droppedInvalidCompany++;
      continue;
    }

    const rawDesc = job.description || '';
    const descClean = /<\/?[a-z][^>]*>/i.test(rawDesc) ? cleanHtmlText(rawDesc) : rawDesc;
    if (descClean !== rawDesc) cleanedDescriptions++;

    if (
      isExplicitlyNonRemote(descClean, title, job.location || '') ||
      !isStrictFrontend(title, job.location || '', descClean, job.id || job.applyUrl || '')
    ) {
      droppedHybridOrNonFrontend++;
      continue;
    }

    const normUrl = normalizeUrlKey(job.applyUrl || '');
    const tcKey = `${companyName.toLowerCase()}:::${normalizeTitleKey(title)}`;

    if ((normUrl && seenUrls.has(normUrl)) || seenTitleCompany.has(tcKey)) {
      droppedDuplicates++;
      continue;
    }

    if (normUrl) seenUrls.add(normUrl);
    seenTitleCompany.add(tcKey);

    const locInfo = normalizeLocationAndCountry(job.location || '', job.country || '');
    if (locInfo.country !== job.country || locInfo.location !== job.location) {
      normalizedLocations++;
    }

    const rawLogo = job.company?.logoUrl || null;
    const safeLogo = rawLogo && String(rawLogo).includes('logo.clearbit.com') ? null : rawLogo;
    if (rawLogo && !safeLogo) clearedLogos++;

    const rawWebsite = job.company?.website || null;
    const safeWebsite =
      rawWebsite &&
      rawWebsite.includes(`https://${companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`)
        ? null
        : rawWebsite;

    const updatedJob = {
      ...job,
      description: descClean,
      location: locInfo.location,
      country: locInfo.country,
      remoteType: 'REMOTE',
      company: {
        ...job.company,
        logoUrl: safeLogo,
        website: safeWebsite,
      },
    };

    updatedJob.aiTags = extractTags(updatedJob);
    cleaned.push(updatedJob);
  }

  fs.writeFileSync(JOBS_PATH, JSON.stringify(cleaned, null, 2) + '\n');

  console.log('Data Cleanup Summary:');
  console.log({
    before: raw.length,
    after: cleaned.length,
    droppedInvalidCompany,
    droppedHybridOrNonFrontend,
    droppedDuplicates,
    cleanedDescriptions,
    normalizedLocations,
    clearedLogos,
  });
}

if (require.main === module) {
  main();
}
