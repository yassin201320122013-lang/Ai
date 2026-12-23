import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { readServerStore, writeServerStore, type ServerStoreData } from './src/server/store.ts';
import {
  verifyFirebaseIdToken,
  verifyStripeWebhookSignature,
  type VerifiedFirebaseUser,
} from './src/server/firebaseAuth.ts';
import {
  DEFAULT_NOTIFICATION_PREFS,
  dispatchTransactionalEmail,
  getResendConfig,
} from './src/server/mailer.ts';
import {
  calculateRevenueSplit,
  clampPlatformFeePercent,
  computeMarketplaceTotals,
  escapeHtmlText,
  formatCents,
  validateCheckoutInput,
  validatePayoutInput,
  validatePublishInput,
} from './src/utils/monetizationLogic.ts';
import { computeRatingStats, validateReviewInput } from './src/utils/reviewLogic.ts';
import {
  isReservedSiteSlug,
  isValidTicketStatus,
  resolveUniqueSiteSlug,
  sanitizeSlug,
  validateSupportMessage,
  validateTicketInput,
} from './src/utils/supportLogic.ts';
import {
  normalizeCustomDomain,
  stripVisualEditorArtifacts,
  validateCustomDomain,
} from './src/utils/visualEditLogic.ts';
import {
  computeUserWalletSummary,
  maskCardNumber,
  normalizeMonthTwoDigits,
  normalizeYearTwoDigits,
  validateCardInput,
} from './src/utils/walletLogic.ts';
import { enhanceUserPromptWithAi, runAiAppBuilder } from './src/server/aiBuilder.ts';
import type {
  BuilderMode,
  BuilderStreamEvent,
  MarketplaceReview,
  NotificationPreferences,
  PayoutRequest,
  PublishedApp,
  SaleTransaction,
  StudioProject,
  SupportTicket,
  TicketCategory,
  TicketPriority,
  WalletCard,
} from './src/types/studio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// In-memory admin sessions (never written to client localStorage)
const activeAdminSessions = new Set<string>();

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getStripeKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key && key.length > 8 ? key : null;
}

