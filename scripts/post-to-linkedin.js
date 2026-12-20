#!/usr/bin/env node
/**
 * Automated LinkedIn Poster (Remote Frontend Jobs, Community Referrals & Employer Hiring)
 * 
 * Generates varied, high-performing, algorithm-friendly LinkedIn posts tailored to frontend engineers:
 *   - 10 rotating content archetypes (live role spotlights, real market data breakdowns, direct ATS strategy,
 *     insider referrals, tab-fatigue, 72-hour early apply speed, stack briefs, honest ROI, curation rules, seniority)
 *   - 6 rotating hook formulas & 6 writer personas to prevent template fatigue
 *   - Live market snapshot & randomized sample roles loaded from data/jobs.json
 *   - Curiosity-driven hooks above the fold (no top links, no brand spam, no ALL-CAPS/emoji overload)
 *   - Engagement question + high-intent CTA link to FrontendEngineers.com / Pro ($9/mo) / Referrals
 *   - 3-5 topic-matched hashtags at the end
 * 
 * Flags:
 *   --dry-run    - Generate the post but don't publish to LinkedIn
 *   --short      - Generate a compact post (550-800 chars) instead of standard long-form
 *   --long       - Explicit long-form flag (now standard by default: 850-1250 chars)
 *   --hourly     - Run in continuous daemon mode, posting once every hour (60 min)
 *   --loop <min> - Run in continuous daemon mode every <min> minutes
 * 
 * Usage:
 *   node scripts/post-to-linkedin.js --dry-run
 *   node scripts/post-to-linkedin.js
 *   node scripts/post-to-linkedin.js --hourly
 */

const fs = require('fs');
const os = require('os');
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

