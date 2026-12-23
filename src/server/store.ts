import fs from 'node:fs';
import path from 'node:path';
import type {
  EmailNotificationRecord,
  MarketplaceReview,
  NotificationPreferences,
  PayoutRequest,
  PlatformSettings,
  PublishedApp,
  SaleTransaction,
  StudioProject,
  SupportTicket,
  WalletCard,
} from '../types/studio.ts';

export interface ServerStoreData {
  tickets: SupportTicket[];
  published: PublishedApp[];
  projects: StudioProject[];
  transactions: SaleTransaction[];
  payouts: PayoutRequest[];
  walletCards: WalletCard[];
  reviews: MarketplaceReview[];
  notifications: EmailNotificationRecord[];
  notificationPrefs: Record<string, NotificationPreferences>;
  platform: PlatformSettings;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'studio-store.json');

const SEED_MOBILE_APP_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PulseSplit — Trip Expense Splitter</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #f8fafc; color: #0f172a; padding: 20px; }
    h1 { font-size: 20px; font-weight: 700; }
    .sub { font-size: 13px; color: #64748b; margin-top: 2px; margin-bottom: 16px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 14px; }
    .row { display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #f1f5f9; font-size: 14px; }
    .row:last-child { border-bottom: 0; }
    .num { font-weight: 700; font-variant-numeric: tabular-nums; }
    form { display: grid; gap: 8px; }
    input, button { padding: 10px 12px; border-radius: 8px; font-size: 14px; }
    input { border: 1px solid #cbd5e1; }
    button { border: 0; background: #2563eb; color: #fff; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <h1>PulseSplit</h1>
  <p class="sub">Instant group trip balances</p>
  <div class="card">
    <div class="row"><span>Total Group Spend</span><span class="num" id="total">$184.00</span></div>
    <div class="row"><span>Per Person (3)</span><span class="num" id="each">$61.33</span></div>
  </div>
  <div class="card">
    <form onsubmit="addExpense(event)">
      <input id="item" type="text" placeholder="Expense item (e.g., Dinner)" required />
      <input id="cost" type="number" step="0.01" min="1" placeholder="Amount ($)" required />
      <button type="submit">Add Expense</button>
    </form>
  </div>
  <div class="card" id="list"></div>
  <script>
    const items = [
      { name: 'Hotel shuttle', amount: 64 },
      { name: 'Museum tickets', amount: 120 }
    ];
    function render() {
      const total = items.reduce((s, i) => s + i.amount, 0);
      document.getElementById('total').textContent = '$' + total.toFixed(2);
      document.getElementById('each').textContent = '$' + (total / 3).toFixed(2);
      document.getElementById('list').innerHTML = items.map(i =>
        '<div class="row"><span>' + i.name + '</span><span class="num">$' + i.amount.toFixed(2) + '</span></div>'
      ).join('');
    }
    function addExpense(e) {
      e.preventDefault();
      const name = document.getElementById('item').value.trim();
      const amount = Number(document.getElementById('cost').value);
      if (!name || !amount) return;
      items.unshift({ name, amount });
      document.getElementById('item').value = '';
      document.getElementById('cost').value = '';
      render();
    }
    render();
  </script>
</body>
</html>`;

const DEFAULT_DATA: ServerStoreData = {
  tickets: [
    {
      id: 'tkt_seed_1',
      reference: 'SUP-1042',
      customerName: 'Lina Mansour',
      customerEmail: 'lina@example.com',
      category: 'publishing',
      priority: 'normal',
      subject: 'Sharing mobile app preview with clients',
      message: 'Confirmed that publishing creates a live /p/ link that opens directly on mobile browsers.',
      status: 'resolved',
      createdAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
      updatedAt: new Date(Date.now() - 3600_000).toISOString(),
    },
  ],
  published: [
    {
      slug: 'pulsesplit-mobile',
      projectId: 'seed_pulsesplit',
      name: 'PulseSplit Expense App',
      target: 'mobile',
      html: SEED_MOBILE_APP_HTML,
      publishedAt: new Date(Date.now() - 7200_000).toISOString(),
      views: 18,
      creatorName: 'Nadia Karim',
      creatorEmail: 'nadia@example.com',
      priceCents: 1200,
      summary: 'Interactive group expense splitter mobile app with live per-person math.',
      salesCount: 2,
      grossRevenueCents: 2400,
      creatorEarningsCents: 2040,
      platformFeesCents: 360,
      avgRating: 5,
      reviewsCount: 1,
    },
  ],
  projects: [],
  transactions: [
    {
      id: 'tx_seed_1',
      reference: 'PAY-1001',
      slug: 'pulsesplit-mobile',
      appName: 'PulseSplit Expense App',
      creatorName: 'Nadia Karim',
      creatorEmail: 'nadia@example.com',
      buyerName: 'Tariq Sami',
      buyerEmail: 'tariq@example.com',
      grossCents: 1200,
      creatorShareCents: 1020,
      platformFeeCents: 180,
      platformFeePercent: 15,
      mode: 'test',
      unlockToken: 'tok_seed_pulsesplit_1',
      createdAt: new Date(Date.now() - 5400_000).toISOString(),
    },
    {
      id: 'tx_seed_2',
      reference: 'PAY-1002',
      slug: 'pulsesplit-mobile',
      appName: 'PulseSplit Expense App',
      creatorName: 'Nadia Karim',
      creatorEmail: 'nadia@example.com',
      buyerName: 'Maya Haddad',
      buyerEmail: 'maya@example.com',
      grossCents: 1200,
      creatorShareCents: 1020,
      platformFeeCents: 180,
      platformFeePercent: 15,
      mode: 'test',
      unlockToken: 'tok_seed_pulsesplit_2',
      createdAt: new Date(Date.now() - 2700_000).toISOString(),
    },
  ],
  payouts: [],
  walletCards: [],
  reviews: [
    {
      id: 'rev_seed_1',
      slug: 'pulsesplit-mobile',
      reviewerName: 'Tariq Sami',
      rating: 5,
      comment: 'Fast, accurate group trip calculations right on mobile.',
      verifiedBuyer: true,
      createdAt: new Date(Date.now() - 4800_000).toISOString(),
    },
  ],
  notifications: [],
  notificationPrefs: {},
  platform: {
    feePercent: 15,
    ownerEmail: 'yassinhelal2001@gmail.com',
    adminPasscodeHash: null,
  },
};

function ensureStorePathSafe(): string {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  return STORE_PATH;
}

export function readServerStore(): ServerStoreData {
  try {
    const file = ensureStorePathSafe();
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(DEFAULT_DATA, null, 2), 'utf-8');
      return structuredClone(DEFAULT_DATA);
    }
    const raw = fs.readFileSync(file, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ServerStoreData>;
    const reviews = Array.isArray(parsed.reviews)
      ? parsed.reviews
      : structuredClone(DEFAULT_DATA.reviews);

    const published = Array.isArray(parsed.published)
      ? parsed.published.map((item) => {
          const itemReviews = reviews.filter((r) => r.slug === item.slug);
          const avgRating =
            itemReviews.length > 0
              ? Number(
                  (
                    itemReviews.reduce((sum, r) => sum + r.rating, 0) /
                    itemReviews.length
                  ).toFixed(1),
                )
              : Number.isFinite(item.avgRating)
                ? item.avgRating
                : 0;
          return {
            ...item,
            creatorName: item.creatorName || 'Creator',
            creatorEmail: item.creatorEmail || 'creator@example.com',
            priceCents: Number.isFinite(item.priceCents) ? item.priceCents : 0,
            summary: item.summary || '',
            salesCount: Number.isFinite(item.salesCount) ? item.salesCount : 0,
            grossRevenueCents: Number.isFinite(item.grossRevenueCents) ? item.grossRevenueCents : 0,
            creatorEarningsCents: Number.isFinite(item.creatorEarningsCents) ? item.creatorEarningsCents : 0,
            platformFeesCents: Number.isFinite(item.platformFeesCents) ? item.platformFeesCents : 0,
            avgRating,
            reviewsCount: itemReviews.length > 0 ? itemReviews.length : item.reviewsCount || 0,
          };
        })
      : DEFAULT_DATA.published;

    if (!Array.isArray(parsed.transactions) && !published.some((p) => p.slug === 'pulsesplit-mobile')) {
      published.push(structuredClone(DEFAULT_DATA.published[0]));
    }

    return {
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : DEFAULT_DATA.tickets,
      published,
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : DEFAULT_DATA.transactions,
      payouts: Array.isArray(parsed.payouts) ? parsed.payouts : [],
      walletCards: Array.isArray(parsed.walletCards) ? parsed.walletCards : [],
      reviews,
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      notificationPrefs:
        parsed.notificationPrefs && typeof parsed.notificationPrefs === 'object'
          ? parsed.notificationPrefs
          : {},
      platform: parsed.platform && typeof parsed.platform.feePercent === 'number'
        ? {
            feePercent: parsed.platform.feePercent,
            ownerEmail: parsed.platform.ownerEmail || DEFAULT_DATA.platform.ownerEmail,
            adminPasscodeHash: parsed.platform.adminPasscodeHash ?? null,
          }
        : { ...DEFAULT_DATA.platform },
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

export function writeServerStore(data: ServerStoreData): void {
  const file = ensureStorePathSafe();
  const tmpFile = path.resolve(DATA_DIR, `studio-store.${process.pid}.tmp`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp store path');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, file);
}
