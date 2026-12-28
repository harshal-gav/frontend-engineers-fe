import fs from "fs";
import path from "path";
import { generateSlug, type Job } from "./jobs";
import { FIRESTORE_CACHE_TTL_MS, jobsCacheState } from "./jobs-cache";

// Companies whose Clearbit logos are known to actually work (real domains)
const KNOWN_GOOD_LOGO_DOMAINS = new Set([
  "affirm.com", "binance.com", "bairesdev.com", "capgemini.com",
  "cedar.com", "citi.com", "clearstreet.io", "clickup.com",
  "cloudbeds.com", "coinbase.com", "deel.com", "epamsystems.com",
  "fever.com", "finn.com", "flix.com", "fujitsu.com",
  "github.com", "gitlab.com", "hubspot.com", "ibm.com",
  "infosys.com", "jedox.com", "kraken.com", "lingaro.com",
  "mastercard.com", "meta.com", "metlife.com", "motorolasolutions.com",
  "nagarro.com", "nearform.com", "nebius.com", "netflix.com",
  "ntt.com", "pandadoc.com", "pigment.com", "pleo.com",
  "ramp.com", "reddit.com", "redditinc.com", "relativity.com",
  "roofr.com", "searchapi.com", "sensortower.com", "sentinelone.com",
  "shopify.com", "spotify.com", "spreetail.com", "stedi.com",
  "stripe.com", "supabase.com", "tailscale.com", "teamworks.com",
  "telus.com", "telusdigital.com", "transunion.com", "trmlabs.com",
  "twilio.com", "vercel.com", "vultr.com", "wealthfront.com",
  "whatnot.com", "xsolla.com", "zendesk.com", "qad.com",
  "refokus.com", "dataannotation.com", "lumanu.com", "spocket.com",
  "planner5d.com", "hover.com", "mable.com", "hired.com",
  "oscilar.com", "evlo.ai", "mimica.com", "netomi.com",
  "devart.com", "softup.com", "doda.com", "intuitionmachines.com",
  "optimal-dynamics.com", "optimaldynamics.com",
  "trustpayments.com", "unifonic.com", "veradigm.com",
  "zebratechnologies.com", "zeller.com", "personifycare.com",
  "thedyrt.com", "surgeai.com", "stackai.com",
  "patrianna.com", "snoonu.com", "keymate.com",
  "getcedar.com", "nogood.com", "microsourcing.com",
]);

/**
 * Check if a Clearbit logo URL points to a real company logo (not a generic globe).
 */
export function hasRealLogo(logoUrl: string | null): boolean {
  if (!logoUrl) return false;
  const match = logoUrl.match(/logo\.clearbit\.com\/(.+)/);
  if (!match) return !!logoUrl; // Non-clearbit URL, assume valid
  const domain = match[1];
  return KNOWN_GOOD_LOGO_DOMAINS.has(domain);
}

