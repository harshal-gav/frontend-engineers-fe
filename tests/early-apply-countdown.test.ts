/**
 * tests/early-apply-countdown.test.ts
 *
 * Automated unit tests for the 72-hour urgency tag window helper.
 *
 * Usage:
 *   npx tsx tests/early-apply-countdown.test.ts
 */

import { isPostedWithinHours } from "../src/lib/jobs";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${message}`);
}

function runTests() {
  console.log("Running 72-Hour Urgency Window Tests...\n");

  const baseNow = Date.parse("2026-12-06T12:00:00.000Z");

  assert(isPostedWithinHours(null, 72, baseNow) === false, "Returns false for null postedAt");
  assert(isPostedWithinHours("invalid-date", 72, baseNow) === false, "Returns false for invalid date");

  assert(
    isPostedWithinHours("2026-12-06T12:00:00.000Z", 72, baseNow) === true,
    "Just posted job is within 72 hours"
  );

  const twentyFiveHoursAgo = new Date(baseNow - 25 * 3600 * 1000).toISOString();
  assert(
    isPostedWithinHours(twentyFiveHoursAgo, 72, baseNow) === true,
    "25h-old job is within 72 hours"
  );

  const seventyOneHoursAgo = new Date(baseNow - 71 * 3600 * 1000).toISOString();
  assert(
    isPostedWithinHours(seventyOneHoursAgo, 72, baseNow) === true,
    "71h-old job is within 72 hours"
  );

  const exactly72hAgo = new Date(baseNow - 72 * 3600 * 1000).toISOString();
  assert(
    isPostedWithinHours(exactly72hAgo, 72, baseNow) === false,
    "Job exactly 72 hours old is outside 72-hour window"
  );

  const olderThan72h = new Date(baseNow - 80 * 3600 * 1000).toISOString();
  assert(
    isPostedWithinHours(olderThan72h, 72, baseNow) === false,
    "80h-old job is outside 72-hour window"
  );

  console.log("\n🎉 All 72-Hour Urgency Window tests passed successfully!");
}

runTests();