// Diverse, high-performing LinkedIn content archetypes designed for reach, trust, and Pro conversions
const CREATIVE_THEMES = [
  {
    id: 'live_role_spotlight',
    name: 'Live Remote Role Spotlight',
    format: 'Hook with real live role count -> 4 real open roles sampled from today\'s feed (Title at Company - Region/Stack, NO apply URLs) -> 2-line takeaway on what teams are hiring for -> bridge to browsing free & unlocking direct career links + employee referrals with Pro ($9/mo) -> discussion question -> CTA link.',
    angle: 'Prove the jobs are real and active right now by showcasing genuine remote frontend roles from our curated board, while highlighting that direct 1-click company career links, full specs, and internal referrals are unlocked in Pro.',
    proPitchFocus: 'Readers can see the open job titles and companies for free, then unlock the direct career-page apply link, full job specs, and internal referrals for $9/mo so they skip crowded job boards.',
    targetUrl: 'https://www.frontendengineers.com',
    ctaExamples: [
      'Browse all active roles free and unlock direct company apply links with Pro:',
      'See the full live list here - Pro unlocks 1-click career links and referrals for $9/mo:',
      'Check which roles fit your stack today:'
    ],
    hashtagPool: ['#FrontendDeveloper', '#ReactJS', '#RemoteJobs', '#TypeScript', '#FrontendJobs', '#WebDevelopment', '#TechHiring']
  },
  {
    id: 'market_data_breakdown',
    name: 'Frontend Stack Demand Data Breakdown',
    format: 'Surprising stat hook using live stack counts -> crisp 3-4 line data breakdown comparing React, TypeScript, Next.js, Angular, and Vue demand -> practical takeaway on positioning your profile -> bridge to AI stack & remote-scope filters in Pro ($9/mo) -> question asking what stack devs are betting on -> CTA link.',
    angle: 'Share authentic market telemetry from our live remote frontend dataset to earn saves, shares, and developer comments, then show how Pro saves hours by filtering directly by stack, seniority, and country/global scope.',
    proPitchFocus: 'Highlight how Pro ($9/mo) gives AI-powered tech stack, seniority, and remote-scope filters plus daily morning inbox alerts matching your exact stack.',
    targetUrl: 'https://www.frontendengineers.com',
    ctaExamples: [
      'Filter the live remote frontend dataset by your exact stack:',
      'Explore open roles by framework and unlock AI filters + direct apply links with Pro:',
      'See the live numbers for your stack here:'
    ],
    hashtagPool: ['#TypeScript', '#ReactJS', '#NextJS', '#FrontendEngineering', '#RemoteWork', '#JavaScript', '#WebDev']
  },
  {
    id: 'easy_apply_trap',
    name: 'Why Direct ATS Links Beat Easy Apply Queues',
    format: 'Sharp hook on the 500-applicant Easy Apply black hole -> clear contrast between aggregator spam queues and applying directly on company career pages (Greenhouse, Lever, Ashby) -> how FrontendEngineers.com Pro solves this in 1 click for $9/mo -> question about direct vs Easy Apply response rates -> CTA link.',
    angle: 'Educate engineers on why Easy Apply buries strong profiles behind hundreds of automated submissions, whereas direct company career links put them in front of real hiring teams faster.',
    proPitchFocus: 'Pro ($9/mo, cancel anytime) unlocks 1-click direct apply links straight to company career pages plus daily morning alerts so you hit applications early.',
    targetUrl: 'https://www.frontendengineers.com/pricing',
    ctaExamples: [
      'Unlock 1-click direct company apply links and referrals with Pro - $9/mo:',
      'Skip the Easy Apply crowd and get Pro access here:',
      'See everything included in the $9/mo Pro membership:'
    ],
    hashtagPool: ['#JobSearch', '#FrontendDeveloper', '#SoftwareEngineering', '#RemoteJobs', '#TechCareers', '#CareerAdvice', '#ReactJS']
  },
  {
    id: 'insider_referrals',
    name: 'The Hidden Employee Referral Channel',
    format: 'Hook about how cold resumes get filtered out vs referred candidates -> concise breakdown of how FrontendEngineers.com Community Referrals connect devs directly with engineers inside hiring companies -> Pro value anchor ($9/mo) -> question about whether referrals got them their best interviews -> CTA link.',
    angle: 'Spotlight the underrated Community Referrals feature where developers working inside tech companies share internal referral links and direct emails exclusively for Pro members.',
    proPitchFocus: 'One genuine employee referral can bypass weeks of automated screening—included in the $9/mo Pro membership alongside 1,300+ curated remote roles.',
    targetUrl: 'https://www.frontendengineers.com/referrals',
    ctaExamples: [
      'Explore live Community Referrals and unlock internal links with Pro:',
      'See which companies have open employee referrals right now:',
      'Bypass cold resume screens via our Community Referrals hub:'
    ],
    hashtagPool: ['#TechReferrals', '#FrontendDeveloper', '#RemoteJobs', '#TechCareers', '#Networking', '#SoftwareEngineer', '#ReactJS']
  },
  {
    id: 'tab_overload_before_after',
    name: 'The Weekly Job-Search Time Tax',
    format: 'Relatable micro-scenario hook about juggling 15 noisy tabs -> honest breakdown of where frontend devs lose hours (backend clutter, hybrid disguised as remote, expired listings) -> clean before/after contrast with FrontendEngineers.com -> $9/mo Pro pitch -> question on biggest job-board annoyance -> CTA link.',
    angle: 'Address the real exhaustion of sifting through fullstack, Java, Python, and hybrid listings on generic boards when all you want is pure remote frontend roles.',
    proPitchFocus: 'For $9/mo (cancel the moment you accept an offer), Pro turns a scattered 10-hour weekly hunt into a focused morning routine with saved presets and daily email alerts.',
    targetUrl: 'https://www.frontendengineers.com',
    ctaExamples: [
      'See today\'s strictly remote, strictly frontend feed:',
      'Browse the curated feed free or go Pro for $9/mo:',
      'Ditch the noisy boards and check open frontend roles here:'
    ],
    hashtagPool: ['#FrontendDeveloper', '#RemoteWork', '#JavaScript', '#WebDevelopment', '#DeveloperLife', '#RemoteJobs', '#TypeScript']
  },
  {
    id: 'early_72h_window',
    name: 'The First-72-Hours Speed Advantage',
    format: 'Urgent tactical hook on why timing beats volume in remote hiring -> explain what happens in the first 72 hours after a role opens -> how daily curated alerts + freshness indicators in Pro help you apply first -> question on timing vs resume tweaking -> CTA link.',
    angle: 'Show why applying to 10 fresh roles within 72 hours beats applying to 100 two-week-old listings, and how Pro sends 10+ fresh matching roles to your inbox every morning.',
    proPitchFocus: 'Morning inbox alerts, 72-hour freshness flags, and direct career-page links for $9/mo put you in the first wave of candidates before postings saturate.',
    targetUrl: 'https://www.frontendengineers.com/pricing',
    ctaExamples: [
      'Get 10+ fresh remote frontend roles in your inbox every morning with Pro:',
      'Unlock early-apply alerts and direct career links - $9/mo:',
      'Upgrade to Pro and apply in the first wave:'
    ],
    hashtagPool: ['#FrontendJobs', '#RemoteJobs', '#ReactJS', '#JobSearchTips', '#TechHiring', '#WebDevelopment', '#TypeScript']
  },
  {
    id: 'stack_deep_dive',
    name: 'Stack-Specific Hiring Brief',
    format: 'Focused hook calling out one specific frontend stack from today\'s live data -> exact live role count for that stack + 3 matching sample roles from the feed -> quick tip on what hiring teams pair with it -> Pro unlock pitch for filtering & direct links -> question for devs in that stack -> CTA link.',
    angle: 'Speak directly to React, TypeScript, Next.js, Angular, or Vue specialists with concrete role counts and live company examples so the post feels tailor-made.',
    proPitchFocus: 'Unlock full job requirements, AI stack filtering, and 1-click direct company links for your exact tech stack at $9/mo.',
    targetUrl: 'https://www.frontendengineers.com',
    ctaExamples: [
      'Filter live remote roles for your exact stack:',
      'Browse open roles free and unlock full specs with Pro ($9/mo):',
      'See all matching remote roles right now:'
    ],
    hashtagPool: ['#ReactJS', '#TypeScript', '#NextJS', '#VueJS', '#Angular', '#FrontendDeveloper', '#RemoteJobs']
  },
  {
    id: 'roi_honest_math',
    name: 'The Honest $9 Job-Search Math',
    format: 'Candid, no-hype hook about why engineers over-optimize free tools while losing weeks of salary -> calm comparison of the cost of an extra month searching vs $9/mo Pro access -> concrete list of what unlocks immediately (direct links, referrals, AI filters, daily alerts, cancel anytime) -> question -> CTA link.',
    angle: 'Frame the $9/month Pro subscription rationally without cheesy sales cliches: clear, low-risk utility with Cards, Apple Pay, UPI, and PayPal support and zero lock-in.',
    proPitchFocus: 'No hype—just $9/mo (cancel anytime) for direct ATS links, employee referrals, full job specs, and daily curated morning alerts.',
    targetUrl: 'https://www.frontendengineers.com/pricing',
    ctaExamples: [
      'Compare Free vs Pro and unlock everything for $9/mo:',
      'Try Pro for a month - cancel anytime with zero hassle:',
      'Unlock direct links, referrals, and daily alerts here:'
    ],
    hashtagPool: ['#FrontendDeveloper', '#RemoteJobs', '#TechCareers', '#SoftwareEngineering', '#WebDevelopment', '#CareerGrowth']
  },
  {
    id: 'anti_ghost_curation',
    name: 'How We Strip Out Fake Remote & Backend Clutter',
    format: 'Hook exposing a frustrating job-board trick (hybrid disguised as remote, consultancy spam, backend roles tagged React) -> concise peek at the strict filtering rules behind FrontendEngineers.com -> why engineers trust a clean feed + Pro benefits -> question -> CTA link.',
    angle: 'Build high trust by showing the actual engineering rigor behind curation—strictly frontend titles, strictly remote, zero hybrid bait-and-switch, zero consultancy clutter.',
    proPitchFocus: 'Browse clean job titles free, then unlock full requirements, direct career links, and referrals with Pro ($9/mo).',
    targetUrl: 'https://www.frontendengineers.com',
    ctaExamples: [
      'Explore a feed with zero hybrid traps and zero backend noise:',
      'See the cleaned, verified remote frontend feed:',
      'Browse free or unlock direct links with Pro:'
    ],
    hashtagPool: ['#RemoteWork', '#FrontendEngineering', '#WebDevelopment', '#TechJobs', '#ReactJS', '#TypeScript']
  },
  {
    id: 'seniority_roadmap',
    name: 'Junior vs Mid vs Senior Remote Reality',
    format: 'Data-backed hook using the live Senior/Mid/Junior role split -> 2-3 sharp observations on how competition differs by level -> tactical advice to stop spraying resumes -> how Pro seniority & remote-scope filters target winnable roles -> question asking engineers their target level -> CTA link.',
    angle: 'Use real seniority distribution numbers from today\'s dataset to give actionable guidance while proving how FrontendEngineers.com helps each tier target realistic remote roles.',
    proPitchFocus: 'Filter immediately by Seniority, Remote Scope (Global vs Country), and Tech Stack + access direct career links and referrals for $9/mo.',
    targetUrl: 'https://www.frontendengineers.com/pricing',
    ctaExamples: [
      'Filter remote frontend jobs by your exact seniority level with Pro:',
      'Unlock seniority, stack, and remote-scope filters for $9/mo:',
      'Start targeting the right roles with Pro:'
    ],
    hashtagPool: ['#FrontendDeveloper', '#SeniorEngineer', '#JuniorDeveloper', '#RemoteJobs', '#TechHiring', '#WebDev']
  }
];