/**
 * Normalize a job title for deduplication.
 * Strips REF numbers, campaign IDs, language variants, etc.
 */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s*[-|]\s*remote\s*(work)?/gi, "")
    .replace(/\s*[-|]\s*trabajo\s*remoto/gi, "")
    .replace(/\s*[-|]\s*work\s*from\s*home/gi, "")
    .replace(/\s*\|\s*ref#?\d+/gi, "")
    .replace(/\s*ref#?\d+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Space out jobs so no single company appears within `spacing` positions of itself.
 */
function spaceOutCompanies(jobsArr: Job[], spacing: number): Job[] {
  const spacedJobs: Job[] = [];
  const remaining = [...jobsArr];
  const companyLastSeen = new Map<string, number>();

  while (remaining.length > 0) {
    let selectedIdx = -1;

    for (let i = 0; i < remaining.length; i++) {
      const company = remaining[i].company?.name || "";
      const lastSeenIdx = companyLastSeen.get(company);

      if (
        lastSeenIdx === undefined ||
        spacedJobs.length - lastSeenIdx > spacing
      ) {
        selectedIdx = i;
        break;
      }
    }

    // If we couldn't find one that satisfies the spacing, take the first available
    if (selectedIdx === -1) selectedIdx = 0;

    const selectedJob = remaining.splice(selectedIdx, 1)[0];
    spacedJobs.push(selectedJob);
    companyLastSeen.set(selectedJob.company?.name || "", spacedJobs.length - 1);
  }

  return spacedJobs;
}

const CONSULTANCY_NAMES = new Set([
  "bairesdev", "yo it consulting", "sme careers", "quik hire staffing",
  "hire feed", "frontline data solutions", "piper companies",
  "alignerr", "plan a technologies", "grupo digital", "corecruit (formerly quil)",
  "lateral group", "lateral benelux", "kreitech", "in all media",
  "sourcingxpress", "recruitgo careers", "recruitpoolz", "fetchjobs.co",
  "medinex workforce", "crossing infotech", "argo intern",
  "sirsonite solutions pvt. ltd.", "eitacies inc.", "hired",
  "accenture in india", "accenture dach", "sophilabs",
  "micromart", "microsourcing", "helios & partners",
  "thinkscoop technologies", "monatta solutions", "data8x",
  "stack provider", "techblocks", "overt minds",
  "partner engineering test company", "deel middleware test company",
  "best job tool", "secret sauce partners",
  "yatiraj technologies private limited",
  "zyple software solutions pvt ltd | sap business one partner",
  "integrated software data services", "hirrobase",
  "afterquery experts", "athenaprep", "athenax",
  "walia nexus", "airitos, llc",
]);

// Check if a company name matches a consultancy
export function isConsultancy(name: string): boolean {
  const lower = name.toLowerCase().trim();
  if (CONSULTANCY_NAMES.has(lower)) return true;
  // Also catch generic patterns
  if (/\b(staffing|recruit|consult|outsourc|placement|hire\b)/i.test(lower)) return true;
  return false;
}

export function isTopTierJob(job: Job): boolean {
  const companyName = job.company?.name || "";
  const realLogo = hasRealLogo(job.company?.logoUrl || null);
  return realLogo && !isConsultancy(companyName);
}

let cachedSpacedFileJobs: Job[] | null = null;
let cachedRawFileJobs: Job[] | null = null;
let cachedJobsBySlug: Map<string, Job> | null = null;
let cachedJobsByPrefix8: Map<string, Job> | null = null;

export { invalidateJobsCache } from "./jobs-cache";

function ensureFileJobsLoaded(): {
  rawJobs: Job[];
  bySlug: Map<string, Job>;
  byPrefix8: Map<string, Job>;
} {
  if (cachedRawFileJobs && cachedJobsBySlug && cachedJobsByPrefix8) {
    return {
      rawJobs: cachedRawFileJobs,
      bySlug: cachedJobsBySlug,
      byPrefix8: cachedJobsByPrefix8,
    };
  }

  const jobsPath = path.join(process.cwd(), "data", "jobs.json");
  if (!fs.existsSync(jobsPath)) {
    cachedRawFileJobs = [];
    cachedJobsBySlug = new Map();
    cachedJobsByPrefix8 = new Map();
    return {
      rawJobs: cachedRawFileJobs,
      bySlug: cachedJobsBySlug,
      byPrefix8: cachedJobsByPrefix8,
    };
  }

  const raw = fs.readFileSync(jobsPath, "utf-8");
  const parsed: Job[] = JSON.parse(raw);

  const enriched: Job[] = [];
  const bySlug = new Map<string, Job>();
  const byPrefix8 = new Map<string, Job>();

  for (const job of parsed) {
    const slug = generateSlug(job);
    const rawLogo = job.company?.logoUrl || null;
    const safeLogo = rawLogo && rawLogo.includes("logo.clearbit.com") ? null : rawLogo;
    const enrichedJob: Job = {
      ...job,
      company: {
        ...job.company,
        logoUrl: safeLogo,
      },
      slug,
      isCareerUrl: (job.applyUrl || "").toLowerCase().includes("career"),
    };
    enriched.push(enrichedJob);
    bySlug.set(slug, enrichedJob);
    if (job.slug && job.slug !== slug) {
      bySlug.set(job.slug, enrichedJob);
    }
    if (enrichedJob.id) {
      bySlug.set(enrichedJob.id, enrichedJob);
      const prefix = enrichedJob.id.slice(0, 8).toLowerCase();
      if (!byPrefix8.has(prefix)) {
        byPrefix8.set(prefix, enrichedJob);
      }
    }
  }

  cachedRawFileJobs = enriched;
  cachedJobsBySlug = bySlug;
  cachedJobsByPrefix8 = byPrefix8;

  return { rawJobs: enriched, bySlug, byPrefix8 };
}

export function getRawFileJobs(): Job[] {
  return ensureFileJobsLoaded().rawJobs;
}

export function findJobInFileBySlug(slug: string): Job | undefined {
  const { bySlug } = ensureFileJobsLoaded();
  return bySlug.get(slug);
}

export function findJobInFileByPrefix8(prefix8: string): Job | undefined {
  const { byPrefix8 } = ensureFileJobsLoaded();
  return byPrefix8.get(prefix8.toLowerCase());
}

/**
 * Read and parse jobs.json from the data directory.
 * Filters to remote + frontend-relevant jobs, enriches with slug, excludes dead jobs.
 * Deduplicates, pushes no-logo jobs to bottom, and spaces out same-company listings.
 * Cached in memory per serverless instance because data/jobs.json is immutable per deploy.
 * This is a server-side only function.
 */
export function loadJobsFromFile(): Job[] {
  if (cachedSpacedFileJobs) {
    return cachedSpacedFileJobs;
  }

  const { rawJobs } = ensureFileJobsLoaded();
  if (rawJobs.length === 0) return [];

  const validJobs = [...rawJobs];

  // Sort: Jobs with logos first, then frontend titles, then by date
  validJobs.sort((a, b) => {
    const aHasLogo = !!a.company?.logoUrl;
    const bHasLogo = !!b.company?.logoUrl;

    if (aHasLogo && !bHasLogo) return -1;
    if (!aHasLogo && bHasLogo) return 1;

    const aFrontend = a.title.toLowerCase().includes("frontend");
    const bFrontend = b.title.toLowerCase().includes("frontend");
    
    if (aFrontend && !bFrontend) return -1;
    if (!aFrontend && bFrontend) return 1;
    
    return new Date(b.postedAt || 0).getTime() - new Date(a.postedAt || 0).getTime();
  });

  const careerTier: Job[] = [];
  const otherTier: Job[] = [];

  for (const job of validJobs) {
    if (job.isCareerUrl) {
      careerTier.push(job);
    } else {
      otherTier.push(job);
    }
  }

  const spacedCareer = spaceOutCompanies(careerTier, 6);
  const spacedOther = spaceOutCompanies(otherTier, 6);

  cachedSpacedFileJobs = spaceOutCompanies([...spacedCareer, ...spacedOther], 6);

  return cachedSpacedFileJobs;
}

/**
 * Deduplicate jobs array based on:
 * 1. Canonical applyUrl (stripping query tracking strings)
 * 2. Company name + Normalized Title (collapsing multi-city / multi-country duplicates)
 * Always preserves the newest record by posted date.
 */
export function deduplicateJobs(jobs: Job[]): Job[] {
  // Sort newest first so the most recent listing is kept
  const sorted = [...jobs].sort((a, b) => {
    const timeA = a.postedAt ? new Date(a.postedAt).getTime() : 0;
    const timeB = b.postedAt ? new Date(b.postedAt).getTime() : 0;
    return timeB - timeA;
  });

  const seenUrls = new Set<string>();
  const seenTitleCompany = new Set<string>();
  const deduplicated: Job[] = [];

  for (const job of sorted) {
    let cleanUrl = "";
    if (job.applyUrl) {
      try {
        const u = new URL(job.applyUrl.trim());
        cleanUrl = `${u.origin}${u.pathname.toLowerCase()}`;
      } catch {
        cleanUrl = job.applyUrl.trim().toLowerCase();
      }
    }

    if (cleanUrl && seenUrls.has(cleanUrl)) {
      continue;
    }

    const company = (job.company?.name || "").toLowerCase().trim();
    const title = normalizeTitle(job.title || "");
    const tcKey = `${company}:::${title}`;

    if (company && title && seenTitleCompany.has(tcKey)) {
      continue;
    }

    if (cleanUrl) seenUrls.add(cleanUrl);
    if (company && title) seenTitleCompany.add(tcKey);
    deduplicated.push(job);
  }

  return deduplicated;
}

/**
 * Filter to active, eligible jobs:
 * - Excludes dead/expired jobs (`isDead === true`)
 * - Excludes incomplete, generic/unknown company, or company-repeats-title records
 */
export function filterActiveJobs(jobs: Job[]): Job[] {
  return jobs.filter((job) => {
    if (job.isDead) return false;
    const title = (job.title || "").trim();
    const companyName = (job.company?.name || "").trim();
    if (!title || !companyName || !job.applyUrl) return false;
    if (/^(unknown|unknown company|company|technology company|confidential|n\/a|none)$/i.test(companyName)) {
      return false;
    }
    if (companyName.toLowerCase() === title.toLowerCase()) return false;
    return true;
  });
}

async function getFirestoreJobsCached(): Promise<Job[]> {
  const now = Date.now();
  if (
    jobsCacheState.firestoreJobs &&
    now - jobsCacheState.firestoreFetchedAt < FIRESTORE_CACHE_TTL_MS
  ) {
    return jobsCacheState.firestoreJobs;
  }

  try {
    const { getAdminDb } = await import("@/lib/firebase-admin");
    const db = getAdminDb();
    const firestoreJobsSnapshot = await db.collection("jobs").orderBy("postedAt", "desc").get();
    const firestoreJobs: Job[] = [];
    firestoreJobsSnapshot.forEach((doc) => {
      const data = doc.data() as Job;
      const rawPostedAt = data.postedAt as unknown;
      if (
        rawPostedAt &&
        typeof rawPostedAt === "object" &&
        "toDate" in rawPostedAt &&
        typeof (rawPostedAt as { toDate: () => Date }).toDate === "function"
      ) {
        data.postedAt = (rawPostedAt as { toDate: () => Date }).toDate().toISOString();
      }
      firestoreJobs.push(data);
    });
    jobsCacheState.firestoreJobs = firestoreJobs;
    jobsCacheState.firestoreFetchedAt = now;
    return firestoreJobs;
  } catch {
    // In offline, test, or build environments without Firebase credentials, fallback gracefully to fileJobs
    return [];
  }
}

/**
 * Single source of truth for active job inventory across the entire application.
 * Loads jobs from local store and optionally merges active employer jobs from Firestore.
 */
export async function getActiveJobs(options: { includeFirestore?: boolean } = { includeFirestore: true }): Promise<Job[]> {
  const fileJobs = loadJobsFromFile();
  let allJobs = [...fileJobs];

  if (options.includeFirestore) {
    const firestoreJobs = await getFirestoreJobsCached();
    if (firestoreJobs.length > 0) {
      allJobs = [...firestoreJobs, ...allJobs];
    }
  }

  return filterActiveJobs(allJobs);
}

/**
 * Single source of truth for all job inventory statistics across the website.
 * Uses unspaced raw file jobs + cached Firestore jobs to avoid expensive sorting work.
 */
export async function getJobInventoryStats(options: { includeFirestore?: boolean } = { includeFirestore: true }) {
  const { rawJobs } = ensureFileJobsLoaded();
  let allJobs = rawJobs;

  if (options.includeFirestore) {
    const firestoreJobs = await getFirestoreJobsCached();
    if (firestoreJobs.length > 0) {
      allJobs = [...firestoreJobs, ...rawJobs];
    }
  }

  const activeJobs = filterActiveJobs(allJobs);
  const uniqueCompanies = new Set(
    activeJobs.map((j) => (j.company?.name || "").trim().toLowerCase()).filter(Boolean)
  );

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const freshJobs = activeJobs.filter(
    (j) => j.postedAt && new Date(j.postedAt).getTime() > sevenDaysAgo
  );

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const newToday = activeJobs.filter(
    (j) => j.postedAt && new Date(j.postedAt).getTime() > oneDayAgo
  );

  return {
    jobCount: activeJobs.length,
    companyCount: uniqueCompanies.size,
    freshJobCount: freshJobs.length,
    newTodayCount: newToday.length,
  };
}


