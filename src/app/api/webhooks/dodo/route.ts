import { Webhooks } from '@dodopayments/nextjs';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { DodoWebhookPayloadData, handleDodoWebhookPayload } from '@/lib/dodo-webhook';

export const POST = Webhooks({
  webhookKey: process.env.DODO_PAYMENTS_WEBHOOK_SECRET || 'dummy_key_for_build',
  onPayload: async (payload) => {
    try {
      const db = getAdminDb();
      const auth = getAdminAuth();

      await handleDodoWebhookPayload(
        {
          type: payload.type,
          data: payload.data as unknown as DodoWebhookPayloadData,
        },
        {
          db,
          getUserByEmail: async (email) => {
            const userRecord = await auth.getUserByEmail(email);
            return { uid: userRecord.uid };
          },
        }
      );
    } catch (error) {
      console.error('Error processing Dodo webhook event', error);
    }
  },
});