const HOOK_STYLES = [
  {
    name: 'Surprising Data Point',
    instruction: 'Open with a concrete, unexpected number or ratio strictly from the LIVE VERIFIED DATA below - never invent unverified stats. Keep Line 1 under 14 words, no brand name in Line 1, and add a short Line 2 that creates curiosity.'
  },
  {
    name: 'Contrarian Truth',
    instruction: 'Challenge a common assumption frontend devs hold about remote hiring in 1 crisp sentence, followed by a sharp 1-line twist before the "...see more" fold.'
  },
  {
    name: 'Micro-Scenario',
    instruction: 'Open with a vivid 2-line developer moment (e.g., applying on a generic board vs landing an interview) that creates instant recognition before pivoting to the insight.'
  },
  {
    name: 'Pattern Observation',
    instruction: 'Start like a builder sharing field notes from scanning 1,300+ live frontend roles this week—neutral, credible, zero hype.'
  },
  {
    name: 'Diagnostic Question',
    instruction: 'Open with a specific, thought-provoking question about interview conversion, job-search friction, or stack demand that invites readers to stop and reflect.'
  },
  {
    name: 'Quiet Builder Breakdown',
    instruction: 'Start with a transparent, direct statement about why generic job sites break for frontend engineers and what actually fixes the funnel.'
  }
];

const VOICE_STYLES = [
  'Analytical, data-minded senior engineer sharing concrete numbers with peers.',
  'Candid indie product builder explaining what works without marketing fluff.',
  'Pragmatic tech career strategist focused on signal over noise.',
  'Short, punchy storyteller using crisp 1-line paragraphs and clear contrast.',
  'Direct, no-BS frontend mentor giving practical tactical advice.',
  'Curious researcher unpacking live hiring trends in plain English.'
];

const HASHTAG_POOL = [
  '#FrontendDeveloper',
  '#RemoteJobs',
  '#ReactJS',
  '#TypeScript',
  '#NextJS',
  '#WebDevelopment',
  '#JavaScript',
  '#FrontendEngineering',
  '#RemoteWork',
  '#TechCareers',
  '#SoftwareEngineering',
  '#VueJS',
  '#Angular'
];

const FALLBACK_HOOKS = [
  'Most frontend engineers are not failing interviews because of their code—they are applying where 500 others already clicked.',
  'Scanned over 1,300 active remote frontend roles this week. One hiring pattern stood out.',
  'If you spend more time filtering out backend and hybrid listings than coding, your job-search funnel is broken.',
  'Two React engineers apply to the same remote company on Tuesday morning. Only one gets an interview.'
];

