import crypto from 'crypto';

export interface DispatchOptions {
  githubToken?: string;
  repo?: string;
  workflowId?: string;
  ref?: string;
  force?: boolean;
  minIntervalMinutes?: number;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}

export interface DispatchResult {
  status: number;
  body: Record<string, unknown>;
}

const DEFAULT_REPO = 'harshal-gav/frontend-engineers-fe';
const DEFAULT_WORKFLOW = 'post-linkedin.yml';
const DEFAULT_REF = 'main';
const DEFAULT_MIN_INTERVAL_MINUTES = 50;

/**
 * Verifies CRON_SECRET via Bearer Authorization or x-cron-secret header using constant-time comparison.
 */
export function isAuthorizedDispatchRequest(headers: Headers, expectedSecret?: string): boolean {
  if (!expectedSecret) {
    return false;
  }

  const authHeader = headers.get('authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const customHeader = (headers.get('x-cron-secret') || '').trim();
  const candidate = bearerToken || customHeader;

  if (!candidate) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedSecret, 'utf8');
  const candidateBuf = Buffer.from(candidate, 'utf8');
  if (expectedBuf.length !== candidateBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

/**
 * Triggers the GitHub Actions post-linkedin workflow via workflow_dispatch unless a run occurred recently.
 */
export async function dispatchLinkedInWorkflow(options: DispatchOptions = {}): Promise<DispatchResult> {
  const githubToken = options.githubToken ?? process.env.GITHUB_DISPATCH_TOKEN ?? process.env.GITHUB_TOKEN;
  const repo = options.repo ?? process.env.GITHUB_REPO ?? DEFAULT_REPO;
  const workflowId = options.workflowId ?? process.env.GITHUB_WORKFLOW_ID ?? DEFAULT_WORKFLOW;
  const ref = options.ref ?? process.env.GITHUB_WORKFLOW_REF ?? DEFAULT_REF;
  const minIntervalMinutes = options.minIntervalMinutes ?? DEFAULT_MIN_INTERVAL_MINUTES;
  const nowMs = options.nowMs ?? Date.now();
  const fetchFn = options.fetchImpl ?? fetch;

  if (!githubToken) {
    return {
      status: 503,
      body: {
        error: 'GITHUB_DISPATCH_TOKEN (or GITHUB_TOKEN) is not configured',
      },
    };
  }

  const githubHeaders = {
    Authorization: `Bearer ${githubToken}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'frontendengineers-workflow-dispatcher',
  };

  if (!options.force && minIntervalMinutes > 0) {
    const runsUrl = `https://api.github.com/repos/${repo}/actions/workflows/${workflowId}/runs?per_page=1`;
    const runsRes = await fetchFn(runsUrl, { headers: githubHeaders });

    if (runsRes.status === 401 || runsRes.status === 403) {
      const errText = await runsRes.text();
      return {
        status: 502,
        body: {
          error: `GitHub API rejected credentials (${runsRes.status})`,
          details: errText.slice(0, 300),
        },
      };
    }

    if (runsRes.ok) {
      const runsData = (await runsRes.json()) as {
        workflow_runs?: Array<{ id?: number; created_at?: string; status?: string; conclusion?: string | null }>;
      };
      const latestRun = runsData.workflow_runs?.[0];
      if (latestRun?.created_at) {
        const elapsedMinutes = (nowMs - new Date(latestRun.created_at).getTime()) / 60000;
        if (elapsedMinutes >= 0 && elapsedMinutes < minIntervalMinutes) {
          return {
            status: 200,
            body: {
              dispatched: false,
              skipped: true,
              reason: `Workflow already ran ${elapsedMinutes.toFixed(1)} minutes ago (threshold: ${minIntervalMinutes}m)`,
              lastRunId: latestRun.id ?? null,
              lastRunAt: latestRun.created_at,
              lastRunStatus: latestRun.status ?? null,
            },
          };
        }
      }
    }
  }

  const dispatchUrl = `https://api.github.com/repos/${repo}/actions/workflows/${workflowId}/dispatches`;
  const dispatchRes = await fetchFn(dispatchUrl, {
    method: 'POST',
    headers: {
      ...githubHeaders,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref }),
  });

  if (!dispatchRes.ok) {
    const errText = await dispatchRes.text();
    return {
      status: 502,
      body: {
        error: `Failed to dispatch GitHub workflow (${dispatchRes.status})`,
        details: errText.slice(0, 300),
      },
    };
  }

  return {
    status: 200,
    body: {
      dispatched: true,
      skipped: false,
      repo,
      workflow: workflowId,
      ref,
    },
  };
}
