import { type Job } from "@/lib/jobs";

// ─── Landing page definitions ─────────────────────────────

export interface LandingPageConfig {
  slug: string;
  h1: string;
  title: string; // Complete <=60-char <title>
  description: string; // 140-160 chars for meta description
  directAnswerSubject: string; // Short subject phrase for live 2-3 sentence direct answer
  filterHref: string; // Interactive filtered list URL (never unfiltered "/")
  intro: string;
  filterFn: (job: Job) => boolean;
  faq: { question: string; answer: string }[];
  relatedPages: { href: string; label: string }[];
}

// ─── Shared Word-Boundary Helpers ─────────────────────────

function hasStackOrTitle(job: Job, stackTag: string, titleRegex: RegExp): boolean {
  if (job.aiTags?.stack?.includes(stackTag)) return true;
  return titleRegex.test(job.title || "");
}

function isUsaJob(job: Job): boolean {
  const country = (job.country || "").trim();
  const regions = (job.aiTags?.eligibleRegions || []).join(" ");
  const text = `${country} ${regions}`;
  return (
    /\b(usa|u\.s\.a\.|u\.s\.|united states|us|north america)\b/i.test(text) ||
    /^(global|worldwide)$/i.test(country) ||
    job.aiTags?.remoteScope === "GLOBAL"
  );
}

function isEuropeJob(job: Job): boolean {
  const country = (job.country || "").trim();
  const regions = (job.aiTags?.eligibleRegions || []).join(" ");
  const text = `${country} ${regions}`;
  const euroPattern =
    /\b(europe|eu|emea|germany|uk|united kingdom|england|france|netherlands|spain|poland|portugal|ireland|sweden|denmark|norway|finland|italy|austria|switzerland|belgium|czech|czechia|romania|bulgaria|croatia|hungary|greece|cyprus|estonia|latvia|lithuania|malta|slovakia|slovenia|luxembourg|serbia|ukraine)\b/i;
  return (
    euroPattern.test(text) ||
    /^(global|worldwide)$/i.test(country) ||
    job.aiTags?.remoteScope === "GLOBAL"
  );
}

function isIndiaJob(job: Job): boolean {
  const country = (job.country || "").trim();
  const regions = (job.aiTags?.eligibleRegions || []).join(" ");
  const text = `${country} ${regions}`;
  return (
    /\b(india|asia-pacific|apac|asia)\b/i.test(text) ||
    /^(global|worldwide)$/i.test(country) ||
    job.aiTags?.remoteScope === "GLOBAL"
  );
}

function isLatamJob(job: Job): boolean {
  const country = (job.country || "").trim();
  const regions = (job.aiTags?.eligibleRegions || []).join(" ");
  const text = `${country} ${regions}`;
  return (
    /\b(latam|latin america|americas|brazil|mexico|colombia|argentina|peru|chile|uruguay|costa rica|ecuador|paraguay|bolivia|venezuela|guatemala|panama|dominican republic)\b/i.test(
      text
    ) ||
    /^(global|worldwide)$/i.test(country) ||
    job.aiTags?.remoteScope === "GLOBAL"
  );
}

// ─── Technology landing pages ─────────────────────────────