function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeHash(passcode: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyEnvPasscode(passcode: string, envPasscode: string): boolean {
  const a = Buffer.from(passcode);
  const b = Buffer.from(envPasscode);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getStripeWebhookSecret(): string | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  return secret && secret.length > 8 ? secret : null;
}

function resolveRequestOrigin(req: express.Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  const proto = forwardedProto || req.protocol || 'https';
  const host = req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

async function getAuthenticatedFirebaseUser(
  req: express.Request,
): Promise<VerifiedFirebaseUser | null> {
  const auth = req.headers.authorization ?? '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice('Bearer '.length).trim();
  if (!token || activeAdminSessions.has(token)) return null;
  return verifyFirebaseIdToken(token);
}

function requireAdminToken(req: express.Request): boolean {
  const auth = req.headers.authorization ?? '';
  if (!auth.startsWith('Bearer ')) return false;
  const token = auth.slice('Bearer '.length).trim();
  return activeAdminSessions.has(token);
}

async function canModifyOwnedSite(
  req: express.Request,
  site: PublishedApp,
): Promise<{ allowed: boolean; status: number; error?: string; authUser: VerifiedFirebaseUser | null }> {
  const authUser = await getAuthenticatedFirebaseUser(req);
  if (!site.ownerUid) {
    return { allowed: true, status: 200, authUser };
  }
  if (requireAdminToken(req) || (authUser && authUser.uid === site.ownerUid)) {
    return { allowed: true, status: 200, authUser };
  }
  if (!authUser) {
    return {
      allowed: false,
      status: 401,
      error: 'Sign in with the site owner account to modify this published site.',
      authUser: null,
    };
  }
  return {
    allowed: false,
    status: 403,
    error: 'Only the creator who owns this published site can modify it.',
    authUser,
  };
}

async function recordPaidStripePurchase(params: {
  store: ServerStoreData;
  sessionId: string;
  slug: string;
  buyerName: string;
  buyerEmail: string;
}): Promise<{ tx: SaleTransaction; alreadyRecorded: boolean } | null> {
  const { store, sessionId, slug, buyerName, buyerEmail } = params;
  const existing = store.transactions.find((t) => t.id === `stripe_${sessionId}`);
  if (existing) {
    return { tx: existing, alreadyRecorded: true };
  }
  const appIdx = store.published.findIndex((p) => p.slug === slug);
  if (appIdx === -1) return null;

  const targetApp = store.published[appIdx];
  const split = calculateRevenueSplit(targetApp.priceCents, store.platform.feePercent);
  const unlockToken = `tok_${crypto.randomBytes(12).toString('hex')}`;

  const tx: SaleTransaction = {
    id: `stripe_${sessionId}`,
    reference: `PAY-${1001 + store.transactions.length}`,
    slug: targetApp.slug,
    appName: targetApp.name,
    creatorName: targetApp.creatorName,
    creatorEmail: targetApp.creatorEmail,
    buyerName: buyerName || 'Customer',
    buyerEmail: buyerEmail || 'customer@example.com',
    grossCents: split.grossCents,
    creatorShareCents: split.creatorShareCents,
    platformFeeCents: split.platformFeeCents,
    platformFeePercent: split.platformFeePercent,
    mode: 'stripe',
    unlockToken,
    createdAt: new Date().toISOString(),
  };

  store.published[appIdx] = {
    ...targetApp,
    salesCount: targetApp.salesCount + 1,
    grossRevenueCents: targetApp.grossRevenueCents + split.grossCents,
    creatorEarningsCents: targetApp.creatorEarningsCents + split.creatorShareCents,
    platformFeesCents: targetApp.platformFeesCents + split.platformFeeCents,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 200);

  await Promise.all([
    dispatchTransactionalEmail(store, {
      toEmail: tx.buyerEmail,
      subject: `Receipt & Unlock Link for ${targetApp.name} (${tx.reference})`,
      text: `Thanks ${tx.buyerName}! Your purchase of ${targetApp.name} (${formatCents(tx.grossCents)}) is confirmed.\nUnlock URL: /${targetApp.slug}?unlock=${unlockToken}`,
      eventType: 'purchase_receipt',
    }),
    dispatchTransactionalEmail(store, {
      toEmail: tx.creatorEmail,
      subject: `New Sale: ${targetApp.name} (+${formatCents(tx.creatorShareCents)})`,
      text: `Good news ${tx.creatorName}! ${tx.buyerName} purchased ${targetApp.name}. Your ${100 - tx.platformFeePercent}% share (${formatCents(tx.creatorShareCents)}) was added to your wallet.`,
      eventType: 'creator_sale',
    }),
  ]);

  writeServerStore(store);
  return { tx, alreadyRecorded: false };
}

function cleanHtmlOutput(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:html|xml)?\s*\n([\s\S]*?)\n```$/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  return trimmed
    .replace(/^```(?:html|xml)?\s*\n?/i, '')
    .replace(/\n?```$/i, '')
    .trim();
}

function mapGeminiErrorStatus(message: string): number {
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) return 429;
  if (
    message.includes('403') ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('API_KEY_INVALID')
  ) {
    return 403;
  }
  return 500;
}

function renderPaywallHtml(app: PublishedApp, stripeEnabled: boolean): string {
  const safeName = escapeHtmlText(app.name);
  const safeCreator = escapeHtmlText(app.creatorName);
  const safeSummary = escapeHtmlText(app.summary || `Interactive ${app.target === 'mobile' ? 'mobile' : 'web'} application built on Forma Studio.`);
  const safeSlug = escapeHtmlText(app.slug);
  const priceLabel = formatCents(app.priceCents);
  const typeLabel = app.target === 'mobile' ? 'Mobile App' : 'Web App';
  const checkoutNotice = stripeEnabled
    ? 'Secure Stripe checkout enabled.'
    : 'Test checkout mode active (configure STRIPE_SECRET_KEY in Secrets for live card charges).';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeName} — Unlock Access</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f8fafc;
      color: #0f172a;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
    }
    .meta { font-size: 12px; color: #64748b; margin-bottom: 8px; }
    h1 { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    .summary { font-size: 14px; color: #475569; margin-top: 8px; line-height: 1.5; }
    .price-box {
      margin: 20px 0;
      padding: 14px 16px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .price { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
    form { display: flex; flex-direction: column; gap: 10px; }
    label { font-size: 12px; font-weight: 600; color: #475569; }
    input {
      width: 100%;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 14px;
    }
    button {
      margin-top: 6px;
      border: 0;
      background: #2563eb;
      color: #fff;
      padding: 12px 16px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { background: #1d4ed8; }
    .note { margin-top: 12px; font-size: 12px; color: #64748b; line-height: 1.4; }
    .error { margin-top: 10px; font-size: 12px; color: #dc2626; display: none; }
  </style>
</head>
<body>
  <main class="card">
    <div class="meta">${typeLabel} · Created by ${safeCreator}</div>
    <h1>${safeName}</h1>
    <p class="summary">${safeSummary}</p>

    <div class="price-box">
      <span style="font-size:13px;color:#475569;font-weight:600;">Full App Access</span>
      <span class="price">${priceLabel}</span>
    </div>

    <form id="unlock-form">
      <div>
        <label for="buyer-name">Your Name</label>
        <input id="buyer-name" type="text" required placeholder="Sara Ali" />
      </div>
      <div>
        <label for="buyer-email">Email for Receipt &amp; Link</label>
        <input id="buyer-email" type="email" required placeholder="sara@example.com" />
      </div>
      <button type="submit" id="pay-btn">Unlock for ${priceLabel}</button>
      <div class="error" id="err-box" role="alert"></div>
    </form>

    <p class="note">${escapeHtmlText(checkoutNotice)}</p>
  </main>

  <script>
    const form = document.getElementById('unlock-form');
    const errBox = document.getElementById('err-box');
    const btn = document.getElementById('pay-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      btn.disabled = true;
      btn.textContent = 'Processing...';
      try {
        const res = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: '${safeSlug}',
            buyerName: document.getElementById('buyer-name').value,
            buyerEmail: document.getElementById('buyer-email').value
          })
        });
        const data = await res.json();
        if (!res.ok) {
          errBox.textContent = data.error || 'Checkout failed.';
          errBox.style.display = 'block';
          btn.disabled = false;
          btn.textContent = 'Unlock for ${priceLabel}';
          return;
        }
        if (data.checkoutUrl) {
          window.location.href = data.checkoutUrl;
        } else if (data.accessUrl) {
          window.location.href = data.accessUrl;
        }
      } catch {
        errBox.textContent = 'Network error. Please try again.';
        errBox.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'Unlock for ${priceLabel}';
      }
    });
  </script>
</body>
</html>`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Stripe Webhook MUST receive raw body BEFORE express.json()
  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json', limit: '2mb' }),
    async (req, res) => {
      const webhookSecret = getStripeWebhookSecret();
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

      if (webhookSecret) {
        const sigHeader = String(req.headers['stripe-signature'] || '');
        if (!verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret)) {
          res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
          return;
        }
      }

      let event: {
        id?: string;
        type?: string;
        data?: {
          object?: {
            id?: string;
            payment_status?: string;
            customer_details?: { email?: string; name?: string };
            metadata?: { slug?: string; buyerName?: string; buyerEmail?: string };
          };
        };
      };

      try {
        event = JSON.parse(rawBody.toString('utf-8')) as typeof event;
      } catch {
        res.status(400).json({ error: 'Malformed webhook payload.' });
        return;
      }

      if (event.type === 'checkout.session.completed' && event.data?.object) {
        const session = event.data.object;
        const sessionId = (session.id || '').trim();
        const rawSlug = session.metadata?.slug || '';
        const slug = rawSlug ? sanitizeSlug(rawSlug) : '';
        if (sessionId && slug && session.payment_status === 'paid') {
          const store = readServerStore();
          await recordPaidStripePurchase({
            store,
            sessionId,
            slug,
            buyerName:
              session.metadata?.buyerName ||
              session.customer_details?.name ||
              'Customer',
            buyerEmail:
              session.metadata?.buyerEmail ||
              session.customer_details?.email ||
              'customer@example.com',
          });
        }
      }

      res.json({ received: true, verified: Boolean(webhookSecret) });
    },
  );

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    const store = readServerStore();
    res.json({
      ok: true,
      hasApiKey: Boolean(getAiClient()),
      stripeConfigured: Boolean(getStripeKey()),
      stripeWebhookConfigured: Boolean(getStripeWebhookSecret()),
      resendConfigured: Boolean(getResendConfig().apiKey),
      ticketsCount: store.tickets.length,
      publishedCount: store.published.length,
      platformFeePercent: store.platform.feePercent,
    });
  });

  // --- AI Prompt Enhancer API ---
  app.post('/api/ai/enhance-prompt', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const target = req.body?.target === 'mobile' ? 'mobile' : 'web';
    const hasExistingCode = Boolean(req.body?.hasExistingCode);

    if (!prompt || prompt.length < 3) {
      res.status(400).json({ error: 'Enter at least 3 characters of your idea before enhancing.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const enhanced = await enhanceUserPromptWithAi({
        ai,
        prompt: prompt.slice(0, 2000),
        target,
        hasExistingCode,
      });
      res.json(enhanced);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to enhance prompt.';
      res.status(mapGeminiErrorStatus(message)).json({ error: message });
    }
  });

  // --- AI App Generator API (3-Stage Precision Architect + Verifier) ---
  app.post('/api/generate', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const target = req.body?.target === 'mobile' ? 'mobile' : 'web';
    const currentHtml = typeof req.body?.currentHtml === 'string' ? req.body.currentHtml.trim() : '';
    const projectName = typeof req.body?.projectName === 'string' ? req.body.projectName.trim() : '';
    const mode: BuilderMode = req.body?.mode === 'fast' ? 'fast' : 'precision';
    const referenceImageDataUrl =
      typeof req.body?.referenceImageDataUrl === 'string'
        ? req.body.referenceImageDataUrl.trim()
        : '';

    if (!prompt || prompt.length < 4) {
      res.status(400).json({ error: 'Describe the web or mobile app you want to build (at least 4 characters).' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to generate new apps with AI.',
      });
      return;
    }

    try {
      const result = await runAiAppBuilder({
        ai,
        prompt,
        target,
        currentHtml: currentHtml || undefined,
        projectName: projectName || undefined,
        mode,
        referenceImageDataUrl: referenceImageDataUrl || undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate application.';
      res.status(mapGeminiErrorStatus(message)).json({ error: message });
    }
  });

  app.post('/api/generate/stream', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const target = req.body?.target === 'mobile' ? 'mobile' : 'web';
    const currentHtml = typeof req.body?.currentHtml === 'string' ? req.body.currentHtml.trim() : '';
    const projectName = typeof req.body?.projectName === 'string' ? req.body.projectName.trim() : '';
    const mode: BuilderMode = req.body?.mode === 'fast' ? 'fast' : 'precision';
    const referenceImageDataUrl =
      typeof req.body?.referenceImageDataUrl === 'string'
        ? req.body.referenceImageDataUrl.trim()
        : '';

    if (!prompt || prompt.length < 4) {
      res.status(400).json({ error: 'Describe the web or mobile app you want to build (at least 4 characters).' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to generate new apps with AI.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': ping\n\n');
      }
    }, 8000);

    const sendEvent = (ev: BuilderStreamEvent) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(ev)}\n\n`);
      }
    };

    try {
      const result = await runAiAppBuilder({
        ai,
        prompt,
        target,
        currentHtml: currentHtml || undefined,
        projectName: projectName || undefined,
        mode,
        referenceImageDataUrl: referenceImageDataUrl || undefined,
        onEvent: sendEvent,
      });
      sendEvent({ type: 'result', result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate application.';
      sendEvent({ type: 'error', error: message });
    } finally {
      clearInterval(heartbeat);
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // --- Customer Service AI Chat API ---
  app.post('/api/support/chat', async (req, res) => {
    const message = typeof req.body?.message === 'string' ? req.body.message : '';
    const check = validateSupportMessage(message);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Customer service AI requires GEMINI_API_KEY in Settings > Secrets. You can still submit a support ticket directly.',
      });
      return;
    }

    const history = Array.isArray(req.body?.history)
      ? (req.body.history as Array<{ role?: string; text?: string }>)
          .filter((item) => typeof item?.text === 'string' && item.text.trim())
          .slice(-8)
      : [];

    const activeProjectName =
      typeof req.body?.projectName === 'string' ? req.body.projectName.trim() : '';
    const activeTarget = req.body?.target === 'mobile' ? 'Mobile App' : 'Web App';
    const store = readServerStore();

    const conversationContext = history
      .map((m) => `${m.role === 'assistant' ? 'Support' : 'Customer'}: ${m.text?.trim()}`)
      .join('\n');

    const publishedSummary = store.published
      .slice(0, 5)
      .map((p) => `${p.name} (/${p.slug}, ${p.priceCents > 0 ? `$${(p.priceCents / 100).toFixed(2)}` : 'Free'})`)
      .join('; ');

    const systemInstruction = `You are a warm, sharp, fast Customer Service Specialist for Forma Studio (an AI Web & Mobile App Builder and Creator Marketplace website).
