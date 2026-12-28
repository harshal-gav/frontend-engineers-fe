/**
 * tests/scraper.test.ts
 *
 * Unit tests for scripts/api-scraper.js and scripts/linkedin-public-scraper.js.
 *
 * Usage:
 *   npx tsx tests/scraper.test.ts
 */

const {
  isStrictFrontend,
  isExplicitlyNonRemote,
  normalizeLocationAndCountry,
  normalizeUrlKey,
  parseRssItems,
  buildDedupeContext,
  buildAndSaveJob,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
} = require('../scripts/api-scraper');

const {
  parseLinkedInSearchCards,
  parseLinkedInJobDetail,
  buildSearchUrl,
  resolveLinkedInLocation,
  hasUnremoteOfficeSignal,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
} = require('../scripts/linkedin-public-scraper');

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${message}`);
}

function runTests() {
  console.log('Running Public Scraper & LinkedIn Guest API Tests...\n');

  // 1. Strict frontend + non-remote checks
  assert(
    isStrictFrontend('Senior Frontend Engineer', 'Remote - United States', 'Build React apps'),
    'Accepts valid Senior Frontend Engineer remote role'
  );
  assert(
    isStrictFrontend('Lead Front-End Engineer (Vue.js)', 'Remote', 'Work with Vue 3 and TypeScript'),
    'Accepts valid Lead Front-End Engineer role'
  );
  assert(
    !isStrictFrontend('Cloudforce One REACT Analyst', 'Remote - United States', 'Threat intelligence'),
    'Rejects non-developer REACT Analyst security role'
  );
  assert(
    !isStrictFrontend('Frontend Chip Design Engineer', 'Remote - United States', 'ASIC verification'),
    'Rejects hardware chip design / RTL frontend role'
  );
  assert(
    !isStrictFrontend('Senior Full-Stack Engineer (React/Node)', 'Remote', 'Fullstack role'),
    'Rejects fullstack role'
  );
  assert(
    !isStrictFrontend('Senior Frontend Developer', 'Berlin, Germany', 'This is a hybrid role based in our office.'),
    'Rejects hybrid role stated in description'
  );
  assert(
    isExplicitlyNonRemote('Roles that are based in an office are onsite Tuesday, Wednesday, and Thursday.', 'Frontend Engineer', 'San Mateo, CA'),
    'Detects onsite weekday schedule in description'
  );
  assert(
    isExplicitlyNonRemote('Location Type: Hybrid\nLocation: Mountain View, CA', 'Senior Software Engineer, Frontend', 'Mountain View, CA'),
    'Detects Location Type: Hybrid in description'
  );

  // 2. Location & URL normalization
  assert(
    normalizeLocationAndCountry('Worldwide').country === 'Global' &&
      normalizeLocationAndCountry('Worldwide').location === 'Remote - Global',
    'Normalizes Worldwide to Remote - Global / Global'
  );
  assert(
    normalizeLocationAndCountry('Remote').country === 'Remote' &&
      normalizeLocationAndCountry('Remote').location === 'Remote',
    'Keeps generic Remote without falsely assuming Worldwide'
  );
  assert(
    normalizeUrlKey('https://example.com/jobs/123/?utm_source=api&ref=test') ===
      'https://example.com/jobs/123',
    'Strips tracking params and trailing slash in normalizeUrlKey'
  );

  // 3. RSS XML parser
  const rssSample = `
    <rss><channel>
      <item>
        <title><![CDATA[Senior Frontend Engineer at Acme]]></title>
        <link>https://example.com/jobs/1</link>
        <pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate>
        <description><![CDATA[<p>Build <strong>React</strong> UIs.</p>]]></description>
      </item>
    </channel></rss>
  `;
  const parsedItems = parseRssItems(rssSample);
  assert(
    parsedItems.length === 1 &&
      parsedItems[0].title === 'Senior Frontend Engineer at Acme' &&
      parsedItems[0].link === 'https://example.com/jobs/1',
    'parseRssItems parses CDATA titles and links cleanly'
  );

  // 4. Build & dedupe behavior (URL tracking variant + Title+Company+Country)
  const jobs: Array<Record<string, unknown>> = [];
  const state = { processedJobIds: [] as string[], completedCountries: [] as string[] };
  const { existingApplyUrls, existingNormUrls, existingHashes } = buildDedupeContext(jobs);

  const firstSaved = buildAndSaveJob(
    {
      title: 'Senior React Developer',
      companyName: 'Vercel',
      applyUrl: 'https://vercel.com/careers/react-1?utm_source=feed',
      description: 'Build Next.js and React experiences remotely.',
      location: 'United States',
      country: 'United States',
      postedAt: new Date().toISOString(),
    },
    jobs,
    existingApplyUrls,
    existingHashes,
    state,
    '',
    existingNormUrls
  );
  assert(firstSaved && jobs.length === 1, 'Saves valid fresh remote frontend job');

  const dupUrlSaved = buildAndSaveJob(
    {
      title: 'Senior React Developer',
      companyName: 'Vercel',
      applyUrl: 'https://vercel.com/careers/react-1?ref=other',
      description: 'Build Next.js and React experiences remotely.',
      location: 'United States',
      country: 'United States',
      postedAt: new Date().toISOString(),
    },
    jobs,
    existingApplyUrls,
    existingHashes,
    state,
    '',
    existingNormUrls
  );
  assert(!dupUrlSaved && jobs.length === 1, 'Deduplicates normalized URL across tracking variants');

  const dupTcSaved = buildAndSaveJob(
    {
      title: 'Senior React Developer - Remote',
      companyName: 'Vercel',
      applyUrl: 'https://boards.greenhouse.io/vercel/jobs/999',
      description: 'Build Next.js and React experiences remotely.',
      location: 'United States',
      country: 'United States',
      postedAt: new Date().toISOString(),
    },
    jobs,
    existingApplyUrls,
    existingHashes,
    state,
    '',
    existingNormUrls
  );
  assert(!dupTcSaved && jobs.length === 1, 'Deduplicates identical (company, normalized title, country)');

  const oldSaved = buildAndSaveJob(
    {
      title: 'Staff Frontend Engineer',
      companyName: 'Linear',
      applyUrl: 'https://linear.app/careers/old-job',
      description: 'Remote TypeScript role',
      location: 'Worldwide',
      country: 'Global',
      postedAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString(),
    },
    jobs,
    existingApplyUrls,
    existingHashes,
    state,
    '',
    existingNormUrls
  );
  assert(!oldSaved && jobs.length === 1, 'Rejects jobs older than 30 days');

  // 5. LinkedIn Public Guest API parsers
  const sampleSearchHtml = `
    <li>
      <div class="base-card" data-entity-urn="urn:li:jobPosting:4459277902">
        <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/senior-frontend-at-circle-4459277902?position=1"></a>
        <h3 class="base-search-card__title">Senior Software Engineer, Frontend</h3>
        <h4 class="base-search-card__subtitle"><a href="#">Circle</a></h4>
        <span class="job-search-card__location">San Diego, CA</span>
        <time class="job-search-card__listdate" datetime="2026-12-27">1 day ago</time>
      </div>
    </li>
  `;
  const cards = parseLinkedInSearchCards(sampleSearchHtml);
  assert(
    cards.length === 1 &&
      cards[0].jobId === '4459277902' &&
      cards[0].title === 'Senior Software Engineer, Frontend' &&
      cards[0].company === 'Circle' &&
      cards[0].cardLocation === 'San Diego, CA' &&
      cards[0].postedAt === '2026-12-27',
    'parseLinkedInSearchCards extracts jobId, title, company, location, and date'
  );

  const offsiteDetailHtml = `
    <div class="top-card-layout__cta-container">
      <button class="sign-up-modal__outlet">Apply</button>
      <div class="contextual-sign-in-modal" data-impression-id="public_jobs_apply-link-offsite_contextual-sign-in-modal"></div>
    </div>
    <img class="artdeco-entity-image" data-delayed-url="https://media.licdn.com/logo.png?a=1&amp;b=2" />
    <div class="show-more-less-html__markup">Build fast React and TypeScript UIs.<br><p>Fully remote team.</p></div>
  `;
  const parsedOffsite = parseLinkedInJobDetail(offsiteDetailHtml);
  assert(
    !parsedOffsite.isEasyApply &&
      parsedOffsite.logoUrl === 'https://media.licdn.com/logo.png?a=1&b=2' &&
      parsedOffsite.description.includes('Build fast React and TypeScript UIs.'),
    'parseLinkedInJobDetail parses offsite posting description and logo'
  );

  const easyApplyDetailHtml = `
    <div class="top-card-layout__cta-container">
      <button class="apply-button">Easy Apply</button>
    </div>
    <div class="show-more-less-html__markup">Role description</div>
  `;
  assert(
    parseLinkedInJobDetail(easyApplyDetailHtml).isEasyApply === true,
    'parseLinkedInJobDetail flags Easy Apply postings'
  );

  const searchUrl = buildSearchUrl('United States', 'frontend developer', 10);
  assert(
    searchUrl.includes('jobs-guest/jobs/api/seeMoreJobPostings/search') &&
      searchUrl.includes('geoId=103644278') &&
      searchUrl.includes('f_WT=2') &&
      searchUrl.includes('start=10'),
    'buildSearchUrl constructs valid LinkedIn Guest API search URL'
  );

  assert(
    resolveLinkedInLocation('Worldwide', 'Minneapolis, MN', '').country === 'United States',
    'resolveLinkedInLocation normalizes US city/state strings to United States'
  );
  assert(
    hasUnremoteOfficeSignal('San Mateo, CA', 'Roles based in an office are onsite 3 days a week.') === true,
    'hasUnremoteOfficeSignal detects office-based postings missing explicit remote'
  );

  console.log('\n🎉 All Public Scraper & LinkedIn Guest API tests passed successfully!');
}

runTests();

export {};
