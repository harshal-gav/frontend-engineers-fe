import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { findJobInFileByPrefix8, findJobInFileBySlug } from "@/lib/jobs.server";
import type { Job } from "@/lib/jobs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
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

    let job = findJobInFileBySlug(slug);

    if (!job) {
      const match = slug.match(/-([a-f0-9]{8})$/i);
      if (match) {
        job = findJobInFileByPrefix8(match[1]);
      }
    }

    if (!job && !slug.includes(".")) {
      try {
        const db = getAdminDb();
        const doc = await db.collection("jobs").doc(slug).get();
        if (doc.exists) {
          job = doc.data() as unknown as Job;
        }
      } catch {
        // Ignore firestore lookup errors
      }
    }

    if (!job || job.isDead) {
      return NextResponse.json({ error: "Not Found" }, { status: 404 });
    }

    // Free users are not allowed to fetch this endpoint for full details
    if (!isPremium) {
      return NextResponse.json({ error: "Forbidden. Pro subscription required." }, { status: 403 });
    }

    const rawLogo = job.company?.logoUrl || null;
    const safeLogo = rawLogo && !rawLogo.includes("logo.clearbit.com") ? rawLogo : null;
    const secureJob: Job = {
      ...job,
      company: {
        ...job.company,
        logoUrl: safeLogo,
      },
    };
    return NextResponse.json(secureJob, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error("Jobs API error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
