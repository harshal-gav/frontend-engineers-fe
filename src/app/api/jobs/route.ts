import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { getActiveJobs } from "@/lib/jobs.server";

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    let isPremium = false;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      const idToken = authHeader.split("Bearer ")[1];
      try {
        const decodedToken = await getAdminAuth().verifyIdToken(idToken);
        const uid = decodedToken.uid;

        // Check Firestore for premium status on the top-level user doc
        const db = getAdminDb();
        const userDoc = await db.collection("users").doc(uid).get();

        if (userDoc.exists) {
          const data = userDoc.data();
          if (data?.isPremium === true) {
            const expiresAt = data.subscriptionExpiresAt;
            if (expiresAt) {
              isPremium = new Date(expiresAt) > new Date();
            } else {
              isPremium = true;
            }
          }
        }
      } catch (e) {
        console.error("Invalid token:", e);
      }
    }

    // Use single source of truth to load active, deduplicated, and cached jobs
    const jobs = await getActiveJobs({ includeFirestore: true });

    if (jobs.length === 0) {
      return NextResponse.json([], {
        headers: {
          "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
        },
      });
    }

    // Sort ALL jobs strictly by date (newest first) before processing
    const sortedJobs = [...jobs].sort((a, b) => {
      const timeA = a.postedAt ? new Date(a.postedAt).getTime() : 0;
      const timeB = b.postedAt ? new Date(b.postedAt).getTime() : 0;
      return timeB - timeA;
    });

    const responseHeaders = new Headers();
    // Vary by Authorization so the CDN caches public vs authenticated separately
    responseHeaders.set("Vary", "Authorization");

    if (!isPremium) {
      // Locked cards never display descriptions, locations, or apply links;
      // keeping only card metadata + tech stack cuts payload size by ~78%.
      const lockedJobs = sortedJobs.map((job) => {
        const rawLogo = job.company?.logoUrl || null;
        const safeLogo = rawLogo && !rawLogo.includes("logo.clearbit.com") ? rawLogo : null;
        return {
          id: job.id,
          title: job.title,
          slug: job.slug,
          postedAt: job.postedAt,
          remoteType: job.remoteType,
          isLocked: true,
          company: {
            name: job.company?.name || "Company",
            logoUrl: safeLogo,
            industry: job.company?.industry || null,
          },
          ...(job.aiTags?.stack?.length && {
            aiTags: { stack: job.aiTags.stack },
          }),
        };
      });

      // Cache heavily at the Edge and briefly in browser for anonymous visitors
      if (!authHeader) {
        responseHeaders.set(
          "Cache-Control",
          "public, max-age=300, s-maxage=14400, stale-while-revalidate=86400"
        );
      } else {
        responseHeaders.set("Cache-Control", "private, max-age=300");
      }
      return NextResponse.json(lockedJobs, { headers: responseHeaders });
    }

    // Optimize bandwidth for Pro users: truncate descriptions for listing preview & search.
    // Full descriptions live on individual static /jobs/[slug] pages.
    const lightweightJobs = sortedJobs.map((job) => ({
      ...job,
      description:
        job.description && job.description.length > 500
          ? job.description.substring(0, 500) + "..."
          : job.description,
    }));

    responseHeaders.set("Cache-Control", "private, max-age=300");
    return NextResponse.json(lightweightJobs, { headers: responseHeaders });
  } catch (error) {
    console.error("Jobs API error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
