import { NextRequest, NextResponse } from 'next/server';
import { dispatchLinkedInWorkflow, isAuthorizedDispatchRequest } from '@/lib/linkedin-dispatch';

export const dynamic = 'force-dynamic';

async function handleDispatch(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured' },
      { status: 503 }
    );
  }

  if (!isAuthorizedDispatchRequest(request.headers, cronSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const force = request.nextUrl.searchParams.get('force') === 'true';
  const result = await dispatchLinkedInWorkflow({ force });
  return NextResponse.json(result.body, { status: result.status });
}

export async function GET(request: NextRequest) {
  return handleDispatch(request);
}

export async function POST(request: NextRequest) {
  return handleDispatch(request);
}
