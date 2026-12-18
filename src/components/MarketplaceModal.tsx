import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  Lock,
  Search,
  Settings,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppTarget,
  PayoutRequest,
  PublishedApp,
  SaleTransaction,
} from '../types/studio';
import {
  calculateRevenueSplit,
  formatCents,
  parseUsdToCents,
  validateCheckoutInput,
  validatePayoutInput,
} from '../utils/monetizationLogic';
import { formatRelativeTime } from '../utils/studioLogic';

interface MarketplaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPublished: () => void;
  onOpenWallet?: (email?: string) => void;
}

interface MarketplaceTotals {
  totalApps: number;
  paidApps: number;
  totalSales: number;
  grossVolumeCents: number;
  creatorEarningsCents: number;
  platformRevenueCents: number;
}

interface CreatorBalance {
  creatorName: string;
  creatorEmail: string;
  earnedCents: number;
  paidOutCents: number;
  availableCents: number;
}

interface PlatformStatus {
  feePercent: number;
  hasAdminConfigured: boolean;
  needsFirstRunClaim: boolean;
  authenticated: boolean;
}

export function MarketplaceModal({
  isOpen,
  onClose,
  onOpenPublished,
  onOpenWallet,
}: MarketplaceModalProps) {
  const [activeTab, setActiveTab] = useState<'marketplace' | 'revenue'>('marketplace');

  // Marketplace data
  const [apps, setApps] = useState<PublishedApp[]>([]);
  const [totals, setTotals] = useState<MarketplaceTotals>({
    totalApps: 0,
    paidApps: 0,
    totalSales: 0,
    grossVolumeCents: 0,
    creatorEarningsCents: 0,
    platformRevenueCents: 0,
  });
  const [feePercent, setFeePercent] = useState(15);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [loading, setLoading] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState<AppTarget | 'all'>('all');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Checkout state
  const [checkoutSlug, setCheckoutSlug] = useState<string | null>(null);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [unlockedPurchase, setUnlockedPurchase] = useState<{
    slug: string;
    reference: string;
    accessUrl: string;
  } | null>(null);

  // Revenue, payouts & owner settings
  const [transactions, setTransactions] = useState<SaleTransaction[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [creators, setCreators] = useState<CreatorBalance[]>([]);

  const [payoutEmail, setPayoutEmail] = useState('');
  const [payoutUsd, setPayoutUsd] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('');
  const [payoutSubmitting, setPayoutSubmitting] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [payoutSuccess, setPayoutSuccess] = useState<string | null>(null);

  // Platform Owner Auth (in-memory only — never stored in localStorage)
  const [platformStatus, setPlatformStatus] = useState<PlatformStatus>({
    feePercent: 15,
    hasAdminConfigured: false,
    needsFirstRunClaim: true,
    authenticated: false,
  });
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [feeInput, setFeeInput] = useState('15');
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [ownerMessage, setOwnerMessage] = useState<string | null>(null);
  const [ownerError, setOwnerError] = useState<string | null>(null);

  const loadAllData = useCallback(async (tokenOverride?: string | null) => {
    setLoading(true);
    try {
      const tokenToUse = tokenOverride === undefined ? adminToken : tokenOverride;
      const [mktRes, revRes, statusRes] = await Promise.all([
        fetch('/api/marketplace'),
        fetch('/api/revenue'),
        fetch('/api/platform/status', {
          headers: tokenToUse ? { Authorization: `Bearer ${tokenToUse}` } : undefined,
        }),
      ]);

      if (mktRes.ok) {
        const mktData = (await mktRes.json()) as {
          apps?: PublishedApp[];
          totals?: MarketplaceTotals;
          platformFeePercent?: number;
          stripeConfigured?: boolean;
        };
        if (Array.isArray(mktData.apps)) setApps(mktData.apps);
        if (mktData.totals) setTotals(mktData.totals);
        if (typeof mktData.platformFeePercent === 'number') {
          setFeePercent(mktData.platformFeePercent);
          setFeeInput(String(mktData.platformFeePercent));
        }
        setStripeConfigured(Boolean(mktData.stripeConfigured));
      }

      if (revRes.ok) {
        const revData = (await revRes.json()) as {
          transactions?: SaleTransaction[];
          payouts?: PayoutRequest[];
          creators?: CreatorBalance[];
          totals?: MarketplaceTotals;
        };
        if (Array.isArray(revData.transactions)) setTransactions(revData.transactions);
        if (Array.isArray(revData.payouts)) setPayouts(revData.payouts);
        if (Array.isArray(revData.creators)) {
          setCreators(revData.creators);
          if (revData.creators.length > 0 && !payoutEmail) {
            setPayoutEmail(revData.creators[0].creatorEmail);
            if (revData.creators[0].availableCents >= 100) {
              setPayoutUsd((revData.creators[0].availableCents / 100).toFixed(2));
            }
          }
        }
        if (revData.totals) setTotals(revData.totals);
      }

      if (statusRes.ok) {
        const statusData = (await statusRes.json()) as PlatformStatus;
        setPlatformStatus(statusData);
      }
    } catch {
      // Preserve current state on transient network failure
    } finally {
      setLoading(false);
    }
  }, [adminToken, payoutEmail]);

  useEffect(() => {
    if (isOpen) {
      setCheckoutError(null);
      setPayoutError(null);
      setPayoutSuccess(null);
      setOwnerError(null);
      setOwnerMessage(null);
      void loadAllData();
    }
  }, [isOpen, loadAllData]);

  if (!isOpen) {
    return null;
  }

  const filteredApps = apps.filter((item) => {
    if (targetFilter !== 'all' && item.target !== targetFilter) return false;
    if (priceFilter === 'free' && item.priceCents > 0) return false;
    if (priceFilter === 'paid' && item.priceCents <= 0) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.creatorName.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.slug.toLowerCase().includes(q)
    );
  });

  const handleCopyLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${slug}`);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 1800);
    } catch {
      setCopiedSlug(null);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent, appItem: PublishedApp) => {
    e.preventDefault();
    const check = validateCheckoutInput(buyerName, buyerEmail);
    if (!check.valid) {
      setCheckoutError(check.error ?? 'Enter buyer name and email.');
      return;
    }

    setCheckoutError(null);
    setCheckingOut(true);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: appItem.slug,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
        }),
      });

      const data = (await res.json()) as {
        checkoutUrl?: string;
        accessUrl?: string;
        transaction?: SaleTransaction;
        error?: string;
      };

      if (!res.ok) {
        setCheckoutError(data.error || 'Checkout failed.');
        return;
      }

      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }

      if (data.accessUrl) {
        setUnlockedPurchase({
          slug: appItem.slug,
          reference: data.transaction?.reference ?? 'PAID',
          accessUrl: data.accessUrl,
        });
        setCheckoutSlug(null);
        await loadAllData();
      }
    } catch {
      setCheckoutError('Unable to reach payment server.');
    } finally {
      setCheckingOut(false);
    }
  };

  const selectedCreator = creators.find(
    (c) => c.creatorEmail.toLowerCase() === payoutEmail.trim().toLowerCase(),
  );
  const availableForEmailCents = selectedCreator?.availableCents ?? 0;

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseUsdToCents(payoutUsd);
    const check = validatePayoutInput({
      creatorEmail: payoutEmail,
      payoutMethod,
      amountCents,
      availableCents: availableForEmailCents,
    });
    if (!check.valid) {
      setPayoutError(check.error ?? 'Check your payout details.');
      return;
    }

    setPayoutError(null);
    setPayoutSuccess(null);
    setPayoutSubmitting(true);
    try {
      const res = await fetch('/api/payouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creatorEmail: payoutEmail.trim(),
          payoutMethod: payoutMethod.trim(),
          amountCents,
        }),
      });
      const data = (await res.json()) as { payout?: PayoutRequest; error?: string };
      if (!res.ok || !data.payout) {
        setPayoutError(data.error || 'Unable to submit payout request.');
        return;
      }
      setPayoutSuccess(
        `Payout request ${data.payout.reference} recorded for ${formatCents(data.payout.amountCents)}.`,
      );
      setPayoutMethod('');
      await loadAllData();
    } catch {
      setPayoutError('Unable to reach payout service.');
    } finally {
      setPayoutSubmitting(false);
    }
  };

  const handleOwnerAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerError(null);
    setOwnerMessage(null);
    setOwnerBusy(true);
    try {
      const endpoint = platformStatus.needsFirstRunClaim
        ? '/api/platform/claim-admin'
        : '/api/platform/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = (await res.json()) as {
        token?: string;
        feePercent?: number;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setOwnerError(data.error || 'Owner authentication failed.');
        return;
      }
      setAdminToken(data.token);
      setPasscodeInput('');
      setOwnerMessage('Owner session active for this tab.');
      await loadAllData(data.token);
    } catch {
      setOwnerError('Unable to reach owner authentication endpoint.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleUpdatePlatformFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setOwnerError(null);
    setOwnerMessage(null);
    setOwnerBusy(true);
    try {
      const res = await fetch('/api/platform/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ feePercent: Number(feeInput) }),
      });
      const data = (await res.json()) as { feePercent?: number; error?: string };
      if (!res.ok || typeof data.feePercent !== 'number') {
        setOwnerError(data.error || 'Failed to update fee setting.');
        return;
      }
      setFeePercent(data.feePercent);
      setOwnerMessage(`Platform fee updated to ${data.feePercent}% (${100 - data.feePercent}% to creators).`);
      await loadAllData(adminToken);
    } catch {
      setOwnerError('Unable to save platform fee.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const creatorSharePct = 100 - feePercent;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="marketplace-heading"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-lg">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="marketplace-heading" className="font-display text-lg font-bold text-slate-900">
              Marketplace &amp; Revenue
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Publish apps for everyone, collect buyer payments, and split revenue {creatorSharePct}% creator / {feePercent}% owner
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Marketplace sections"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'marketplace'}
                onClick={() => setActiveTab('marketplace')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'marketplace'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Marketplace ({apps.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'revenue'}
                onClick={() => setActiveTab('revenue')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'revenue'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Revenue &amp; Payouts
              </button>
            </div>

            {onOpenWallet && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWallet();
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                Wallet &amp; Cards
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPublished();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              Publish App
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close marketplace"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 bg-slate-50/50 flex-1">
          {activeTab === 'marketplace' ? (
            <>
              {/* Unlocked Purchase Banner */}
              {unlockedPurchase && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-950"
                >
                  <div>
                    <div className="font-semibold">
                      App unlocked · Receipt {unlockedPurchase.reference}
                    </div>
                    <div className="text-emerald-800 mt-0.5">
                      Your access token is verified. Open the full live app below or bookmark the link.
                    </div>
                  </div>
                  <a
                    href={unlockedPurchase.accessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                  >
                    Open Unlocked App
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              )}

              {/* Search & Filter Row */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search marketplace apps"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search apps, creators, or topics..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="group"
                    aria-label="Filter by app type"
                    className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 rounded-lg"
                  >
                    {(['all', 'web', 'mobile'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={targetFilter === t}
                        onClick={() => setTargetFilter(t)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md capitalize transition-colors ${
                          targetFilter === t
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t === 'all' ? 'All Apps' : t === 'web' ? 'Web' : 'Mobile'}
                      </button>
                    ))}
                  </div>

                  <div
                    role="group"
                    aria-label="Filter by price"
                    className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 rounded-lg"
                  >
                    {(['all', 'free', 'paid'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={priceFilter === p}
                        onClick={() => setPriceFilter(p)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md capitalize transition-colors ${
                          priceFilter === p
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {p === 'all' ? 'All Prices' : p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Unboxed Metadata Bar */}
              <div className="text-xs text-slate-500 tabular-nums flex flex-wrap items-center gap-2">
                <span>{filteredApps.length} listed</span>
                <span aria-hidden="true">·</span>
                <span>
                  {totals.paidApps} paid {totals.paidApps === 1 ? 'release' : 'releases'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {totals.totalSales} total {totals.totalSales === 1 ? 'purchase' : 'purchases'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {stripeConfigured
                    ? 'Stripe live checkout enabled'
                    : 'Instant test checkout active (add STRIPE_SECRET_KEY in Secrets for live cards)'}
                </span>
              </div>

              {loading && apps.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">Loading marketplace...</p>
              ) : filteredApps.length === 0 ? (
                <div className="border border-slate-200 rounded-xl bg-white p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-900">
                    No matching apps found
                  </p>
                  <p className="text-xs text-slate-500">
                    Try clearing your filters or publish a new web or mobile app from the studio.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredApps.map((appItem) => {
                    const isPaid = appItem.priceCents > 0;
                    const split = calculateRevenueSplit(appItem.priceCents, feePercent);
                    const isCheckoutOpen = checkoutSlug === appItem.slug;

                    return (
                      <article
                        key={appItem.slug}
                        className="border border-slate-200 rounded-xl bg-white p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                              {appItem.name}
                            </h3>
                            <span
                              className={`font-display text-sm font-bold tabular-nums shrink-0 ${
                                isPaid ? 'text-slate-900' : 'text-emerald-700'
                              }`}
                            >
                              {isPaid ? formatCents(appItem.priceCents) : 'Free'}
                            </span>
                          </div>

                          <div className="text-xs text-slate-500 tabular-nums">
                            {appItem.target === 'mobile' ? 'Mobile App' : 'Web App'} · by {appItem.creatorName} · {appItem.salesCount} {appItem.salesCount === 1 ? 'sale' : 'sales'} · {appItem.views} {appItem.views === 1 ? 'view' : 'views'} · {formatRelativeTime(appItem.publishedAt)}
                          </div>

                          <p className="text-xs text-slate-600 leading-relaxed">
                            {appItem.summary}
                          </p>
                        </div>

                        {isCheckoutOpen && isPaid ? (
                          <form
                            onSubmit={(e) => void handleCheckoutSubmit(e, appItem)}
                            className="border border-slate-200 rounded-lg bg-slate-50 p-3 space-y-2.5"
                          >
                            <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                              <span>
                                Split: {formatCents(split.creatorShareCents)} creator · {formatCents(split.platformFeeCents)} owner
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setCheckoutSlug(null);
                                  setCheckoutError(null);
                                }}
                                className="text-slate-500 hover:text-slate-900 font-medium"
                              >
                                Cancel
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                aria-label="Buyer name"
                                value={buyerName}
                                onChange={(e) => setBuyerName(e.target.value)}
                                placeholder="Your name"
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
                              />
                              <input
                                type="email"
                                aria-label="Buyer email"
                                value={buyerEmail}
                                onChange={(e) => setBuyerEmail(e.target.value)}
                                placeholder="you@example.com"
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
                              />
                            </div>

                            {checkoutError && (
                              <p role="alert" className="text-[11px] text-red-700">
                                {checkoutError}
                              </p>
                            )}

                            <button
                              type="submit"
                              disabled={checkingOut}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-md transition-colors"
                            >
                              <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                              {checkingOut
                                ? 'Processing...'
                                : stripeConfigured
                                  ? `Pay ${formatCents(appItem.priceCents)} with Stripe`
                                  : `Complete Test Checkout (${formatCents(appItem.priceCents)})`}
                            </button>
                          </form>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                            <div className="flex items-center gap-2">
                              {isPaid ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCheckoutSlug(appItem.slug);
                                    setCheckoutError(null);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                                >
                                  <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                                  Unlock {formatCents(appItem.priceCents)}
                                </button>
                              ) : (
                                <a
                                  href={`/${appItem.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                                >
                                  Open Free App
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                </a>
                              )}

                              {isPaid && (
                                <a
                                  href={`/${appItem.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                                >
                                  Paywall Link
                                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                </a>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => void handleCopyLink(appItem.slug)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
                            >
                              {copiedSlug === appItem.slug ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  Copy Link
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* Revenue & Payouts Tab */
            <div className="space-y-5">
              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                <div className="border border-slate-200 rounded-xl bg-white p-4">
                  <div className="text-xs text-slate-500">Gross Volume</div>
                  <div className="font-display text-xl font-bold text-slate-900 mt-1">
                    {formatCents(totals.grossVolumeCents)}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-xl bg-white p-4">
                  <div className="text-xs text-slate-500">
                    Creator Earnings ({creatorSharePct}%)
                  </div>
                  <div className="font-display text-xl font-bold text-emerald-700 mt-1">
                    {formatCents(totals.creatorEarningsCents)}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-xl bg-white p-4">
                  <div className="text-xs text-slate-500">
                    Platform Owner Revenue ({feePercent}%)
                  </div>
                  <div className="font-display text-xl font-bold text-blue-700 mt-1">
                    {formatCents(totals.platformRevenueCents)}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-xl bg-white p-4">
                  <div className="text-xs text-slate-500">Live Apps &amp; Sales</div>
                  <div className="font-display text-xl font-bold text-slate-900 mt-1">
                    {totals.totalApps} · {totals.totalSales} sales
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
                {/* Left 2 cols: Transactions & Payout History */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Transaction Ledger ({transactions.length})
                      </h3>
                      <span className="text-xs text-slate-500">
                        Automatic split on every purchase
                      </span>
                    </div>

                    {transactions.length === 0 ? (
                      <p className="p-6 text-xs text-slate-500 text-center">
                        No transactions recorded yet. Unlock any paid app in the Marketplace to record a sale.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs tabular-nums">
                          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="px-4 py-2.5 font-medium">Ref</th>
                              <th className="px-4 py-2.5 font-medium">App</th>
                              <th className="px-4 py-2.5 font-medium">Buyer</th>
                              <th className="px-4 py-2.5 font-medium">Gross</th>
                              <th className="px-4 py-2.5 font-medium">Creator</th>
                              <th className="px-4 py-2.5 font-medium">Owner Fee</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {transactions.map((tx) => (
                              <tr key={tx.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                                  {tx.reference}
                                </td>
                                <td className="px-4 py-2.5 font-medium text-slate-900">
                                  {tx.appName}
                                </td>
                                <td className="px-4 py-2.5 text-slate-600">
                                  {tx.buyerName}
                                </td>
                                <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                                  {formatCents(tx.grossCents)}
                                </td>
                                <td className="px-4 py-2.5 font-medium text-emerald-700 whitespace-nowrap">
                                  {formatCents(tx.creatorShareCents)}
                                </td>
                                <td className="px-4 py-2.5 font-medium text-blue-700 whitespace-nowrap">
                                  {formatCents(tx.platformFeeCents)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Payout History */}
                  <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Creator Payout Requests ({payouts.length})
                      </h3>
                    </div>
                    {payouts.length === 0 ? (
                      <p className="p-5 text-xs text-slate-500 text-center">
                        No payout requests yet. Creators can request withdrawals on the right once sales accrue.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {payouts.map((po) => (
                          <li
                            key={po.id}
                            className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                          >
                            <div>
                              <span className="font-mono font-semibold text-slate-900">
                                {po.reference}
                              </span>
                              <span className="text-slate-600">
                                {' · '}
                                {po.creatorName} ({po.creatorEmail}) · {po.payoutMethod}
                              </span>
                            </div>
                            <div className="font-semibold text-slate-900">
                              {formatCents(po.amountCents)} ·{' '}
                              <span className="text-amber-700 capitalize">{po.status}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Right col: Payout Request + Owner Fee Settings */}
                <div className="space-y-4">
                  {/* Creator Payout Form */}
                  <form
                    onSubmit={(e) => void handleRequestPayout(e)}
                    className="border border-slate-200 rounded-xl bg-white p-4 space-y-3"
                  >
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Creator Payout Request
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        Available for selected creator: {formatCents(availableForEmailCents)}
                      </p>
                    </div>

                    {creators.length > 0 && (
                      <div>
                        <label htmlFor="payout-creator-select" className="block text-xs font-medium text-slate-700 mb-1">
                          Select Creator Balance
                        </label>
                        <select
                          id="payout-creator-select"
                          value={
                            creators.some(
                              (c) => c.creatorEmail.toLowerCase() === payoutEmail.toLowerCase(),
                            )
                              ? payoutEmail
                              : ''
                          }
                          onChange={(e) => {
                            const email = e.target.value;
                            setPayoutEmail(email);
                            const found = creators.find((c) => c.creatorEmail === email);
                            if (found) {
                              setPayoutUsd((found.availableCents / 100).toFixed(2));
                            }
                          }}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                        >
                          <option value="">Choose creator or type below</option>
                          {creators.map((c) => (
                            <option key={c.creatorEmail} value={c.creatorEmail}>
                              {c.creatorName} ({formatCents(c.availableCents)} available)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label htmlFor="payout-email" className="block text-xs font-medium text-slate-700 mb-1">
                        Creator Email
                      </label>
                      <input
                        id="payout-email"
                        type="email"
                        aria-label="Payout creator email"
                        value={payoutEmail}
                        onChange={(e) => setPayoutEmail(e.target.value)}
                        placeholder="creator@example.com"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="payout-amount" className="block text-xs font-medium text-slate-700 mb-1">
                        Amount (USD)
                      </label>
                      <input
                        id="payout-amount"
                        type="number"
                        min={1}
                        step="0.01"
                        aria-label="Payout amount USD"
                        value={payoutUsd}
                        onChange={(e) => setPayoutUsd(e.target.value)}
                        placeholder="10.00"
                        className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="payout-method" className="block text-xs font-medium text-slate-700 mb-1">
                        Payout Destination
                      </label>
                      <input
                        id="payout-method"
                        type="text"
                        aria-label="Payout method"
                        value={payoutMethod}
                        onChange={(e) => setPayoutMethod(e.target.value)}
                        placeholder="PayPal / Bank IBAN / Wise"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    {payoutError && (
                      <div role="alert" className="flex items-start gap-1.5 text-xs text-red-700">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{payoutError}</span>
                      </div>
                    )}

                    {payoutSuccess && (
                      <div role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        {payoutSuccess}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={payoutSubmitting}
                      className="w-full px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-lg transition-colors"
                    >
                      {payoutSubmitting ? 'Submitting...' : 'Request Payout'}
                    </button>
                  </form>

                  {/* Platform Owner Fee Settings */}
                  <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                        <Settings className="w-4 h-4 text-slate-600" aria-hidden="true" />
                        Platform Owner Settings
                      </h3>
                      <span className="text-xs font-mono tabular-nums text-slate-600">
                        Fee: {feePercent}%
                      </span>
                    </div>

                    {!adminToken ? (
                      <form onSubmit={(e) => void handleOwnerAuth(e)} className="space-y-2.5">
                        <p className="text-xs text-slate-500">
                          {platformStatus.needsFirstRunClaim
                            ? 'Set your platform owner passcode once to control the marketplace commission rate.'
                            : 'Sign in with your owner passcode to adjust the platform revenue fee.'}
                        </p>
                        <div className="relative">
                          <Lock
                            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"
                            aria-hidden="true"
                          />
                          <input
                            type="password"
                            aria-label="Owner passcode"
                            value={passcodeInput}
                            onChange={(e) => setPasscodeInput(e.target.value)}
                            placeholder={
                              platformStatus.needsFirstRunClaim
                                ? 'Create passcode (6+ chars)'
                                : 'Enter owner passcode'
                            }
                            className="w-full pl-8 pr-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={ownerBusy}
                          className="w-full px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-lg whitespace-nowrap"
                        >
                          {platformStatus.needsFirstRunClaim ? 'Claim Owner Access' : 'Sign In as Owner'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={(e) => void handleUpdatePlatformFee(e)} className="space-y-2.5">
                        <label htmlFor="owner-fee-percent" className="block text-xs font-medium text-slate-700">
                          Platform Commission % (1–50%)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="owner-fee-percent"
                            type="number"
                            min={1}
                            max={50}
                            aria-label="Platform commission percentage"
                            value={feeInput}
                            onChange={(e) => setFeeInput(e.target.value)}
                            className="w-24 px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                          />
                          <button
                            type="submit"
                            disabled={ownerBusy}
                            className="px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-lg whitespace-nowrap"
                          >
                            Save Split
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdminToken(null);
                              setOwnerMessage(null);
                            }}
                            className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            Lock
                          </button>
                        </div>
                      </form>
                    )}

                    {ownerError && (
                      <p role="alert" className="text-xs text-red-700">
                        {ownerError}
                      </p>
                    )}
                    {ownerMessage && (
                      <p role="status" className="text-xs text-emerald-700">
                        {ownerMessage}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
