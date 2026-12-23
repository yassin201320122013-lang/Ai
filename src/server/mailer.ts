import type {
  EmailNotificationRecord,
  NotificationEventType,
  NotificationPreferences,
} from '../types/studio.ts';
import type { ServerStoreData } from './store.ts';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  salesAlerts: true,
  purchaseReceipts: true,
  supportUpdates: true,
  payoutReceipts: true,
};

export function getResendConfig(): { apiKey: string | null; from: string } {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() || 'Forma Studio <onboarding@resend.dev>';
  return {
    apiKey: apiKey && apiKey.length > 8 ? apiKey : null,
    from,
  };
}

function isEventEnabled(
  eventType: NotificationEventType,
  prefs?: NotificationPreferences,
): boolean {
  const resolved = prefs ?? DEFAULT_NOTIFICATION_PREFS;
  if (eventType === 'purchase_receipt') return resolved.purchaseReceipts;
  if (eventType === 'creator_sale') return resolved.salesAlerts;
  if (eventType === 'ticket_created' || eventType === 'ticket_updated') {
    return resolved.supportUpdates;
  }
  if (eventType === 'payout_completed') return resolved.payoutReceipts;
  return true;
}

export async function dispatchTransactionalEmail(
  store: ServerStoreData,
  params: {
    toEmail: string;
    subject: string;
    text: string;
    eventType: NotificationEventType;
  },
): Promise<EmailNotificationRecord | null> {
  const email = params.toEmail.trim();
  if (!email || !email.includes('@')) return null;

  const userPrefs = store.notificationPrefs[email.toLowerCase()];
  if (!isEventEnabled(params.eventType, userPrefs)) {
    return null;
  }

  const { apiKey, from } = getResendConfig();
  let status: EmailNotificationRecord['status'] = 'logged';
  let deliveryMode: EmailNotificationRecord['deliveryMode'] = 'sandbox_log';

  if (apiKey) {
    deliveryMode = 'resend';
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: params.subject,
          text: params.text,
        }),
      });
      status = res.ok ? 'sent' : 'failed';
    } catch {
      status = 'failed';
    }
  }

  const record: EmailNotificationRecord = {
    id: `mail_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    toEmail: email,
    subject: params.subject.slice(0, 140),
    bodyPreview: params.text.slice(0, 260),
    eventType: params.eventType,
    deliveryMode,
    status,
    createdAt: new Date().toISOString(),
  };

  store.notifications = [record, ...store.notifications].slice(0, 100);
  return record;
}