export const TECH_LANDING_PAGES: LandingPageConfig[] = [
  {
    slug: "remote-react-jobs",
    h1: "Remote React Developer Jobs",
    title: "Remote React Developer Jobs | FrontendEngineers.com",
    description: "Browse remote React developer jobs across React.js, React Native, Next.js, and TypeScript. Filtered to exclude hybrid and on-site roles.",
    directAnswerSubject: "remote React developer jobs",
    filterHref: "/?framework=react",
    intro: `React powers the largest share of remote frontend engineering openings. FrontendEngineers.com aggregates remote React roles from public job boards, company ATS boards, and LinkedIn, filtering out hybrid, on-site, and backend-only listings. Roles cover React.js, React Native, Next.js, Redux, React Query, and modern TypeScript component architectures across junior through principal levels.`,
    filterFn: (job: Job) =>
      hasStackOrTitle(job, "react", /\breact(?:\.?js)?\b/i) ||
      hasStackOrTitle(job, "nextjs", /\bnext\.?js\b|\bnextjs\b/i),
    faq: [
      {
        question: "What skills appear most in remote React job listings?",
        answer: "Most remote React listings ask for TypeScript, modern React hooks, state management (Redux or Zustand), automated testing (Jest or Playwright), and REST or GraphQL APIs. Senior roles frequently add Next.js and web accessibility (WCAG).",
      },
      {
        question: "How is salary disclosed on remote React listings?",
        answer: "Only a subset of employers publish annual salary ranges directly in job descriptions (primarily US pay-transparency postings). Check the live database summary on this page and our monthly Remote Frontend Hiring Report for verified disclosed ranges and sample sizes.",
      },
      {
        question: "Can I work remotely as a React developer from anywhere?",
        answer: "Most remote React roles still carry country or timezone eligibility limits, while a smaller share explicitly supports working from anywhere worldwide. Check the eligible regions breakdown above and on each listing.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs-usa", label: "Remote React Jobs in USA" },
      { href: "/remote-react-jobs-europe", label: "Remote React Jobs in Europe" },
      { href: "/remote-react-jobs-latam", label: "Remote React Jobs in LATAM" },
      { href: "/remote-react-jobs-india", label: "Remote React Jobs in India" },
      { href: "/remote-nextjs-jobs", label: "Remote Next.js Jobs" },
      { href: "/remote-typescript-jobs", label: "Remote TypeScript Jobs" },
    ],
  },
  {
    slug: "remote-nextjs-jobs",
    h1: "Remote Next.js Developer Jobs",
    title: "Remote Next.js Developer Jobs | FrontendEngineers.com",
    description: "Find remote Next.js developer jobs working with React, App Router, SSR, and TypeScript at distributed tech companies. Updated daily.",
    directAnswerSubject: "remote Next.js developer jobs",
    filterHref: "/?framework=nextjs",
    intro: `Remote Next.js openings focus on production React applications using the App Router, React Server Components, static generation, and TypeScript. FrontendEngineers.com aggregates Next.js roles from company career boards and remote feeds while filtering out hybrid and on-site positions.`,
    filterFn: (job: Job) =>
      hasStackOrTitle(job, "nextjs", /\bnext\.?js\b|\bnextjs\b|\bnext\s+js\b/i),
    faq: [
      {
        question: "Do I need React and TypeScript experience for Next.js jobs?",
        answer: "Yes. Next.js is built on React, and nearly all remote Next.js roles expect strong React fundamentals alongside TypeScript, CSS/Tailwind, and experience with SSR or static rendering.",
      },
      {
        question: "Are Next.js jobs strictly remote on FrontendEngineers.com?",
        answer: "Yes. Our scraper pipeline filters out listings with hybrid, on-site, or mandatory in-office requirements, though individual employers still specify eligible countries or timezones.",
      },
      {
        question: "Which regions hire the most remote Next.js engineers?",
        answer: "Openings span North America, Europe, Latin America, and APAC, with regional restrictions depending on each employer's legal entities or EOR setup.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs", label: "Remote React Jobs" },
      { href: "/remote-typescript-jobs", label: "Remote TypeScript Jobs" },
      { href: "/remote-senior-frontend-jobs", label: "Remote Senior Frontend Jobs" },
      { href: "/remote-frontend-jobs-worldwide", label: "Worldwide Frontend Jobs" },
    ],
  },
  {
    slug: "remote-vue-jobs",
    h1: "Remote Vue.js Developer Jobs",
    title: "Remote Vue.js & Nuxt Jobs | FrontendEngineers.com",
    description: "Discover remote Vue.js and Nuxt developer jobs across Vue 3, Composition API, Pinia, and TypeScript. Updated daily with hybrid roles removed.",
    directAnswerSubject: "remote Vue.js developer jobs",
    filterHref: "/?framework=vue",
    intro: `Vue.js and Nuxt continue to power SaaS, fintech, and e-commerce engineering teams worldwide, especially across Europe and distributed product companies. Listings here cover Vue 3, Composition API, Pinia, Nuxt, Vite, and TypeScript with hybrid and on-site postings excluded.`,
    filterFn: (job: Job) =>
      hasStackOrTitle(job, "vue", /\bvue(?:\.?js)?\b/i) ||
      hasStackOrTitle(job, "nuxtjs", /\bnuxt(?:\.?js)?\b/i),
    faq: [
      {
        question: "What technologies pair most commonly with remote Vue jobs?",
        answer: "Employers typically combine Vue 3 and the Composition API with TypeScript, Pinia or Vuex, Nuxt.js, Vite, and Vitest or Cypress for testing.",
      },
      {
        question: "How does Vue demand compare to React on this job board?",
        answer: "React has roughly four times the listing volume of Vue, which means Vue openings often see lower applicant volume per role while still offering solid full-time and B2B/contract paths.",
      },
      {
        question: "Where are remote Vue roles commonly located?",
        answer: "Remote Vue roles appear strongly across Europe, the Americas, and global-remote startups. Check the eligible regions summary above for the live breakdown.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs", label: "Remote React Jobs" },
      { href: "/remote-angular-jobs", label: "Remote Angular Jobs" },
      { href: "/remote-typescript-jobs", label: "Remote TypeScript Jobs" },
      { href: "/remote-frontend-jobs-europe", label: "Remote Frontend Jobs in Europe" },
    ],
  },
  {
    slug: "remote-angular-jobs",
    h1: "Remote Angular Developer Jobs",
    title: "Remote Angular Developer Jobs | FrontendEngineers.com",
    description: "Browse remote Angular developer jobs covering TypeScript, RxJS, NgRx, and enterprise web engineering. Updated daily on FrontendEngineers.com.",
    directAnswerSubject: "remote Angular developer jobs",
    filterHref: "/?framework=angular",
    intro: `Angular remains widely deployed across enterprise fintech, healthcare, SaaS, and government-adjacent platforms. FrontendEngineers.com aggregates remote Angular roles focused on modern Angular, TypeScript, RxJS, NgRx, and component library engineering without hybrid or on-site noise.`,
    filterFn: (job: Job) => hasStackOrTitle(job, "angular", /\bangular(?:js)?\b/i),
    faq: [
      {
        question: "What Angular skills do remote employers require?",
        answer: "Listings emphasize TypeScript, RxJS reactive streams, modern Angular standalone components or signals, state management (NgRx), and unit/E2E testing with Jest or Playwright.",
      },
      {
        question: "Are remote Angular jobs mostly full-time or contract?",
        answer: "The majority of Angular roles in our dataset are full-time positions, alongside specialized contract and B2B opportunities for senior engineers.",
      },
      {
        question: "Who hires remote Angular developers?",
        answer: "Mid-market and enterprise organizations in fintech, healthcare, enterprise SaaS, and consulting platforms make up the majority of remote Angular openings.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs", label: "Remote React Jobs" },
      { href: "/remote-vue-jobs", label: "Remote Vue Jobs" },
      { href: "/remote-typescript-jobs", label: "Remote TypeScript Jobs" },
      { href: "/remote-senior-frontend-jobs", label: "Remote Senior Frontend Jobs" },
    ],
  },
  {
    slug: "remote-typescript-jobs",
    h1: "Remote TypeScript Developer Jobs",
    title: "Remote TypeScript Frontend Jobs | FrontendEngineers",
    description: "Find remote TypeScript frontend jobs across React, Next.js, Angular, and Vue teams. Filtered daily to remove hybrid and backend-only listings.",
    directAnswerSubject: "remote TypeScript frontend jobs",
    filterHref: "/?framework=typescript",
    intro: `TypeScript appears in over half of all remote frontend job descriptions on FrontendEngineers.com. Whether paired with React, Next.js, Angular, or Vue, static typing has become a baseline expectation for distributed frontend teams collaborating across time zones.`,
    filterFn: (job: Job) =>
      hasStackOrTitle(job, "typescript", /\btypescript\b/i),
    faq: [
      {
        question: "How common is TypeScript in remote frontend jobs?",
        answer: "More than half of all active frontend listings on FrontendEngineers.com explicitly list TypeScript as a skill or requirement, spanning startups and enterprise engineering teams alike.",
      },
      {
        question: "Which frontend frameworks pair most with TypeScript?",
        answer: "React and Next.js represent the largest share of TypeScript listings, followed closely by Angular (which uses TypeScript natively) and Vue 3.",
      },
      {
        question: "Are these TypeScript jobs backend or frontend?",
        answer: "All listings on this page are filtered specifically for frontend and UI engineering roles rather than backend-only or fullstack Node.js roles.",
      },
    ],
    relatedPages: [
      { href: "/remote-typescript-jobs-europe", label: "Remote TypeScript Jobs in Europe" },
      { href: "/remote-typescript-jobs-usa", label: "Remote TypeScript Jobs in USA" },
      { href: "/remote-react-jobs", label: "Remote React Jobs" },
      { href: "/remote-nextjs-jobs", label: "Remote Next.js Jobs" },
    ],
  },
  {
    slug: "remote-senior-frontend-jobs",
    h1: "Remote Senior Frontend Developer Jobs",
    title: "Remote Senior & Staff Frontend Jobs | FrontendEngineers",
    description: "Find remote senior, staff, lead, and principal frontend developer jobs for experienced React, TypeScript, Vue, and Angular engineers.",
    directAnswerSubject: "remote senior, lead, and principal frontend roles",
    filterHref: "/?seniority=senior,lead,principal",
    intro: `Senior, lead, staff, and principal positions make up the largest seniority segment of the remote frontend market. These roles focus on frontend architecture, Core Web Vitals performance, accessibility, design systems, and cross-team technical leadership in distributed engineering orgs.`,
    filterFn: (job: Job) => {
      const lower = (job.title || "").toLowerCase();
      const seniority = job.aiTags?.seniority;
      return (
        seniority === "senior" ||
        seniority === "lead" ||
        seniority === "principal" ||
        seniority === "manager" ||
        /\b(senior|sr\.?|staff|lead|principal)\b/i.test(lower)
      );
    },
    faq: [
      {
        question: "What separates senior remote frontend listings from mid-level ones?",
        answer: "Senior and staff postings consistently emphasize system architecture, web performance, accessibility (WCAG), automated testing strategy, mentoring, and autonomous cross-functional delivery across time zones.",
      },
      {
        question: "What salary data is available for senior remote frontend roles?",
        answer: "Compensation varies widely by country and employer. When US employers publish pay bands directly in descriptions, those disclosed ranges are summarized in the live stats block above and in our monthly Hiring Report.",
      },
      {
        question: "Are staff and principal roles included here?",
        answer: "Yes. This feed groups senior, lead, staff, principal, and frontend engineering manager listings detected from job titles and experience requirements.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs", label: "Remote React Jobs" },
      { href: "/remote-typescript-jobs", label: "Remote TypeScript Jobs" },
      { href: "/remote-nextjs-jobs", label: "Remote Next.js Jobs" },
      { href: "/remote-frontend-jobs-worldwide", label: "Worldwide Frontend Jobs" },
    ],
  },
];