const JOBS_JSON_PATH = path.resolve(__dirname, '../data/jobs.json');

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cleanRoleTextForPost(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\s*\([^)]*\)/g, (m) => {
      const inner = m.trim().slice(1, -1).trim();
      if (!inner || /^(m\/w\/d|f\/m\/d|bt-\d+|wfh.*|full[\s-]*time|part[\s-]*time|remote)$/i.test(inner)) {
        return '';
      }
      return ` - ${inner}`;
    })
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function summarizeLocationForPost(location) {
  if (!location || typeof location !== 'string') return 'Remote';
  const cleaned = cleanRoleTextForPost(location);
  const parts = cleaned.replace(/^remote\s*-\s*/i, '').split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return 'Remote';
  if (parts.length > 3) return 'Remote - Europe / Multi-Region';
  return cleaned.length <= 36 ? cleaned : `Remote - ${parts.slice(0, 2).join(', ')}`;
}

function formatStackLabel(key) {
  const map = {
    react: 'React',
    typescript: 'TypeScript',
    javascript: 'JavaScript',
    css: 'CSS',
    html: 'HTML',
    nextjs: 'Next.js',
    angular: 'Angular',
    vue: 'Vue',
    tailwind: 'Tailwind CSS',
    redux: 'Redux',
    accessibility: 'Accessibility',
    graphql: 'GraphQL'
  };
  return map[key] || key.charAt(0).toUpperCase() + key.slice(1);
}

function loadMarketSnapshot(jobsPath = JOBS_JSON_PATH) {
  const fallback = {
    totalJobs: 1350,
    totalCompanies: 700,
    stackCounts: [
      { name: 'React', count: 980 },
      { name: 'TypeScript', count: 790 },
      { name: 'JavaScript', count: 730 },
      { name: 'Angular', count: 290 },
      { name: 'Next.js', count: 245 },
      { name: 'Vue', count: 190 }
    ],
    seniorityCounts: { junior: 100, mid: 510, senior: 610, lead: 140 },
    globalCount: 9,
    countryCount: 1340,
    sampleRoles: [
      { title: 'Senior Frontend Engineer', company: 'Zeta Global', location: 'Remote - United States', stack: ['React', 'TypeScript'] },
      { title: 'Senior React Engineer - Next.js', company: 'CommIT', location: 'Remote - Armenia', stack: ['React', 'Next.js', 'TypeScript'] },
      { title: 'Frontend Developer', company: 'TECDATA ENGINEERING', location: 'Remote - Spain', stack: ['React', 'Next.js', 'TypeScript'] },
      { title: 'Senior Web Developer', company: 'ManTech', location: 'Remote - United States', stack: ['Angular', 'TypeScript'] }
    ],
    spotlightStack: {
      name: 'React',
      count: 980,
      roles: [
        { title: 'Senior Frontend Engineer', company: 'Zeta Global', location: 'Remote - United States' },
        { title: 'Senior React Software Engineer', company: 'Humand', location: 'Remote - Argentina' },
        { title: 'Frontend Developer', company: 'TECDATA ENGINEERING', location: 'Remote - Spain' }
      ]
    }
  };

  try {
    if (!fs.existsSync(jobsPath)) return fallback;
    const raw = JSON.parse(fs.readFileSync(jobsPath, 'utf8'));
    const jobs = Array.isArray(raw) ? raw : [];
    const active = jobs.filter((j) => j && j.title && j.company?.name && j.applyUrl);
    if (active.length === 0) return fallback;

    const companies = new Set(active.map((j) => j.company.name.trim().toLowerCase()));
    const stackMap = {};
    const seniorityCounts = { junior: 0, mid: 0, senior: 0, lead: 0 };
    let globalCount = 0;
    let countryCount = 0;

    for (const j of active) {
      const tags = j.aiTags || {};
      for (const s of tags.stack || []) {
        stackMap[s] = (stackMap[s] || 0) + 1;
      }
      if (tags.seniority === 'junior') seniorityCounts.junior++;
      else if (tags.seniority === 'mid') seniorityCounts.mid++;
      else if (tags.seniority === 'senior') seniorityCounts.senior++;
      else if (tags.seniority === 'lead' || tags.seniority === 'principal') seniorityCounts.lead++;

      if (tags.remoteScope === 'GLOBAL') globalCount++;
      else countryCount++;
    }

    const stackCounts = Object.entries(stackMap)
      .filter(([k]) => !['html', 'css', 'jest', 'cypress', 'storybook', 'sass', 'accessibility'].includes(k))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k, count]) => ({ key: k, name: formatStackLabel(k), count }));

    const cleanCandidates = active.filter((j) => {
      const combo = `${j.title} ${j.company.name}`;
      if (/(intern|volunteer|test company|unknown company|confidential|anonymous|stealth|undisclosed|bairesdev|staffing|recruit|consult|outsourc|desarrollador|desenvolvedor|entwickler|react native)/i.test(combo)) {
        return false;
      }
      if (!/(frontend|front-end|front end|react|next\.js|nextjs|vue|angular|ui engineer|web developer)/i.test(j.title)) {
        return false;
      }
      const cleanTitle = cleanRoleTextForPost(j.title);
      return cleanTitle.length >= 10 && cleanTitle.length <= 58 && /^[A-Za-z0-9\s\-\/,&.+]+$/.test(cleanTitle);
    });

    const dedupedByCompany = [];
    const usedCompanies = new Set();
    for (const j of shuffleArray(cleanCandidates)) {
      const cKey = j.company.name.trim().toLowerCase();
      if (usedCompanies.has(cKey)) continue;
      usedCompanies.add(cKey);
      dedupedByCompany.push({
        title: cleanRoleTextForPost(j.title),
        company: cleanRoleTextForPost(j.company.name),
        location: summarizeLocationForPost(j.location),
        stack: (j.aiTags?.stack || []).slice(0, 3).map(formatStackLabel),
        rawStack: j.aiTags?.stack || []
      });
      if (dedupedByCompany.length >= 40) break;
    }

    const sampleRoles = dedupedByCompany.slice(0, 5);
    const spotlightCandidates = stackCounts.filter((s) => ['react', 'typescript', 'nextjs', 'angular', 'vue'].includes(s.key));
    const chosenStack = spotlightCandidates.length > 0
      ? spotlightCandidates[Math.floor(Math.random() * spotlightCandidates.length)]
      : { key: 'react', name: 'React', count: stackMap.react || 900 };

    const spotlightRoles = dedupedByCompany
      .filter((r) => r.rawStack.includes(chosenStack.key))
      .slice(0, 3);

    return {
      totalJobs: active.length,
      totalCompanies: companies.size,
      stackCounts: stackCounts.length > 0 ? stackCounts : fallback.stackCounts,
      seniorityCounts,
      globalCount,
      countryCount,
      sampleRoles: sampleRoles.length > 0 ? sampleRoles : fallback.sampleRoles,
      spotlightStack: {
        name: chosenStack.name,
        count: chosenStack.count,
        roles: spotlightRoles.length > 0 ? spotlightRoles : fallback.spotlightStack.roles
      }
    };
  } catch {
    return fallback;
  }
}

