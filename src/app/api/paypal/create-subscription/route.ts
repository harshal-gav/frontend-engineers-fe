import { NextResponse } from 'next/server';
import { generatePayPalAccessToken, getPayPalApiUrl } from '@/lib/paypal';

export async function POST(req: Request) {
  try {
    const { custom_id, plan_id } = await req.json();
    
    if (!custom_id || !plan_id) {
      return NextResponse.json({ error: 'Missing required parameters' }, { status: 400 });
    }
    
    const accessToken = await generatePayPalAccessToken();
    const payPalApiUrl = getPayPalApiUrl();
    
    const response = await fetch(`${payPalApiUrl}/v1/billing/subscriptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        plan_id: plan_id,
        custom_id: custom_id,
        application_context: {
          shipping_preference: 'NO_SHIPPING',
          user_action: 'SUBSCRIBE_NOW',
        }
      })
    });
    
    const data = await response.json();
    
    if (data.id) {
      return NextResponse.json({ id: data.id });
    } else {
      console.error('[PayPal API Error]', data);
      return NextResponse.json({ error: 'Failed to create subscription', details: data }, { status: 500 });
    }
  } catch (error) {
    console.error('Error in create-subscription:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