// ─── Region landing pages ─────────────────────────────────

export const REGION_LANDING_PAGES: LandingPageConfig[] = [
  {
    slug: "remote-frontend-jobs-europe",
    h1: "Remote Frontend Developer Jobs in Europe",
    title: "Remote Frontend Jobs in Europe | FrontendEngineers.com",
    description: "Find remote frontend developer jobs in Europe across Germany, UK, Netherlands, Poland, Spain, and EU time zones. Updated daily.",
    directAnswerSubject: "remote frontend developer jobs open to Europe",
    filterHref: "/?location=Europe",
    intro: `European remote frontend roles include country-specific hires in hubs like Germany, the UK, Poland, Romania, the Netherlands, and Spain, pan-European EU/EMEA remote bands, and worldwide-remote companies overlapping European working hours.`,
    filterFn: isEuropeJob,
    faq: [
      {
        question: "Can developers in Europe apply for global remote roles listed here?",
        answer: "Yes. This page combines roles restricted to European countries or EU/EMEA time zones alongside global work-from-anywhere roles open to European residents.",
      },
      {
        question: "Which European countries appear most often in remote frontend listings?",
        answer: "Poland, Germany, Romania, the United Kingdom, Spain, and pan-EU remote postings consistently account for the highest volume in our dataset.",
      },
      {
        question: "What employment contracts are common in European remote roles?",
        answer: "Depending on the country and whether the employer has a local entity or EOR, roles include standard full-time employment as well as B2B contractor agreements.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs-europe", label: "Remote React Jobs in Europe" },
      { href: "/remote-typescript-jobs-europe", label: "Remote TypeScript Jobs in Europe" },
      { href: "/remote-frontend-jobs-usa", label: "Remote Frontend Jobs in USA" },
      { href: "/remote-frontend-jobs-worldwide", label: "Worldwide Frontend Jobs" },
    ],
  },
  {
    slug: "remote-frontend-jobs-usa",
    h1: "Remote Frontend Developer Jobs in the USA",
    title: "Remote Frontend Jobs in the USA | FrontendEngineers.com",
    description: "Browse remote frontend developer jobs open to US-based engineers. React, TypeScript, Next.js, Vue, and Angular roles updated daily.",
    directAnswerSubject: "remote frontend developer jobs open to the USA",
    filterHref: "/?location=United+States",
    intro: `US-eligible remote frontend openings span US-only distributed teams, North America timezone bands, and global remote employers. Many US listings come directly from Greenhouse, Ashby, and Lever ATS boards of remote-first tech companies.`,
    filterFn: isUsaJob,
    faq: [
      {
        question: "Do US remote frontend jobs require US work authorization or state residency?",
        answer: "Most US-specific listings require US work authorization, and some restrict hiring to states where the employer maintains tax nexus. Always verify state or timezone requirements inside the role details.",
      },
      {
        question: "Why do some US listings disclose salary bands while others do not?",
        answer: "Pay-transparency laws in states such as California, New York, Colorado, and Washington prompt many US-based employers to include annual USD salary ranges directly in their job descriptions.",
      },
      {
        question: "Which frameworks lead US remote frontend hiring?",
        answer: "React and TypeScript lead US remote frontend demand by a wide margin, followed by Next.js, Angular, and Vue.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs-usa", label: "Remote React Jobs in USA" },
      { href: "/remote-typescript-jobs-usa", label: "Remote TypeScript Jobs in USA" },
      { href: "/remote-frontend-jobs-europe", label: "Remote Frontend Jobs in Europe" },
      { href: "/remote-senior-frontend-jobs", label: "Senior Frontend Jobs" },
    ],
  },
  {
    slug: "remote-frontend-jobs-india",
    h1: "Remote Frontend Developer Jobs in India",
    title: "Remote Frontend Jobs in India | FrontendEngineers.com",
    description: "Find remote frontend developer jobs open to engineers in India. React, Next.js, Angular, and TypeScript roles updated daily.",
    directAnswerSubject: "remote frontend developer jobs open to India",
    filterHref: "/?location=India",
    intro: `Remote frontend opportunities for engineers in India include roles at international companies hiring via Indian entities or Employer of Record (EOR) partners, APAC-remote teams, and remote-first Indian product startups.`,
    filterFn: isIndiaJob,
    faq: [
      {
        question: "Can developers in India work remotely for international companies listed here?",
        answer: "Yes. Listings on this page include jobs explicitly tagged for India, APAC, or worldwide remote eligibility.",
      },
      {
        question: "What time zones do international remote roles hiring in India expect?",
        answer: "Some companies hire asynchronously across APAC hours, while US and European employers commonly request 3 to 4 hours of overlapping working hours.",
      },
      {
        question: "Which frontend stacks are most requested for India-eligible remote roles?",
        answer: "React, TypeScript, Angular, and Next.js represent the majority of remote frontend openings available in India.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs-india", label: "Remote React Jobs in India" },
      { href: "/remote-frontend-jobs-worldwide", label: "Worldwide Frontend Jobs" },
      { href: "/remote-angular-jobs", label: "Remote Angular Jobs" },
      { href: "/remote-typescript-jobs", label: "Remote TypeScript Jobs" },
    ],
  },
  {
    slug: "remote-frontend-jobs-latam",
    h1: "Remote Frontend Developer Jobs in LATAM",
    title: "Remote Frontend Jobs in LATAM | FrontendEngineers.com",
    description: "Browse remote frontend developer jobs in Latin America across Brazil, Mexico, Colombia, Argentina, Chile, and Peru. Updated daily.",
    directAnswerSubject: "remote frontend developer jobs open to Latin America",
    filterHref: "/?location=LATAM",
    intro: `Latin America is one of the fastest-growing regions for US-timezone remote frontend hiring. Openings on this page cover Brazil, Mexico, Colombia, Argentina, Peru, Chile, and regional LATAM or Americas remote contracts across React, TypeScript, and Angular stacks.`,
    filterFn: isLatamJob,
    faq: [
      {
        question: "Why do many US companies hire remote frontend engineers in LATAM?",
        answer: "Latin American time zones align closely with US Eastern, Central, and Pacific working hours, enabling real-time collaboration alongside distributed contractor or EOR hiring.",
      },
      {
        question: "Which countries in LATAM have the most remote frontend listings?",
        answer: "Brazil, Mexico, Colombia, Argentina, and Peru represent the majority of country-specific LATAM listings, in addition to pan-LATAM and Americas-wide roles.",
      },
      {
        question: "Are LATAM remote roles full-time or contract?",
        answer: "Both appear frequently—many international startups hire LATAM developers via long-term contractor or B2B agreements as well as local EOR payroll.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs-latam", label: "Remote React Jobs in LATAM" },
      { href: "/remote-frontend-jobs-usa", label: "Remote Frontend Jobs in USA" },
      { href: "/remote-frontend-jobs-worldwide", label: "Worldwide Frontend Jobs" },
      { href: "/remote-typescript-jobs", label: "Remote TypeScript Jobs" },
    ],
  },
  {
    slug: "remote-frontend-jobs-worldwide",
    h1: "Worldwide Remote Frontend Developer Jobs",
    title: "Worldwide Remote Frontend Jobs | FrontendEngineers.com",
    description: "Browse worldwide remote frontend developer jobs open to applicants globally without country restrictions. Updated daily.",
    directAnswerSubject: "truly worldwide remote frontend jobs with no country restrictions",
    filterHref: "/?remoteScope=GLOBAL",
    intro: `Truly location-independent roles make up a small, highly competitive slice of the remote job market. Every listing on this page is explicitly tagged as Global or Worldwide—excluding roles tied to a single country or regional payroll zone.`,
    filterFn: (job: Job) => {
      const country = (job.country || "").trim().toLowerCase();
      const regions = (job.aiTags?.eligibleRegions || []).map((r) => r.toLowerCase());
      return (
        country === "global" ||
        country === "worldwide" ||
        country === "anywhere" ||
        job.aiTags?.remoteScope === "GLOBAL" ||
        regions.some((r) => r === "global" || r === "worldwide")
      );
    },
    faq: [
      {
        question: "How rare are truly worldwide remote frontend jobs?",
        answer: "In our active dataset, fewer than 5% of remote frontend roles have zero country restrictions; the vast majority restrict eligibility by country or region for tax, legal, and timezone reasons.",
      },
      {
        question: "Do worldwide remote roles still specify timezone overlap?",
        answer: "Sometimes. 'Worldwide' means no country restriction, though individual teams may still request a few hours of daily overlap for meetings and code reviews.",
      },
      {
        question: "How do companies pay engineers in worldwide remote roles?",
        answer: "Global-first companies typically pay via international contractor agreements or Employer of Record platforms like Deel, Remote, or Oyster.",
      },
    ],
    relatedPages: [
      { href: "/remote-frontend-jobs-europe", label: "Remote Frontend Jobs in Europe" },
      { href: "/remote-frontend-jobs-usa", label: "Remote Frontend Jobs in USA" },
      { href: "/remote-frontend-jobs-india", label: "Remote Frontend Jobs in India" },
      { href: "/remote-frontend-jobs-latam", label: "Remote Frontend Jobs in LATAM" },
    ],
  },
];