const HISTORY_CACHE_PATH = path.join(os.tmpdir(), 'fe-linkedin-post-history.json');

function loadRecentHistory(historyPath = HISTORY_CACHE_PATH) {
  try {
    if (!fs.existsSync(historyPath)) return [];
    const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    return Array.isArray(parsed) ? parsed.slice(-10) : [];
  } catch {
    return [];
  }
}

function saveRecentHistory(history, historyPath = HISTORY_CACHE_PATH) {
  try {
    fs.writeFileSync(historyPath, JSON.stringify((history || []).slice(-10)));
  } catch {
    // ignore temp cache write failures
  }
}

function pickVarietyConfig(recentHistory = [], options = {}) {
  const history = Array.isArray(recentHistory) ? recentHistory : [];
  const themeWindow = Math.max(1, CREATIVE_THEMES.length - 1);
  const hookWindow = Math.max(1, HOOK_STYLES.length - 1);
  const recentThemeIds = new Set(history.slice(-themeWindow).map((h) => h.themeId));
  const recentHookNames = new Set(history.slice(-hookWindow).map((h) => h.hookName));

  const themePool = CREATIVE_THEMES.filter((t) => !recentThemeIds.has(t.id));
  const activeThemes = themePool.length > 0 ? themePool : CREATIVE_THEMES;

  const hookPool = HOOK_STYLES.filter((h) => !recentHookNames.has(h.name));
  const activeHooks = hookPool.length > 0 ? hookPool : HOOK_STYLES;

  const isCI = options.isCI !== undefined ? options.isCI : process.env.CI === 'true';
  const nowHour = Math.floor((options.nowMs ?? Date.now()) / (60 * 60 * 1000));

  const theme = isCI && history.length === 0
    ? activeThemes[nowHour % activeThemes.length]
    : activeThemes[Math.floor(Math.random() * activeThemes.length)];

  const hookStyle = isCI && history.length === 0
    ? activeHooks[(nowHour + Math.floor(nowHour / activeThemes.length)) % activeHooks.length]
    : activeHooks[Math.floor(Math.random() * activeHooks.length)];

  const voiceStyle = VOICE_STYLES[Math.floor(Math.random() * VOICE_STYLES.length)];
  const ctaLine = theme.ctaExamples[Math.floor(Math.random() * theme.ctaExamples.length)];
  const hashtags = shuffleArray(theme.hashtagPool).slice(0, 4);

  return { theme, hookStyle, voiceStyle, ctaLine, hashtags };
}

// ─── Gemini Prompt Builder ───────────────────────────────────