Live platform facts:
- Publishing websites and apps to clean live links named after the user's site (/<site-name>, plus /p/<site-name> alias) is 100% FREE with NO credit card required (visitors can publish right away in Free mode without linking any card).
- Multi-User Wallet & Cards (المحفظة والبطاقات): ALL users (creators and the platform owner) have a Wallet where they can optionally link Visa/Mastercard/Debit payout cards (masked securely as last 4 digits) and withdraw their available balance anytime with zero lockups.
- Revenue split: creators keep ${100 - store.platform.feePercent}% of every paid sale and the platform owner (${store.platform.ownerEmail}) earns ${store.platform.feePercent}%.
- Currently ${store.published.length} live app(s) are listed${publishedSummary ? `: ${publishedSummary}` : ''}.
- Payment mode: ${getStripeKey() ? 'Live Stripe Checkout is active.' : 'Built-in Test Checkout is active (Stripe live cards activate when STRIPE_SECRET_KEY is added in Secrets).'}.
- Reply in the SAME language and dialect style as the customer (fluent natural Arabic if they write in Arabic, concise clear English if they write in English).
- Keep answers practical, reassuring, and concise (2-4 sentences).
- Set shouldOfferTicket to true if the customer reports an issue, asks for custom human assistance, payout follow-up, or a custom design request.`;

    const promptInput = `${activeProjectName ? `Customer's active project: ${activeProjectName} (${activeTarget})\n` : ''}${
      conversationContext ? `Recent conversation:\n${conversationContext}\n\n` : ''
    }Customer message: ${message.trim()}`;

    const supportModels: Array<'gemini-helium' | 'gemini-3.5-flash-lite'> = [
      'gemini-helium',
      'gemini-3.5-flash-lite',
    ];
    let parsedSupport: {
      reply?: string;
      shouldOfferTicket?: boolean;
      suggestedSubject?: string;
      suggestedCategory?: string;
    } | null = null;

    for (const model of supportModels) {
      try {
        let timer: NodeJS.Timeout | undefined;
        const interaction = await Promise.race([
          ai.interactions.create({
            model,
            input: promptInput,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: 'minimal' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  reply: { type: 'string', description: 'Helpful customer service response in the customer language' },
                  shouldOfferTicket: { type: 'boolean', description: 'Whether to suggest creating a formal support ticket' },
                  suggestedSubject: { type: 'string', description: 'Short suggested ticket subject if shouldOfferTicket is true' },
                  suggestedCategory: {
                    type: 'string',
                    description: 'One of: technical, billing, publishing, feature',
                  },
                },
                required: ['reply', 'shouldOfferTicket', 'suggestedSubject', 'suggestedCategory'],
              },
            },
          }),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('Support timeout')), 20000);
          }),
        ]).finally(() => {
          if (timer) clearTimeout(timer);
        });

        const rawText = interaction.output_text?.trim();
        if (rawText) {
          const candidate = JSON.parse(rawText) as {
            reply?: string;
            shouldOfferTicket?: boolean;
            suggestedSubject?: string;
            suggestedCategory?: string;
          };
          if (candidate.reply?.trim()) {
            parsedSupport = candidate;
            break;
          }
        }
      } catch {
        // Automatically try next model or graceful fallback below
      }
    }

    const allowedCategories: TicketCategory[] = ['technical', 'billing', 'publishing', 'feature'];
    if (parsedSupport) {
      const category = allowedCategories.includes(parsedSupport.suggestedCategory as TicketCategory)
        ? (parsedSupport.suggestedCategory as TicketCategory)
        : 'technical';

      res.json({
        reply: (parsedSupport.reply || '').trim(),
        shouldOfferTicket: Boolean(parsedSupport.shouldOfferTicket),
        suggestedSubject: (parsedSupport.suggestedSubject || '').trim(),
        suggestedCategory: category,
      });
      return;
    }

    // Never leave the customer stuck — return an instant helpful bilingual reply
    const isArabic = /[\u0600-\u06FF]/.test(message);
    res.json({
      reply: isArabic
        ? `أهلاً بك! في Forma Studio يمكنك تصميم ونشر موقعك مجاناً بدون بطاقة برابط مباشر باسم موقعك، والربح بنسبة ${100 - store.platform.feePercent}% عبر المحفظة والبطاقات. إذا كنت تحتاج متابعة خاصة، افتح تذكرة دعم وسنرد عليك فوراً.`
        : `Hi! On Forma Studio you can build and publish websites for free with no card required using a link named after your site, and earn ${100 - store.platform.feePercent}% via the Wallet. Open a support ticket below if you need hands-on help.`,
      shouldOfferTicket: true,
      suggestedSubject: isArabic ? 'طلب مساعدة من الدعم' : 'Support follow-up',
      suggestedCategory: 'technical',
    });
  });

  // --- Support Tickets API ---
  app.get('/api/tickets', (_req, res) => {
    const store = readServerStore();
    res.json({ tickets: store.tickets });
  });

  app.post('/api/tickets', async (req, res) => {
    const payload = {
      customerName: typeof req.body?.customerName === 'string' ? req.body.customerName : '',
      customerEmail: typeof req.body?.customerEmail === 'string' ? req.body.customerEmail : '',
      category: (req.body?.category ?? 'technical') as TicketCategory,
      priority: (req.body?.priority ?? 'normal') as TicketPriority,
      subject: typeof req.body?.subject === 'string' ? req.body.subject : '',
      message: typeof req.body?.message === 'string' ? req.body.message : '',
    };

    const validation = validateTicketInput(payload);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const now = new Date().toISOString();
    const store = readServerStore();
    const ticket: SupportTicket = {
      id: `tkt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      reference: `SUP-${1050 + store.tickets.length}`,
      customerName: payload.customerName.trim(),
      customerEmail: payload.customerEmail.trim(),
      category: payload.category,
      priority: payload.priority,
      subject: payload.subject.trim(),
      message: payload.message.trim(),
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };

    store.tickets = [ticket, ...store.tickets].slice(0, 100);
    await dispatchTransactionalEmail(store, {
      toEmail: ticket.customerEmail,
      subject: `Support Ticket Received [${ticket.reference}]: ${ticket.subject}`,
      text: `Hi ${ticket.customerName}, we received your ${ticket.category} support ticket (${ticket.reference}). Our team will follow up shortly.`,
      eventType: 'ticket_created',
    });
    writeServerStore(store);
    res.status(201).json({ ticket });
  });

  app.patch('/api/tickets/:id', async (req, res) => {
    const id = req.params.id;
    const status = typeof req.body?.status === 'string' ? req.body.status : '';
    if (!isValidTicketStatus(status)) {
      res.status(400).json({ error: 'Invalid ticket status. Use open, in_progress, or resolved.' });
      return;
    }

    const store = readServerStore();
    const index = store.tickets.findIndex((t) => t.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }

    const updated: SupportTicket = {
      ...store.tickets[index],
      status,
      updatedAt: new Date().toISOString(),
    };
    store.tickets[index] = updated;
    await dispatchTransactionalEmail(store, {
      toEmail: updated.customerEmail,
      subject: `Ticket ${updated.reference} status updated to ${status.replace('_', ' ')}`,
      text: `Hi ${updated.customerName}, your support ticket "${updated.subject}" (${updated.reference}) is now ${status.replace('_', ' ')}.`,
      eventType: 'ticket_updated',
    });
    writeServerStore(store);
    res.json({ ticket: updated });
  });

  // --- Publishing, Marketplace & Monetization APIs ---
  app.get('/api/published', (_req, res) => {
    const store = readServerStore();
    res.json({
      published: store.published,
      platformFeePercent: store.platform.feePercent,
    });
  });

  app.get('/api/marketplace', (_req, res) => {
    const store = readServerStore();
    const totals = computeMarketplaceTotals(store.published, store.transactions);
    res.json({
      apps: store.published.map((appItem) => ({
        slug: appItem.slug,
        projectId: appItem.projectId,
        name: appItem.name,
        target: appItem.target,
        publishedAt: appItem.publishedAt,
        views: appItem.views,
        creatorName: appItem.creatorName,
        priceCents: appItem.priceCents,
        summary: appItem.summary,
        salesCount: appItem.salesCount,
        grossRevenueCents: appItem.grossRevenueCents,
        creatorEarningsCents: appItem.creatorEarningsCents,
        platformFeesCents: appItem.platformFeesCents,
        avgRating: appItem.avgRating ?? 0,
        reviewsCount: appItem.reviewsCount ?? 0,
        customDomain: appItem.customDomain,
        customDomainVerified: appItem.customDomainVerified,
      })),
      totals,
      platformFeePercent: store.platform.feePercent,
      stripeConfigured: Boolean(getStripeKey()),
      stripeWebhookConfigured: Boolean(getStripeWebhookSecret()),
    });
  });

  // --- Marketplace Reviews & Ratings API ---
  app.get('/api/marketplace/:slug/reviews', (req, res) => {
    const slug = sanitizeSlug(req.params.slug || '');
    const store = readServerStore();
    const reviews = store.reviews.filter((r) => r.slug === slug);
    const stats = computeRatingStats(reviews);
    res.json({
      reviews,
      avgRating: stats.avgRating,
      reviewsCount: stats.reviewsCount,
    });
  });

  app.post('/api/marketplace/:slug/reviews', (req, res) => {
    const slug = sanitizeSlug(req.params.slug || '');
    const reviewerName = typeof req.body?.reviewerName === 'string' ? req.body.reviewerName.trim() : '';
    const reviewerEmail = typeof req.body?.reviewerEmail === 'string' ? req.body.reviewerEmail.trim() : '';
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
    const rating = Math.round(Number(req.body?.rating) || 0);

    const check = validateReviewInput({ reviewerName, rating, comment });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const store = readServerStore();
    const appIdx = store.published.findIndex((p) => p.slug === slug);
    if (appIdx === -1) {
      res.status(404).json({ error: 'Marketplace app not found.' });
      return;
    }

    const verifiedBuyer =
      Boolean(reviewerEmail) &&
      store.transactions.some(
        (tx) =>
          tx.slug === slug &&
          tx.buyerEmail.toLowerCase() === reviewerEmail.toLowerCase(),
      );

    const review: MarketplaceReview = {
      id: `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      slug,
      reviewerName: reviewerName.slice(0, 60),
      ...(reviewerEmail ? { reviewerEmail: reviewerEmail.slice(0, 120) } : {}),
      rating,
      comment: comment.slice(0, 400),
      verifiedBuyer,
      createdAt: new Date().toISOString(),
    };

    store.reviews = [review, ...store.reviews].slice(0, 400);
    const itemReviews = store.reviews.filter((r) => r.slug === slug);
    const stats = computeRatingStats(itemReviews);
    store.published[appIdx] = {
      ...store.published[appIdx],
      avgRating: stats.avgRating,
      reviewsCount: stats.reviewsCount,
    };

    writeServerStore(store);
    res.status(201).json({
      review,
      avgRating: stats.avgRating,
      reviewsCount: stats.reviewsCount,
    });
  });

  app.post('/api/publish', async (req, res) => {
    const authUser = await getAuthenticatedFirebaseUser(req);
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const target = req.body?.target === 'mobile' ? 'mobile' : 'web';
    const rawHtml = typeof req.body?.html === 'string' ? req.body.html.trim() : '';
    const html = stripVisualEditorArtifacts(rawHtml);
    const requestedSlug = typeof req.body?.slug === 'string' ? req.body.slug : name;
    const requestedCreatorName = typeof req.body?.creatorName === 'string' ? req.body.creatorName.trim() : '';
    const requestedCreatorEmail = typeof req.body?.creatorEmail === 'string' ? req.body.creatorEmail.trim() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const bodyOwnerUid = typeof req.body?.ownerUid === 'string' ? req.body.ownerUid.trim().slice(0, 128) : '';
    const priceCents = Math.max(0, Math.round(Number(req.body?.priceCents) || 0));

    const check = validatePublishInput({
      name,
      creatorName: requestedCreatorName,
      creatorEmail: requestedCreatorEmail,
      priceCents,
      html,
    });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const creatorName = requestedCreatorName || 'Forma Creator';
    const creatorEmail = requestedCreatorEmail || 'community@forma.app';

    const store = readServerStore();
    const resolvedProjectId = projectId || sanitizeSlug(name);
    const slug = resolveUniqueSiteSlug(
      requestedSlug || name,
      store.published,
      resolvedProjectId,
    );
    const existingIdx = store.published.findIndex((p) => p.slug === slug);
    const existing = existingIdx >= 0 ? store.published[existingIdx] : null;
    if (existing) {
      const authCheck = await canModifyOwnedSite(req, existing);
      if (!authCheck.allowed) {
        res.status(authCheck.status).json({ error: authCheck.error });
        return;
      }
    }

    const now = new Date().toISOString();
    const resolvedOwnerUid = authUser?.uid || existing?.ownerUid || bodyOwnerUid || undefined;

    const record: PublishedApp = {
      slug,
      projectId: resolvedProjectId,
      name: name.slice(0, 60),
      target,
      html,
      publishedAt: now,
      views: existing ? existing.views : 0,
      dailyViews: existing?.dailyViews ?? {},
      ownerUid: resolvedOwnerUid,
      creatorName: creatorName.slice(0, 50),
      creatorEmail,
      priceCents,
      summary: summary.slice(0, 200) || `Interactive ${target === 'mobile' ? 'mobile' : 'web'} app created with Forma Studio.`,
      salesCount: existing ? existing.salesCount : 0,
      grossRevenueCents: existing ? existing.grossRevenueCents : 0,
      creatorEarningsCents: existing ? existing.creatorEarningsCents : 0,
      platformFeesCents: existing ? existing.platformFeesCents : 0,
      avgRating: existing?.avgRating ?? 0,
      reviewsCount: existing?.reviewsCount ?? 0,
      customDomain: existing?.customDomain,
      customDomainVerified: existing?.customDomainVerified,
      customDomainToken: existing?.customDomainToken,
    };

    if (existingIdx >= 0) {
      store.published[existingIdx] = record;
    } else {
      store.published = [record, ...store.published].slice(0, 60);
    }

    writeServerStore(store);
    res.status(201).json({
      published: record,
      url: `/${slug}`,
      legacyUrl: `/p/${slug}`,
    });
  });

  app.patch('/api/published/:slug', async (req, res) => {
    const currentSlug = sanitizeSlug(req.params.slug || '');
    const store = readServerStore();
    const idx = store.published.findIndex((p) => p.slug === currentSlug);
    if (idx === -1) {
      res.status(404).json({ error: 'Published site not found.' });
      return;
    }

    const existing = store.published[idx];
    const authCheck = await canModifyOwnedSite(req, existing);
    if (!authCheck.allowed) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }

    const nextName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 60)
        : existing.name;
    const nextSummary =
      typeof req.body?.summary === 'string'
        ? req.body.summary.trim().slice(0, 200)
        : existing.summary;
    const rawPrice = req.body?.priceCents;
    const nextPriceCents =
      typeof rawPrice === 'number' && Number.isFinite(rawPrice)
        ? Math.min(99900, Math.max(0, Math.round(rawPrice)))
        : existing.priceCents;
    const requestedSlug =
      typeof req.body?.slug === 'string' && req.body.slug.trim()
        ? req.body.slug.trim()
        : existing.slug;

    const nextSlug =
      sanitizeSlug(requestedSlug) === existing.slug
        ? existing.slug
        : resolveUniqueSiteSlug(requestedSlug, store.published, existing.projectId);

    const updated: PublishedApp = {
      ...existing,
      slug: nextSlug,
      name: nextName,
      summary: nextSummary,
      priceCents: nextPriceCents,
    };

    store.published[idx] = updated;
    writeServerStore(store);
    res.json({
      published: updated,
      url: `/${nextSlug}`,
      legacyUrl: `/p/${nextSlug}`,
    });
  });

  app.delete('/api/published/:slug', async (req, res) => {
    const currentSlug = sanitizeSlug(req.params.slug || '');
    const store = readServerStore();
    const existing = store.published.find((p) => p.slug === currentSlug);
    if (!existing) {
      res.status(404).json({ error: 'Published site not found.' });
      return;
    }
    const authCheck = await canModifyOwnedSite(req, existing);
    if (!authCheck.allowed) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }

    store.published = store.published.filter((p) => p.slug !== currentSlug);
    writeServerStore(store);
    res.json({ ok: true, slug: currentSlug });
  });

  // --- Custom Domain Binding & Live DNS Verification API ---
  app.post('/api/published/:slug/domain', async (req, res) => {
    const slug = sanitizeSlug(req.params.slug || '');
    const rawDomain = typeof req.body?.domain === 'string' ? req.body.domain.trim() : '';

    const store = readServerStore();
    const idx = store.published.findIndex((p) => p.slug === slug);
    if (idx === -1) {
      res.status(404).json({ error: 'Published site not found.' });
      return;
    }

    const existing = store.published[idx];
    const authCheck = await canModifyOwnedSite(req, existing);
    if (!authCheck.allowed) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }

    if (!rawDomain) {
      const cleared: PublishedApp = {
        ...existing,
        customDomain: undefined,
        customDomainVerified: false,
        customDomainToken: undefined,
      };
      store.published[idx] = cleared;
      writeServerStore(store);
      res.json({ published: cleared });
      return;
    }

    const check = validateCustomDomain(rawDomain);
    if (!check.valid || !check.domain) {
      res.status(400).json({ error: check.error || 'Invalid custom domain.' });
      return;
    }

    const conflict = store.published.some(
      (p) => p.slug !== slug && p.customDomain === check.domain,
    );
    if (conflict) {
      res.status(409).json({ error: 'This custom domain is already bound to another site.' });
      return;
    }

    const verificationToken =
      existing.customDomain === check.domain && existing.customDomainToken
        ? existing.customDomainToken
        : `forma-verify-${crypto.randomBytes(6).toString('hex')}`;

    const updated: PublishedApp = {
      ...existing,
      customDomain: check.domain,
      customDomainVerified: false,
      customDomainToken: verificationToken,
    };
    store.published[idx] = updated;
    writeServerStore(store);

    const originHost = normalizeCustomDomain(resolveRequestOrigin(req));
    res.json({
      published: updated,
      dnsRecords: [
        { type: 'CNAME', host: check.domain, value: originHost || 'sites.forma-studio.app' },
        { type: 'TXT', host: `_forma-verify.${check.domain}`, value: verificationToken },
      ],
    });
  });

  app.post('/api/published/:slug/domain/verify', async (req, res) => {
    const slug = sanitizeSlug(req.params.slug || '');
    const store = readServerStore();
    const idx = store.published.findIndex((p) => p.slug === slug);
    if (idx === -1) {
      res.status(404).json({ error: 'Published site not found.' });
      return;
    }

    const existing = store.published[idx];
    const authCheck = await canModifyOwnedSite(req, existing);
    if (!authCheck.allowed) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }

    if (!existing.customDomain) {
      res.status(400).json({ error: 'Bind a custom domain first before verifying DNS.' });
      return;
    }

    const domain = existing.customDomain;
    const token = existing.customDomainToken || '';
    let txtMatched = false;
    let cnameFound: string[] = [];

    try {
      const txtRecords = await dns.resolveTxt(`_forma-verify.${domain}`);
      txtMatched = txtRecords.some((chunks) => chunks.join('').includes(token));
    } catch {
      // Fallback check on apex domain TXT
      try {
        const apexTxt = await dns.resolveTxt(domain);
        txtMatched = apexTxt.some((chunks) => chunks.join('').includes(token));
      } catch {
        txtMatched = false;
      }
    }

    try {
      cnameFound = await dns.resolveCname(domain);
    } catch {
      cnameFound = [];
    }

    const verified = txtMatched;
    store.published[idx] = {
      ...existing,
      customDomainVerified: verified,
    };
    writeServerStore(store);

    res.json({
      verified,
      domain,
      cnameFound,
      txtMatched,
      published: store.published[idx],
      message: verified
        ? `DNS verified! ${domain} now serves your site.`
        : `Verification TXT record "${token}" was not found yet at _forma-verify.${domain}. DNS propagation can take a few minutes.`,
    });
  });

  app.post('/api/checkout', async (req, res) => {
    const slug = sanitizeSlug(typeof req.body?.slug === 'string' ? req.body.slug : '');
    const buyerName = typeof req.body?.buyerName === 'string' ? req.body.buyerName.trim() : '';
    const buyerEmail = typeof req.body?.buyerEmail === 'string' ? req.body.buyerEmail.trim() : '';

    const buyerCheck = validateCheckoutInput(buyerName, buyerEmail);
    if (!buyerCheck.valid) {
      res.status(400).json({ error: buyerCheck.error });
      return;
    }

    const store = readServerStore();
    const appIdx = store.published.findIndex((p) => p.slug === slug);
    if (appIdx === -1) {
      res.status(404).json({ error: 'Published app not found.' });
      return;
    }

    const targetApp = store.published[appIdx];
    if (targetApp.priceCents <= 0) {
      res.json({
        free: true,
        accessUrl: `/${targetApp.slug}`,
      });
      return;
    }

    const split = calculateRevenueSplit(targetApp.priceCents, store.platform.feePercent);
    const unlockToken = `tok_${crypto.randomBytes(12).toString('hex')}`;
    const stripeKey = getStripeKey();

    // If Stripe secret key is configured, create a real Stripe Checkout Session
    if (stripeKey) {
      try {
        const origin =
          process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
            ? process.env.APP_URL.replace(/\/$/, '')
            : `${req.protocol}://${req.get('host')}`;

        const form = new URLSearchParams();
        form.set('mode', 'payment');
        form.set('success_url', `${origin}/api/checkout/stripe-success?session_id={CHECKOUT_SESSION_ID}&slug=${encodeURIComponent(targetApp.slug)}`);
        form.set('cancel_url', `${origin}/${encodeURIComponent(targetApp.slug)}`);
        form.set('customer_email', buyerEmail);
        form.set('line_items[0][price_data][currency]', 'usd');
        form.set('line_items[0][price_data][product_data][name]', targetApp.name);
        form.set('line_items[0][price_data][unit_amount]', String(targetApp.priceCents));
        form.set('line_items[0][quantity]', '1');
        form.set('metadata[slug]', targetApp.slug);
        form.set('metadata[buyerName]', buyerName);
        form.set('metadata[buyerEmail]', buyerEmail);

        const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });
        const stripeData = (await stripeRes.json()) as {
          id?: string;
          url?: string;
          error?: { message?: string };
        };

        if (!stripeRes.ok || !stripeData.url) {
          res.status(502).json({
            error: stripeData.error?.message || 'Unable to create Stripe checkout session.',
          });
          return;
        }

        res.status(201).json({
          mode: 'stripe',
          checkoutUrl: stripeData.url,
        });
        return;
      } catch {
        res.status(502).json({ error: 'Stripe payment gateway could not be reached.' });
        return;
      }
    }

    // Built-in test checkout mode when STRIPE_SECRET_KEY is not configured
    const tx: SaleTransaction = {
      id: `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      reference: `PAY-${1001 + store.transactions.length}`,
      slug: targetApp.slug,
      appName: targetApp.name,
      creatorName: targetApp.creatorName,
      creatorEmail: targetApp.creatorEmail,
      buyerName,
      buyerEmail,
      grossCents: split.grossCents,
      creatorShareCents: split.creatorShareCents,
      platformFeeCents: split.platformFeeCents,
      platformFeePercent: split.platformFeePercent,
      mode: 'test',
      unlockToken,
      createdAt: new Date().toISOString(),
    };

    store.published[appIdx] = {
      ...targetApp,
      salesCount: targetApp.salesCount + 1,
      grossRevenueCents: targetApp.grossRevenueCents + split.grossCents,
      creatorEarningsCents: targetApp.creatorEarningsCents + split.creatorShareCents,
      platformFeesCents: targetApp.platformFeesCents + split.platformFeeCents,
    };
    store.transactions = [tx, ...store.transactions].slice(0, 200);

    await Promise.all([
      dispatchTransactionalEmail(store, {
        toEmail: tx.buyerEmail,
        subject: `Receipt & Unlock Link for ${targetApp.name} (${tx.reference})`,
        text: `Thanks ${tx.buyerName}! Your order for ${targetApp.name} (${formatCents(tx.grossCents)}) succeeded.\nUnlock URL: /${targetApp.slug}?unlock=${unlockToken}`,
        eventType: 'purchase_receipt',
      }),
      dispatchTransactionalEmail(store, {
        toEmail: tx.creatorEmail,
        subject: `New Sale: ${targetApp.name} (+${formatCents(tx.creatorShareCents)})`,
        text: `Congrats ${tx.creatorName}! ${tx.buyerName} purchased ${targetApp.name}. Your ${100 - tx.platformFeePercent}% share (${formatCents(tx.creatorShareCents)}) is now available in your Wallet.`,
        eventType: 'creator_sale',
      }),
    ]);

    writeServerStore(store);

    res.status(201).json({
      mode: 'test',
      transaction: tx,
      accessUrl: `/${targetApp.slug}?unlock=${encodeURIComponent(unlockToken)}`,
    });
  });

  app.get('/api/checkout/stripe-success', async (req, res) => {
    const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id.trim() : '';
    const slug = sanitizeSlug(typeof req.query.slug === 'string' ? req.query.slug : '');
    const stripeKey = getStripeKey();

    if (!stripeKey || !sessionId) {
      res.redirect(`/${encodeURIComponent(slug)}`);
      return;
    }

    try {
      const verifyRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: { Authorization: `Bearer ${stripeKey}` },
        },
      );
      const session = (await verifyRes.json()) as {
        payment_status?: string;
        metadata?: { slug?: string; buyerName?: string; buyerEmail?: string };
      };

      if (verifyRes.ok && session.payment_status === 'paid') {
        const store = readServerStore();
        const recorded = await recordPaidStripePurchase({
          store,
          sessionId,
          slug,
          buyerName: session.metadata?.buyerName || 'Customer',
          buyerEmail: session.metadata?.buyerEmail || 'customer@example.com',
        });
        if (recorded) {
          res.redirect(
            `/${encodeURIComponent(slug)}?unlock=${encodeURIComponent(recorded.tx.unlockToken)}`,
          );
          return;
        }
      }
    } catch {
      // Fallback to paywall if verification fails
    }
    res.redirect(`/${encodeURIComponent(slug)}`);
  });

  app.get('/api/revenue', (_req, res) => {
    const store = readServerStore();
    const totals = computeMarketplaceTotals(store.published, store.transactions);

    const creatorBalances = new Map<
      string,
      { creatorName: string; creatorEmail: string; earnedCents: number; paidOutCents: number; availableCents: number }
    >();

    for (const tx of store.transactions) {
      const key = tx.creatorEmail.toLowerCase();
      const entry = creatorBalances.get(key) ?? {
        creatorName: tx.creatorName,
        creatorEmail: tx.creatorEmail,
        earnedCents: 0,
        paidOutCents: 0,
        availableCents: 0,
      };
      entry.earnedCents += tx.creatorShareCents;
      entry.availableCents = Math.max(0, entry.earnedCents - entry.paidOutCents);
      creatorBalances.set(key, entry);
    }

    for (const payout of store.payouts) {
      const key = payout.creatorEmail.toLowerCase();
      const entry = creatorBalances.get(key);
      if (entry) {
        entry.paidOutCents += payout.amountCents;
        entry.availableCents = Math.max(0, entry.earnedCents - entry.paidOutCents);
      }
    }

    res.json({
      totals,
      platformFeePercent: store.platform.feePercent,
      stripeConfigured: Boolean(getStripeKey()),
      transactions: store.transactions,
      payouts: store.payouts,
      creators: Array.from(creatorBalances.values()),
    });
  });

  app.post('/api/payouts', async (req, res) => {
    const creatorEmail = typeof req.body?.creatorEmail === 'string' ? req.body.creatorEmail.trim() : '';
    const payoutMethod = typeof req.body?.payoutMethod === 'string' ? req.body.payoutMethod.trim() : '';
    const amountCents = Math.round(Number(req.body?.amountCents) || 0);

    const store = readServerStore();
    const summary = computeUserWalletSummary({
      userEmail: creatorEmail,
      ownerEmail: store.platform.ownerEmail,
      transactions: store.transactions,
      payouts: store.payouts,
    });

    const check = validatePayoutInput({
      creatorEmail,
      payoutMethod,
      amountCents,
      availableCents: summary.availableCents,
    });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const payout: PayoutRequest = {
      id: `po_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      reference: `WD-${2001 + store.payouts.length}`,
      creatorEmail,
      creatorName: summary.displayName,
      amountCents,
      payoutMethod,
      status: 'completed',
      createdAt: new Date().toISOString(),
    };

    store.payouts = [payout, ...store.payouts].slice(0, 100);
    await dispatchTransactionalEmail(store, {
      toEmail: creatorEmail,
      subject: `Payout Processed: ${formatCents(amountCents)} (${payout.reference})`,
      text: `Hi ${summary.displayName}, your payout of ${formatCents(amountCents)} via ${payoutMethod} is complete (Ref: ${payout.reference}).`,
      eventType: 'payout_completed',
    });
    writeServerStore(store);
    res.status(201).json({ payout });
  });

  // --- Multi-User Wallet & Payout Cards APIs ---
  app.get('/api/wallet', (req, res) => {
    const store = readServerStore();
    const rawEmail = typeof req.query.email === 'string' ? req.query.email.trim() : '';
    const activeEmail = rawEmail || store.platform.ownerEmail;

    const emailSet = new Map<string, string>();
    emailSet.set(store.platform.ownerEmail.toLowerCase(), store.platform.ownerEmail);
    for (const p of store.published) {
      if (p.creatorEmail && p.creatorEmail !== 'community@forma.app') {
        emailSet.set(p.creatorEmail.toLowerCase(), p.creatorEmail);
      }
    }
    for (const tx of store.transactions) {
      if (tx.creatorEmail) {
        emailSet.set(tx.creatorEmail.toLowerCase(), tx.creatorEmail);
      }
    }
    for (const c of store.walletCards) {
      if (c.userEmail) {
        emailSet.set(c.userEmail.toLowerCase(), c.userEmail);
      }
    }
    if (activeEmail) {
      emailSet.set(activeEmail.toLowerCase(), activeEmail);
    }

    const knownWallets = Array.from(emailSet.values()).map((email) => {
      const s = computeUserWalletSummary({
        userEmail: email,
        ownerEmail: store.platform.ownerEmail,
        transactions: store.transactions,
        payouts: store.payouts,
      });
      const cardsCount = store.walletCards.filter(
        (c) => c.userEmail.toLowerCase() === email.toLowerCase(),
      ).length;
      return {
        ...s,
        cardsCount,
      };
    });

    const wallet = computeUserWalletSummary({
      userEmail: activeEmail,
      ownerEmail: store.platform.ownerEmail,
      transactions: store.transactions,
      payouts: store.payouts,
    });

    const cards = store.walletCards.filter(
      (c) => c.userEmail.toLowerCase() === activeEmail.toLowerCase(),
    );

    const withdrawals = store.payouts.filter(
      (p) => p.creatorEmail.toLowerCase() === activeEmail.toLowerCase(),
    );

    res.json({
      wallet,
      cards,
      withdrawals,
      knownWallets,
      ownerEmail: store.platform.ownerEmail,
    });
  });

  app.post('/api/wallet/cards', (req, res) => {
    const userEmail = typeof req.body?.userEmail === 'string' ? req.body.userEmail.trim() : '';
    const holderName = typeof req.body?.holderName === 'string' ? req.body.holderName.trim() : '';
    const cardNumber = typeof req.body?.cardNumber === 'string' ? req.body.cardNumber : '';
    const expiryMonth = typeof req.body?.expiryMonth === 'string' ? req.body.expiryMonth.trim() : '';
    const expiryYear = typeof req.body?.expiryYear === 'string' ? req.body.expiryYear.trim() : '';
    const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 32) : '';

    const check = validateCardInput({
      userEmail,
      holderName,
      cardNumber,
      expiryMonth,
      expiryYear,
    });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const { brand, last4, maskedNumber } = maskCardNumber(cardNumber);
    const store = readServerStore();
    const userCards = store.walletCards.filter(
      (c) => c.userEmail.toLowerCase() === userEmail.toLowerCase(),
    );

    const newCard: WalletCard = {
      id: `card_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      userEmail,
      holderName: holderName.slice(0, 60),
      brand,
      last4,
      maskedNumber,
      expiryMonth: normalizeMonthTwoDigits(expiryMonth),
      expiryYear: normalizeYearTwoDigits(expiryYear),
      label: label || undefined,
      isDefault: userCards.length === 0,
      createdAt: new Date().toISOString(),
    };

    store.walletCards = [newCard, ...store.walletCards].slice(0, 100);
    writeServerStore(store);
    res.status(201).json({ card: newCard });
  });

  app.patch('/api/wallet/cards/:id/default', (req, res) => {
    const cardId = req.params.id;
    const userEmail = typeof req.body?.userEmail === 'string' ? req.body.userEmail.trim() : '';
    if (!userEmail) {
      res.status(400).json({ error: 'Wallet email is required.' });
      return;
    }

    const store = readServerStore();
    const target = store.walletCards.find(
      (c) => c.id === cardId && c.userEmail.toLowerCase() === userEmail.toLowerCase(),
    );
    if (!target) {
      res.status(404).json({ error: 'Card not found for this wallet.' });
      return;
    }

    store.walletCards = store.walletCards.map((c) =>
      c.userEmail.toLowerCase() === userEmail.toLowerCase()
        ? { ...c, isDefault: c.id === cardId }
        : c,
    );
    writeServerStore(store);
    res.json({ ok: true });
  });

  app.delete('/api/wallet/cards/:id', (req, res) => {
    const cardId = req.params.id;
    const userEmail = typeof req.query.email === 'string' ? req.query.email.trim() : '';
    if (!userEmail) {
      res.status(400).json({ error: 'Wallet email is required.' });
      return;
    }

    const store = readServerStore();
    const target = store.walletCards.find(
      (c) => c.id === cardId && c.userEmail.toLowerCase() === userEmail.toLowerCase(),
    );
    if (!target) {
      res.status(404).json({ error: 'Card not found for this wallet.' });
      return;
    }

    store.walletCards = store.walletCards.filter((c) => c.id !== cardId);
    if (target.isDefault) {
      const nextCard = store.walletCards.find(
        (c) => c.userEmail.toLowerCase() === userEmail.toLowerCase(),
      );
      if (nextCard) {
        nextCard.isDefault = true;
      }
    }
    writeServerStore(store);
    res.json({ ok: true });
  });

  app.post('/api/wallet/withdraw', async (req, res) => {
    const userEmail = typeof req.body?.userEmail === 'string' ? req.body.userEmail.trim() : '';
    const cardId = typeof req.body?.cardId === 'string' ? req.body.cardId.trim() : '';
    const customMethod = typeof req.body?.payoutMethod === 'string' ? req.body.payoutMethod.trim() : '';
    const amountCents = Math.round(Number(req.body?.amountCents) || 0);

    const store = readServerStore();
    const wallet = computeUserWalletSummary({
      userEmail,
      ownerEmail: store.platform.ownerEmail,
      transactions: store.transactions,
      payouts: store.payouts,
    });

    let selectedCard: WalletCard | undefined;
    if (cardId) {
      selectedCard = store.walletCards.find(
        (c) => c.id === cardId && c.userEmail.toLowerCase() === userEmail.toLowerCase(),
      );
      if (!selectedCard) {
        res.status(404).json({ error: 'Selected payout card was not found in this wallet.' });
        return;
      }
    }

    const resolvedMethod = selectedCard
      ? `${selectedCard.brand} •••• ${selectedCard.last4}`
      : customMethod;

    const check = validatePayoutInput({
      creatorEmail: userEmail,
      payoutMethod: resolvedMethod,
      amountCents,
      availableCents: wallet.availableCents,
    });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const payout: PayoutRequest = {
      id: `po_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      reference: `WD-${2001 + store.payouts.length}`,
      creatorEmail: userEmail,
      creatorName: wallet.displayName,
      amountCents,
      payoutMethod: resolvedMethod,
      cardId: selectedCard?.id,
      cardSummary: selectedCard ? `${selectedCard.brand} •••• ${selectedCard.last4}` : undefined,
      status: 'completed',
      createdAt: new Date().toISOString(),
    };

    store.payouts = [payout, ...store.payouts].slice(0, 100);
    await dispatchTransactionalEmail(store, {
      toEmail: userEmail,
      subject: `Wallet Withdrawal Confirmed: ${formatCents(amountCents)} (${payout.reference})`,
      text: `Hi ${wallet.displayName}, ${formatCents(amountCents)} was sent to ${resolvedMethod} (Ref: ${payout.reference}).`,
      eventType: 'payout_completed',
    });
    writeServerStore(store);

    const updatedWallet = computeUserWalletSummary({
      userEmail,
      ownerEmail: store.platform.ownerEmail,
      transactions: store.transactions,
      payouts: store.payouts,
    });

    res.status(201).json({ payout, wallet: updatedWallet });
  });

  // --- Email Notifications & Preferences API ---
  app.get('/api/notifications', (req, res) => {
    const store = readServerStore();
    const rawEmail = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
    const notifications = rawEmail
      ? store.notifications.filter((n) => n.toEmail.toLowerCase() === rawEmail)
      : store.notifications;
    const prefsKey = rawEmail || store.platform.ownerEmail.toLowerCase();
    const prefs: NotificationPreferences =
      store.notificationPrefs[prefsKey] ?? { ...DEFAULT_NOTIFICATION_PREFS };

    res.json({
      notifications: notifications.slice(0, 50),
      prefs,
      email: rawEmail || store.platform.ownerEmail,
      resendConfigured: Boolean(getResendConfig().apiKey),
    });
  });

  app.patch('/api/notifications/preferences', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }

    const store = readServerStore();
    const current = store.notificationPrefs[email] ?? { ...DEFAULT_NOTIFICATION_PREFS };
    const nextPrefs: NotificationPreferences = {
      salesAlerts:
        typeof req.body?.salesAlerts === 'boolean' ? req.body.salesAlerts : current.salesAlerts,
      purchaseReceipts:
        typeof req.body?.purchaseReceipts === 'boolean'
          ? req.body.purchaseReceipts
          : current.purchaseReceipts,
      supportUpdates:
        typeof req.body?.supportUpdates === 'boolean'
          ? req.body.supportUpdates
          : current.supportUpdates,
      payoutReceipts:
        typeof req.body?.payoutReceipts === 'boolean'
          ? req.body.payoutReceipts
          : current.payoutReceipts,
    };

    store.notificationPrefs[email] = nextPrefs;
    writeServerStore(store);
    res.json({ email, prefs: nextPrefs });
  });

  // --- Platform Owner Fee Settings (Server-Protected) ---
  app.get('/api/platform/status', (req, res) => {
    const store = readServerStore();
    const envPasscode = process.env.PLATFORM_ADMIN_PASSCODE?.trim();
    const hasAdmin = Boolean(envPasscode || store.platform.adminPasscodeHash);
    res.json({
      feePercent: store.platform.feePercent,
      hasAdminConfigured: hasAdmin,
      needsFirstRunClaim: !hasAdmin,
      authenticated: requireAdminToken(req),
    });
  });

  app.post('/api/platform/claim-admin', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6) {
      res.status(400).json({ error: 'Choose an owner passcode of at least 6 characters.' });
      return;
    }
    const envPasscode = process.env.PLATFORM_ADMIN_PASSCODE?.trim();
    const store = readServerStore();
    if (envPasscode || store.platform.adminPasscodeHash) {
      res.status(409).json({ error: 'Owner passcode is already configured. Sign in instead.' });
      return;
    }

    store.platform.adminPasscodeHash = hashPasscode(passcode);
    writeServerStore(store);

    const token = crypto.randomBytes(24).toString('hex');
    activeAdminSessions.add(token);
    res.status(201).json({ token, feePercent: store.platform.feePercent });
  });

  app.post('/api/platform/login', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Enter the platform owner passcode.' });
      return;
    }
    const envPasscode = process.env.PLATFORM_ADMIN_PASSCODE?.trim();
    const store = readServerStore();

    let valid = false;
    if (envPasscode) {
      valid = verifyEnvPasscode(passcode, envPasscode);
    } else if (store.platform.adminPasscodeHash) {
      valid = verifyPasscodeHash(passcode, store.platform.adminPasscodeHash);
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid owner passcode.' });
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    activeAdminSessions.add(token);
    res.json({ token, feePercent: store.platform.feePercent });
  });

  app.patch('/api/platform/settings', (req, res) => {
    if (!requireAdminToken(req)) {
      res.status(401).json({ error: 'Owner authentication is required to change platform fee settings.' });
      return;
    }

    const rawFee = Number(req.body?.feePercent);
    if (!Number.isFinite(rawFee) || rawFee < 1 || rawFee > 50) {
      res.status(400).json({ error: 'Platform fee must be between 1% and 50%.' });
      return;
    }

    const store = readServerStore();
    store.platform.feePercent = clampPlatformFeePercent(rawFee);
    writeServerStore(store);
    res.json({ feePercent: store.platform.feePercent });
  });

  // --- Live Hosted App Routes (/:slug named link + /p/:slug legacy alias) ---
  function servePublishedApp(
    req: express.Request,
    res: express.Response,
    rawSlug: string,
    send404WhenMissing: boolean,
    next?: express.NextFunction,
  ): void {
    const slug = sanitizeSlug(rawSlug);
    const store = readServerStore();
    const foundIdx = store.published.findIndex((p) => p.slug === slug);
    if (foundIdx === -1) {
      if (send404WhenMissing || !next) {
        res.status(404).send('<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#0f172a;"><h1>Published app not found</h1><p>Publish your app from Forma Studio to view it at this URL.</p></body></html>');
        return;
      }
      next();
      return;
    }

    const appItem = store.published[foundIdx];
    const unlockParam = typeof req.query.unlock === 'string' ? req.query.unlock.trim() : '';

    if (appItem.priceCents > 0) {
      const unlocked =
        Boolean(unlockParam) &&
        store.transactions.some(
          (tx) => tx.slug === appItem.slug && tx.unlockToken === unlockParam,
        );
      if (!unlocked) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(renderPaywallHtml(appItem, Boolean(getStripeKey())));
        return;
      }
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const nextDailyViews: Record<string, number> = { ...(appItem.dailyViews ?? {}) };
    nextDailyViews[todayIso] = (Number(nextDailyViews[todayIso]) || 0) + 1;

    store.published[foundIdx] = {
      ...appItem,
      views: appItem.views + 1,
      dailyViews: nextDailyViews,
    };
    writeServerStore(store);

    const safeTitle = escapeHtmlText(appItem.name);
    const safeDesc = escapeHtmlText(
      appItem.summary || `Interactive ${appItem.target === 'mobile' ? 'mobile' : 'web'} app built with Forma Studio.`,
    );
    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: appItem.name,
      description: appItem.summary || `Built with Forma Studio`,
      applicationCategory: 'WebApplication',
      offers: {
        '@type': 'Offer',
        price: (appItem.priceCents / 100).toFixed(2),
        priceCurrency: 'USD',
      },
    }).replace(/</g, '\\u003c');

    const origin = resolveRequestOrigin(req);
    const ogImageUrl = `${origin}/api/og/${encodeURIComponent(appItem.slug)}.svg`;
    const seoTags = `\n<meta name="description" content="${safeDesc}" />\n<meta property="og:type" content="website" />\n<meta property="og:site_name" content="Forma Studio" />\n<meta property="og:title" content="${safeTitle}" />\n<meta property="og:description" content="${safeDesc}" />\n<meta property="og:image" content="${ogImageUrl}" />\n<meta name="twitter:card" content="summary_large_image" />\n<meta name="twitter:title" content="${safeTitle}" />\n<meta name="twitter:description" content="${safeDesc}" />\n<meta name="twitter:image" content="${ogImageUrl}" />\n<script type="application/ld+json">${jsonLd}</script>\n`;

    const rawHtml = stripVisualEditorArtifacts(appItem.html);
    const htmlWithSeo = /<\/head>/i.test(rawHtml)
      ? rawHtml.replace(/<\/head>/i, `${seoTags}</head>`)
      : /<head\b[^>]*>/i.test(rawHtml)
        ? rawHtml.replace(/(<head\b[^>]*>)/i, `$1${seoTags}`)
        : rawHtml;

    res.setHeader(
      'Content-Security-Policy',
      'sandbox allow-scripts allow-forms allow-modals',
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(htmlWithSeo);
  }

  // --- Custom Domain Host-Header Routing ---
  app.use((req, res, next) => {
    if (req.method !== 'GET' || (req.path !== '/' && req.path !== '')) {
      next();
      return;
    }
    const host = normalizeCustomDomain(req.get('host') || '');
    if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app')) {
      next();
      return;
    }
    const store = readServerStore();
    const mapped = store.published.find((p) => p.customDomain === host);
    if (!mapped) {
      next();
      return;
    }
    servePublishedApp(req, res, mapped.slug, true);
  });

  // --- Dynamic SEO: robots.txt, sitemap.xml & OG Banner SVG ---
  app.get('/robots.txt', (req, res) => {
    const origin = resolveRequestOrigin(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolveRequestOrigin(req);
    const store = readServerStore();
    const urls = [
      { loc: `${origin}/`, lastmod: new Date().toISOString(), priority: '1.0' },
      ...store.published.map((item) => ({
        loc: `${origin}/${encodeURIComponent(item.slug)}`,
        lastmod: item.publishedAt || new Date().toISOString(),
        priority: '0.8',
      })),
    ];
    const body = urls
      .map(
        (u) =>
          `  <url>\n    <loc>${escapeHtmlText(u.loc)}</loc>\n    <lastmod>${escapeHtmlText(u.lastmod)}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`,
      )
      .join('\n');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`);
  });

  app.get('/api/og/:slug.svg', (req, res) => {
    const raw = (req.params.slug || '').replace(/\.svg$/i, '');
    const slug = sanitizeSlug(raw);
    const store = readServerStore();
    const found = store.published.find((p) => p.slug === slug);
    const title = escapeHtmlText(found ? found.name : 'Forma Studio');
    const summary = escapeHtmlText(
      found
        ? found.summary || `Built with Forma Studio by ${found.creatorName}`
        : 'AI Web & Mobile App Builder & Creator Marketplace',
    ).slice(0, 90);
    const badge = found
      ? escapeHtmlText(`${found.target === 'mobile' ? 'Mobile App' : 'Web App'} • ${found.priceCents > 0 ? formatCents(found.priceCents) : 'Free'}`)
      : 'Forma Studio';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1040" cy="120" r="240" fill="#2563eb" opacity="0.18"/>
  <rect x="80" y="78" width="44" height="44" rx="10" fill="#2563eb"/>
  <text x="140" y="109" fill="#e2e8f0" font-family="system-ui,-apple-system,sans-serif" font-size="24" font-weight="700">Forma Studio</text>
  <text x="80" y="210" fill="#60a5fa" font-family="system-ui,-apple-system,sans-serif" font-size="22" font-weight="600">${badge}</text>
  <text x="80" y="290" fill="#ffffff" font-family="system-ui,-apple-system,sans-serif" font-size="56" font-weight="800">${title}</text>
  <text x="80" y="360" fill="#cbd5e1" font-family="system-ui,-apple-system,sans-serif" font-size="26">${summary}</text>
  <text x="80" y="540" fill="#94a3b8" font-family="system-ui,-apple-system,sans-serif" font-size="22">/${escapeHtmlText(slug)}</text>
</svg>`;
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(svg);
  });

  app.get('/p/:slug', (req, res) => {
    servePublishedApp(req, res, req.params.slug || '', true);
  });

  app.get('/:slug', (req, res, next) => {
    const raw = (req.params.slug || '').trim();
    if (
      !raw ||
      raw.includes('.') ||
      raw.startsWith('@') ||
      raw.startsWith('_') ||
      isReservedSiteSlug(raw)
    ) {
      next();
      return;
    }
    servePublishedApp(req, res, raw, false, next);
  });

  // --- Server-Side Projects Sync API ---
  app.get('/api/projects', (_req, res) => {
    const store = readServerStore();
    res.json({ projects: store.projects });
  });

  app.post('/api/projects', (req, res) => {
    const incoming = req.body?.projects;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ error: 'Projects array is required.' });
      return;
    }
    const sanitized: StudioProject[] = incoming
      .filter((p): p is StudioProject => Boolean(p && typeof p.id === 'string' && typeof p.name === 'string'))
      .slice(0, 30);

    const store = readServerStore();
    store.projects = sanitized;
    writeServerStore(store);
    res.json({ count: sanitized.length });
  });

  app.delete('/api/projects/:id', (req, res) => {
    const store = readServerStore();
    store.projects = store.projects.filter((p) => p.id !== req.params.id);
    writeServerStore(store);
    res.json({ ok: true });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-hmr-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return code
                .replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* HMR WebSocket disabled in proxied middleware mode */',
                )
                .replace(
                  'this.transport.send(payload).catch((err) => {',
                  'Promise.resolve().catch((err) => {',
                );
            }
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Forma Studio running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
