import type { Job } from "./jobs";

export const FIRESTORE_CACHE_TTL_MS = 5 * 60 * 1000;

export const jobsCacheState: {
  firestoreJobs: Job[] | null;
  firestoreFetchedAt: number;
} = {
  firestoreJobs: null,
  firestoreFetchedAt: 0,
};

export function invalidateJobsCache() {
  jobsCacheState.firestoreJobs = null;
  jobsCacheState.firestoreFetchedAt = 0;
}