function buildPrompt(theme, isLong, randomSalt, options = {}) {
  const snapshot = options.marketSnapshot || loadMarketSnapshot();
  const hookStyle = options.hookStyle || HOOK_STYLES[Math.floor(Math.random() * HOOK_STYLES.length)];
  const voiceStyle = options.voiceStyle || VOICE_STYLES[Math.floor(Math.random() * VOICE_STYLES.length)];
  const ctaLine = options.ctaLine || theme.ctaExamples?.[0] || 'Browse active roles or unlock Pro:';
  const targetUrl = theme.targetUrl || 'https://www.frontendengineers.com';
  const hashtags = options.hashtags || shuffleArray(theme.hashtagPool || HASHTAG_POOL).slice(0, 4);
  const recentHooks = (options.recentHistory || [])
    .slice(-5)
    .map((h) => h.hookLine)
    .filter(Boolean);

  const stackSummary = snapshot.stackCounts
    .slice(0, 5)
    .map((s) => `${s.name}: ${s.count.toLocaleString('en-US')}`)
    .join(' | ');

  const roleLines = snapshot.sampleRoles
    .slice(0, 5)
    .map((r) => `- ${r.title} at ${r.company} - ${r.location}${r.stack.length ? ` - ${r.stack.slice(0, 2).join(', ')}` : ''}`)
    .join('\n');

  const spotlightLines = snapshot.spotlightStack.roles
    .map((r) => `- ${r.title} at ${r.company} - ${r.location}`)
    .join('\n');

  const lengthRange = isLong ? '850 to 1250 characters' : '550 to 800 characters';
  const recentAvoidBlock = recentHooks.length > 0
    ? `\nDO NOT echo or resemble these recent opening lines:\n${recentHooks.map((l) => `- "${l}"`).join('\n')}`
    : '';

  return `You are a sharp technical writer and career growth strategist for frontend engineers writing organic, high-reach LinkedIn posts for FrontendEngineers.com.

Your goal: Write ONE fresh, genuinely engaging LinkedIn post (${lengthRange}) that earns high organic reach (dwell time + "...see more" clicks + developer comments), drives curious traffic to our website link, and makes readers genuinely eager to unlock the $9/month Pro membership.

---
TODAY'S CREATIVE BRIEF (Follow this unique combination—never fall back to generic templates):
- Archetype: ${theme.name}
- Required Format: ${theme.format}
- Core Angle: ${theme.angle}
- Pro Conversion Focus: ${theme.proPitchFocus}
- Opening Hook Style: ${hookStyle.name} - ${hookStyle.instruction}
- Writer Persona: ${voiceStyle}
- Destination CTA Line: ${ctaLine}
- Destination URL: ${targetUrl}
- Suggested Hashtags (pick 3-5): ${hashtags.join(' ')}
(Variation salt: ${randomSalt} - never output this number)
${recentAvoidBlock}

---
LIVE VERIFIED DATA FROM FRONTENDENGINEERS.COM (Use only facts relevant to today's archetype—do NOT invent fake salaries, fake companies, or fake stats):
- Active curated remote frontend roles: ${snapshot.totalJobs.toLocaleString('en-US')}
- Hiring companies sourced: ${snapshot.totalCompanies.toLocaleString('en-US')}+
- Live stack demand: ${stackSummary}
- Seniority mix: Senior ${snapshot.seniorityCounts.senior}, Mid ${snapshot.seniorityCounts.mid}, Lead/Principal ${snapshot.seniorityCounts.lead}, Junior ${snapshot.seniorityCounts.junior}
- Spotlight stack today: ${snapshot.spotlightStack.name} with ${snapshot.spotlightStack.count.toLocaleString('en-US')} open remote roles
Sample live roles currently on FrontendEngineers.com (NEVER paste direct apply links—titles & companies are public free previews, direct links & referrals require Pro):
${roleLines}
Spotlight ${snapshot.spotlightStack.name} roles:
${spotlightLines}

PRODUCT FACTS (100% accurate—do not exaggerate):
- Free on FrontendEngineers.com: Browse active job titles, hiring companies, Remote tags, and 72-hour early-apply freshness tags.
- Pro Membership is $9/month, cancel anytime (Cards, Apple Pay, UPI, PayPal supported).
- Pro immediately unlocks:
  1. 1-click direct apply links straight to company career pages / ATS portals (skip aggregator queues)
  2. Exclusive Community Employee Referrals on the Referrals page - direct internal referral links & referrer contacts inside hiring teams
  3. AI-powered Tech Stack, Seniority & Remote Scope filters (Global vs Country-specific, zero backend/hybrid/staffing noise)
  4. Full job descriptions, requirements & 10+ fresh matching roles emailed every morning

---
LINKEDIN ALGORITHM & CONVERSION RULES (CRITICAL):
1. ABOVE THE FOLD (LINES 1-2):
   - LinkedIn cuts off posts after ~2 lines on mobile. Make Lines 1-2 impossible to scroll past so readers tap "...see more".
   - Do NOT put "FrontendEngineers.com", any URL, or a sales pitch in Line 1.
   - Use at most 0 or 1 subtle emoji in the first two lines.
2. NATURAL HUMAN TONE (ANTI-SPAM):
   - Engineers hate cheesy infomercial copy. STRICTLY BANNED phrases: "Stop opening 30 browser tabs", "literally $0.30 a day", "less than half a cup of coffee", "10,000x over", "NEVER need another job board again", "Here is why ambitious developers", "AGGRESSIVE".
   - NO ALL-CAPS section headers (write normal title/sentence case).
   - Use only 2 to 5 tasteful emojis across the ENTIRE post—never spam emoji clusters like 🚀🔥💎🛑⚡.
   - Mobile-first spacing: separate EVERY paragraph or thought with a blank line so there are never 3+ dense prose lines stacked together. Only keep bullet items ('•' or '→') on consecutive single lines.
   - Write "$9/mo" or "$9/month" with the dollar sign—never spell out "nine dollars". Format counts with commas like 1,362.
3. MAKE READERS WANT PRO:
   - Show proof (real numbers or real roles from the live data above) + name the exact bottleneck engineers feel (500-applicant Easy Apply black holes, hybrid traps, cold resume screens) + explain clearly that anyone can verify open job titles & companies free on FrontendEngineers.com, while Pro at $9/mo immediately unlocks direct company ATS links, internal employee referrals, AI stack/scope filters, and daily morning alerts.
4. EARN COMMENTS & CLICKS:
   - Right before the CTA link, include ONE crisp, specific question that frontend engineers will actually reply to in comments (e.g., comparing stacks, direct apply vs Easy Apply, or referral experience).
   - Place the CTA line and the single clickable link ${targetUrl} near the bottom (never at the top!). Mention FrontendEngineers.com naturally once in the lower body or CTA.
   - End with 3 to 5 hashtags selected from ${hashtags.join(' ')} on the final line.
5. TECHNICAL API CONSTRAINTS:
   - NO Markdown formatting: zero **bold**, zero *italics*, zero backticks.
   - NO parentheses anywhere in the post—LinkedIn API truncates text after unescaped parentheses. Use dashes '-' or commas instead!
   - Strict total length: ${lengthRange}.

Output ONLY the final LinkedIn post strictly between these exact delimiters:
===POST_START===
[Full LinkedIn post text]
===POST_END===`;
}