// ─── Tech + Region Intersection Pages (Data-Backed >= 90 roles) ──────

export const TECH_REGION_LANDING_PAGES: LandingPageConfig[] = [
  {
    slug: "remote-react-jobs-usa",
    h1: "Remote React Developer Jobs in the USA",
    title: "Remote React Jobs in USA | FrontendEngineers.com",
    description: "Find remote React developer jobs open to US engineers. React.js, Next.js, and TypeScript roles filtered from hybrid listings.",
    directAnswerSubject: "remote React developer jobs open to the USA",
    filterHref: "/?framework=react",
    intro: `React is the dominant frontend library among US remote engineering teams. This feed filters specifically for React and Next.js roles open to US-based developers or global-remote teams hiring in US time zones.`,
    filterFn: (job: Job) =>
      (hasStackOrTitle(job, "react", /\breact(?:\.?js)?\b/i) ||
        hasStackOrTitle(job, "nextjs", /\bnext\.?js\b|\bnextjs\b/i)) &&
      isUsaJob(job),
    faq: [
      {
        question: "What skills do US remote React postings ask for most?",
        answer: "TypeScript, modern React hooks, Next.js, automated testing (Jest/Playwright), and accessibility appear alongside core React experience across US job descriptions.",
      },
      {
        question: "Do US remote React jobs publish salary ranges?",
        answer: "US postings are the most likely to disclose annual USD pay ranges due to state pay-transparency rules; see the live summary above for verified disclosed ranges.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs", label: "All Remote React Jobs" },
      { href: "/remote-frontend-jobs-usa", label: "All Remote Frontend Jobs in USA" },
      { href: "/remote-typescript-jobs-usa", label: "Remote TypeScript Jobs in USA" },
    ],
  },
  {
    slug: "remote-react-jobs-europe",
    h1: "Remote React Developer Jobs in Europe",
    title: "Remote React Jobs in Europe | FrontendEngineers.com",
    description: "Browse remote React developer jobs in Europe. React.js, Next.js, and TypeScript roles open to EU, UK, and EMEA engineers.",
    directAnswerSubject: "remote React developer jobs open to Europe",
    filterHref: "/?framework=react",
    intro: `European remote product teams heavily favor React and TypeScript. Listings here combine Europe-only, EU/EMEA timezone, UK, and global-remote React engineering roles.`,
    filterFn: (job: Job) =>
      (hasStackOrTitle(job, "react", /\breact(?:\.?js)?\b/i) ||
        hasStackOrTitle(job, "nextjs", /\bnext\.?js\b|\bnextjs\b/i)) &&
      isEuropeJob(job),
    faq: [
      {
        question: "Which European markets lead remote React hiring?",
        answer: "Germany, the UK, Poland, Romania, Spain, and pan-EU remote teams represent the largest share of European React openings.",
      },
      {
        question: "Are European React jobs mostly senior?",
        answer: "Senior and mid-level openings account for the vast majority of remote React listings across Europe; see the seniority breakdown above for exact current ratios.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs", label: "All Remote React Jobs" },
      { href: "/remote-frontend-jobs-europe", label: "All Remote Frontend Jobs in Europe" },
      { href: "/remote-typescript-jobs-europe", label: "Remote TypeScript Jobs in Europe" },
    ],
  },
  {
    slug: "remote-react-jobs-latam",
    h1: "Remote React Developer Jobs in LATAM",
    title: "Remote React Jobs in LATAM | FrontendEngineers.com",
    description: "Discover remote React developer jobs in Latin America across Brazil, Mexico, Colombia, Argentina, and LATAM-wide remote roles.",
    directAnswerSubject: "remote React developer jobs open to Latin America",
    filterHref: "/?framework=react",
    intro: `React and React Native lead remote frontend demand across Latin America, driven by US-aligned time zones and distributed engineering teams hiring in Brazil, Mexico, Colombia, Argentina, and Peru.`,
    filterFn: (job: Job) =>
      (hasStackOrTitle(job, "react", /\breact(?:\.?js)?\b/i) ||
        hasStackOrTitle(job, "nextjs", /\bnext\.?js\b|\bnextjs\b/i)) &&
      isLatamJob(job),
    faq: [
      {
        question: "Are remote React Native roles included in LATAM listings?",
        answer: "Yes. Both React web and React Native remote openings available in Latin America are included in this feed.",
      },
      {
        question: "Do LATAM React jobs require English fluency?",
        answer: "International and US-headquartered teams almost always require conversational or fluent English for asynchronous specs and standups.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs", label: "All Remote React Jobs" },
      { href: "/remote-frontend-jobs-latam", label: "All Remote Frontend Jobs in LATAM" },
      { href: "/remote-react-jobs-usa", label: "Remote React Jobs in USA" },
    ],
  },
  {
    slug: "remote-react-jobs-india",
    h1: "Remote React Developer Jobs in India",
    title: "Remote React Jobs in India | FrontendEngineers.com",
    description: "Find remote React developer jobs open to engineers in India. React.js, Next.js, and TypeScript roles updated daily.",
    directAnswerSubject: "remote React developer jobs open to India",
    filterHref: "/?framework=react",
    intro: `Remote React openings accessible from India include India-specific remote teams, APAC-eligible startups, and worldwide remote engineering roles working across React, Next.js, and TypeScript.`,
    filterFn: (job: Job) =>
      (hasStackOrTitle(job, "react", /\breact(?:\.?js)?\b/i) ||
        hasStackOrTitle(job, "nextjs", /\bnext\.?js\b|\bnextjs\b/i)) &&
      isIndiaJob(job),
    faq: [
      {
        question: "Can React developers in India apply to international startups here?",
        answer: "Yes—roles shown here either specifically target India/APAC or explicitly allow global remote applicants without country restrictions.",
      },
      {
        question: "What seniority levels are most common for remote React roles in India?",
        answer: "Mid-level and senior React engineers make up most open listings; check the live seniority mix card above for current counts.",
      },
    ],
    relatedPages: [
      { href: "/remote-react-jobs", label: "All Remote React Jobs" },
      { href: "/remote-frontend-jobs-india", label: "All Remote Frontend Jobs in India" },
      { href: "/remote-frontend-jobs-worldwide", label: "Worldwide Remote Jobs" },
    ],
  },
  {
    slug: "remote-typescript-jobs-europe",
    h1: "Remote TypeScript Frontend Jobs in Europe",
    title: "Remote TypeScript Jobs in Europe | FrontendEngineers",
    description: "Browse remote TypeScript frontend developer jobs in Europe across React, Next.js, Angular, and Vue engineering teams.",
    directAnswerSubject: "remote TypeScript frontend jobs open to Europe",
    filterHref: "/?framework=typescript",
    intro: `TypeScript is a core requirement across European remote frontend openings—from Berlin and London SaaS startups to distributed EU engineering orgs building with React, Angular, and Vue 3.`,
    filterFn: (job: Job) =>
      hasStackOrTitle(job, "typescript", /\btypescript\b/i) && isEuropeJob(job),
    faq: [
      {
        question: "Which frameworks pair with TypeScript in European remote jobs?",
        answer: "React, Next.js, Angular, and Vue 3 all heavily require TypeScript across European remote engineering listings.",
      },
    ],
    relatedPages: [
      { href: "/remote-typescript-jobs", label: "All Remote TypeScript Jobs" },
      { href: "/remote-react-jobs-europe", label: "Remote React Jobs in Europe" },
      { href: "/remote-frontend-jobs-europe", label: "Remote Frontend Jobs in Europe" },
    ],
  },
  {
    slug: "remote-typescript-jobs-usa",
    h1: "Remote TypeScript Frontend Jobs in the USA",
    title: "Remote TypeScript Jobs in USA | FrontendEngineers.com",
    description: "Find remote TypeScript frontend jobs open to US developers across React, Next.js, and modern frontend stacks. Updated daily.",
    directAnswerSubject: "remote TypeScript frontend jobs open to the USA",
    filterHref: "/?framework=typescript",
    intro: `US remote frontend teams treat TypeScript as standard across production React, Next.js, and Angular codebases. Browse type-safe frontend listings available to US and global-remote engineers.`,
    filterFn: (job: Job) =>
      hasStackOrTitle(job, "typescript", /\btypescript\b/i) && isUsaJob(job),
    faq: [
      {
        question: "Do US TypeScript frontend jobs also require React or Next.js?",
        answer: "A large share of US TypeScript roles pair TypeScript with React or Next.js, though Angular and design-systems roles are also well represented.",
      },
    ],
    relatedPages: [
      { href: "/remote-typescript-jobs", label: "All Remote TypeScript Jobs" },
      { href: "/remote-react-jobs-usa", label: "Remote React Jobs in USA" },
      { href: "/remote-frontend-jobs-usa", label: "Remote Frontend Jobs in USA" },
    ],
  },
];

export const ALL_LANDING_PAGES: LandingPageConfig[] = [
  ...TECH_LANDING_PAGES,
  ...REGION_LANDING_PAGES,
  ...TECH_REGION_LANDING_PAGES,
];

export const SLUG_ALIASES: Record<string, string> = {
  europe: "remote-frontend-jobs-europe",
  "remote-europe-jobs": "remote-frontend-jobs-europe",
  usa: "remote-frontend-jobs-usa",
  "remote-usa-jobs": "remote-frontend-jobs-usa",
  india: "remote-frontend-jobs-india",
  "remote-india-jobs": "remote-frontend-jobs-india",
  latam: "remote-frontend-jobs-latam",
  "remote-latam-jobs": "remote-frontend-jobs-latam",
  worldwide: "remote-frontend-jobs-worldwide",
  "remote-worldwide-jobs": "remote-frontend-jobs-worldwide",
};

/**
 * Get landing page config by slug (or alias).
 */
export function getLandingPageConfig(slug: string): LandingPageConfig | undefined {
  const canonicalSlug = SLUG_ALIASES[slug] || slug;
  return ALL_LANDING_PAGES.find((p) => p.slug === canonicalSlug);
}