// ─── Gemini AI Generation ───────────────────────────────────

async function generatePostWithGemini(options = {}) {
  const recentHistory = Array.isArray(options.recentHistory)
    ? options.recentHistory
    : loadRecentHistory();
  const snapshot = options.marketSnapshot || loadMarketSnapshot();
  const { theme, hookStyle, voiceStyle, ctaLine, hashtags } = pickVarietyConfig(recentHistory);
  const randomSalt = Math.floor(Math.random() * 900000 + 100000);
  const prompt = buildPrompt(theme, IS_LONG, randomSalt, {
    marketSnapshot: snapshot,
    hookStyle,
    voiceStyle,
    ctaLine,
    hashtags,
    recentHistory,
  });

  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`   Trying model: ${model} (attempt ${attempt}/2, angle: "${theme.name}", hook: "${hookStyle.name}")...`);
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.95,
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
        const parts = data.candidates?.[0]?.content?.parts || [];
        const text = parts
          .filter((p) => !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('')
          .trim();
        if (!text) {
          console.warn(`   ⚠️ Gemini ${model} returned empty content.`);
          break;
        }

        // Extract post using delimiters with safe fallback
        let post = text;
        if (post.includes('===POST_START===')) {
          post = post.split('===POST_START===')[1];
          if (post.includes('===POST_END===')) {
            post = post.split('===POST_END===')[0];
          }
        }
        post = post.replace(/===+POST_START===+/gi, '').replace(/===+POST_END===+/gi, '').trim();

        const minChars = IS_LONG ? 300 : 180;
        if (post.length < minChars) {
          console.warn(`   ⚠️ Generated post too short (${post.length} chars). Retrying...`);
          continue;
        }

        // Enforce allowed URLs, clean spacing, and hashtag limits without destroying hook variety
        post = enforceAllowedLinks(post, {
          targetUrl: theme.targetUrl,
          ctaLine,
          defaultHashtags: hashtags,
        });

        const firstLine = (post.split('\n').find((l) => l.trim()) || '').trim();
        recentHistory.push({
          themeId: theme.id,
          hookName: hookStyle.name,
          hookLine: firstLine.slice(0, 120),
        });
        if (recentHistory.length > 10) recentHistory.shift();
        if (!options.recentHistory) {
          saveRecentHistory(recentHistory);
        }

        return post;
      } catch (err) {
        console.warn(`   ⚠️ Exception calling Gemini model ${model}: ${err.message}`);
      }
    }
  }

  throw new Error('Failed to generate post after exhausting available Gemini models');
}

// ─── Enforcement & Sanitization Helpers ──────────────────────

const ALLOWED_FE_URL_REGEX = /^https?:\/\/(?:www\.)?frontendengineers\.com(?:\/(?:pricing|referrals))?\/?$/i;

function isAllowedFrontendEngineersUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim().replace(/[.,!?;:]+$/, '');
  return ALLOWED_FE_URL_REGEX.test(trimmed);
}

function enforceAllowedLinks(text, options = {}) {
  const targetUrl = options.targetUrl || 'https://www.frontendengineers.com';
  const ctaLine = options.ctaLine || 'Browse active remote frontend roles or unlock Pro access:';
  const fallbackPool = options.defaultHashtags && options.defaultHashtags.length > 0
    ? options.defaultHashtags
    : HASHTAG_POOL;

  let cleaned = String(text || '').replace(/\r/g, '');

  // 1. Strip unauthorized third-party URLs while normalizing allowed FrontendEngineers.com URLs
  cleaned = cleaned.replace(/https?:\/\/[^\s\n<>()]+/gi, (rawUrl) => {
    const cleanCandidate = rawUrl.replace(/[.,!?;:]+$/, '');
    if (isAllowedFrontendEngineersUrl(cleanCandidate)) {
      return cleanCandidate.replace(/^http:\/\//i, 'https://').replace(/^https:\/\/frontendengineers\.com/i, 'https://www.frontendengineers.com');
    }
    return '';
  });

  // 2. Separate trailing/standalone hashtag lines from post body while preserving intentional single vs double newlines
  const rawLines = cleaned.split('\n');
  const bodyLines = [];
  const extractedTags = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (bodyLines.length > 0 && bodyLines[bodyLines.length - 1] !== '') {
        bodyLines.push('');
      }
      continue;
    }

    const tagsOnly = /^(?:#[a-zA-Z0-9_]+\s*)+$/.test(trimmed);
    if (tagsOnly) {
      const tags = trimmed.match(/#[a-zA-Z0-9_]+/g);
      if (tags) extractedTags.push(...tags);
      continue;
    }

    // Separate trailing hashtag clusters if placed on the same line as a URL or sentence
    const trailingTagsMatch = trimmed.match(/^(.*?)\s+((?:#[a-zA-Z0-9_]+\s*){2,})$/);
    if (trailingTagsMatch) {
      const mainPart = trailingTagsMatch[1].trim();
      const tags = trailingTagsMatch[2].match(/#[a-zA-Z0-9_]+/g);
      if (mainPart) bodyLines.push(mainPart);
      if (tags) extractedTags.push(...tags);
      continue;
    }

    bodyLines.push(trimmed);
  }

  while (bodyLines.length > 0 && bodyLines[bodyLines.length - 1] === '') {
    bodyLines.pop();
  }

  // 3. Ensure the opening hook (first 2 non-empty lines) never contains a raw URL that hurts LinkedIn dwell/see-more
  let nonEmptySeen = 0;
  for (let i = 0; i < bodyLines.length; i++) {
    if (!bodyLines[i]) continue;
    nonEmptySeen++;
    if (nonEmptySeen <= 2) {
      bodyLines[i] = bodyLines[i]
        .replace(/https?:\/\/[^\s]+/gi, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    } else {
      break;
    }
  }

  // Remove empty lines caused by top-line URL stripping
  const normalizedBodyLines = [];
  for (const line of bodyLines) {
    if (!line) {
      if (normalizedBodyLines.length > 0 && normalizedBodyLines[normalizedBodyLines.length - 1] !== '') {
        normalizedBodyLines.push('');
      }
    } else {
      normalizedBodyLines.push(line);
    }
  }
  while (normalizedBodyLines.length > 0 && normalizedBodyLines[normalizedBodyLines.length - 1] === '') {
    normalizedBodyLines.pop();
  }

  if (normalizedBodyLines.length === 0) {
    normalizedBodyLines.push(FALLBACK_HOOKS[Math.floor(Math.random() * FALLBACK_HOOKS.length)]);
  }

  let bodyText = normalizedBodyLines.join('\n').trim();

  // 4. Guarantee at least one clickable allowed FrontendEngineers.com URL in the post
  const hasAllowedUrl = /https:\/\/www\.frontendengineers\.com(?:\/(?:pricing|referrals))?/i.test(bodyText);
  if (!hasAllowedUrl) {
    bodyText = `${bodyText}\n\n${ctaLine}\n${targetUrl}`;
  }

  // 5. Keep 3-5 unique relevant hashtags at the very bottom (never static 8-tag spam)
  const combinedTags = extractedTags.length >= 3
    ? extractedTags
    : [...extractedTags, ...shuffleArray(fallbackPool)];
  const uniqueTags = [];
  const seenLower = new Set();
  for (const tag of combinedTags) {
    const t = tag.trim();
    if (!t || seenLower.has(t.toLowerCase())) continue;
    seenLower.add(t.toLowerCase());
    uniqueTags.push(t);
    if (uniqueTags.length >= 5) break;
  }

  const tagString = uniqueTags.join(' ');
  return tagString ? `${bodyText}\n\n${tagString}`.trim() : bodyText.trim();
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

async function runSinglePostingCycle(recentHistory = []) {
  if (!GEMINI_API_KEY) {
    throw new Error('Missing GEMINI_API_KEY environment variable');
  }

  console.log('\n🚀 Starting LinkedIn Post Cycle...');
  console.log(`⏰ Current Timestamp: ${new Date().toISOString()}`);
  console.log('═'.repeat(65));
  if (DRY_RUN) console.log('⚠️  DRY RUN MODE - will not publish to LinkedIn\n');
  if (IS_LONG) {
    console.log('📝 Long-form mode active (850-1,250 characters, high-engagement varied archetypes)\n');
  } else {
    console.log('📝 Compact mode active (550-800 characters)\n');
  }

  // 1. Generate single post with Gemini AI
  console.log('🤖 Generating LinkedIn post with Gemini AI...');
  const post = await generatePostWithGemini({ recentHistory });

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
    const recentHistory = loadRecentHistory();
    console.log(`🔁 Hourly continuous loop mode enabled: running every ${LOOP_INTERVAL_MINUTES} minutes.`);
    while (true) {
      try {
        await runSinglePostingCycle(recentHistory);
        saveRecentHistory(recentHistory);
      } catch (err) {
        console.error('❌ Cycle encountered an error:', err.message || err);
      }
      const nextTime = new Date(Date.now() + LOOP_INTERVAL_MINUTES * 60 * 1000).toLocaleTimeString();
      console.log(`\n⏳ Next hourly cycle will run in ${LOOP_INTERVAL_MINUTES} minutes (at ${nextTime}). Sleeping...`);
      await new Promise(r => setTimeout(r, LOOP_INTERVAL_MINUTES * 60 * 1000));
    }
  } else {
    const recentHistory = loadRecentHistory();
    await runSinglePostingCycle(recentHistory);
    saveRecentHistory(recentHistory);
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
  CREATIVE_THEMES,
  HOOK_STYLES,
  VOICE_STYLES,
  assertLinkedInAuthenticated,
  buildBrowserUserAgent,
  buildPrompt,
  buildStorageStateFromLiAt,
  cleanRoleTextForPost,
  enforceAllowedLinks,
  enterComposerText,
  extractTimezoneFromStorageState,
  hydrateLinkedInAuthSession,
  isAllowedFrontendEngineersUrl,
  isAuthWallUrl,
  loadMarketSnapshot,
  loadRecentHistory,
  openCompanyPostModal,
  parseOrgIds,
  parseProxyUrl,
  parseStorageState,
  pickVarietyConfig,
  postToCompanyPagesWithPlaywright,
  resolveCompanyPages,
  sanitizeForLinkedIn,
  saveRecentHistory,
  waitForAutoSignInIfNeeded,
};
