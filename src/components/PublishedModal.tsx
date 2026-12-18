import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Globe,
  ShieldCheck,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import type { PublishedApp, StudioProject } from '../types/studio';
import type { SiteLang } from './WebsiteHome';
import {
  calculateRevenueSplit,
  formatCents,
  parseUsdToCents,
  validatePublishInput,
} from '../utils/monetizationLogic';
import { formatRelativeTime } from '../utils/studioLogic';
import { sanitizeSlug } from '../utils/supportLogic';

interface PublishedModalProps {
  isOpen: boolean;
  activeProject: StudioProject;
  lang: SiteLang;
  onClose: () => void;
  onOpenMarketplace?: () => void;
  onOpenWallet?: () => void;
}

export function PublishedModal({
  isOpen,
  activeProject,
  lang,
  onClose,
  onOpenMarketplace,
  onOpenWallet,
}: PublishedModalProps) {
  const isAr = lang === 'ar';
  const [siteName, setSiteName] = useState(activeProject.name);
  const [slug, setSlug] = useState(() => sanitizeSlug(activeProject.name));
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [creatorName, setCreatorName] = useState('');
  const [creatorEmail, setCreatorEmail] = useState('');
  const [summary, setSummary] = useState(activeProject.description || '');
  const [pricingMode, setPricingMode] = useState<'free' | 'paid'>('free');
  const [priceUsd, setPriceUsd] = useState('15');
  const [platformFeePercent, setPlatformFeePercent] = useState(15);

  const [publishedList, setPublishedList] = useState<PublishedApp[]>([]);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justPublished, setJustPublished] = useState<{
    url: string;
    priceCents: number;
    slug: string;
  } | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSiteName(activeProject.name);
      setSlug(sanitizeSlug(activeProject.name));
      setSlugManuallyEdited(false);
      setSummary(activeProject.description || '');
      setError(null);
      setJustPublished(null);
      setLoading(true);
      fetch('/api/published')
        .then((res) => res.json())
        .then((data: { published?: PublishedApp[]; platformFeePercent?: number }) => {
          if (Array.isArray(data.published)) {
            setPublishedList(data.published);
          }
          if (typeof data.platformFeePercent === 'number') {
            setPlatformFeePercent(data.platformFeePercent);
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }
  }, [isOpen, activeProject.name, activeProject.description]);

  if (!isOpen) {
    return null;
  }

  const canPublishActive = activeProject.html.trim().length > 20;
  const effectivePriceCents =
    pricingMode === 'free' ? 0 : parseUsdToCents(priceUsd);
  const split = calculateRevenueSplit(effectivePriceCents, platformFeePercent);
  const creatorPercent = 100 - split.platformFeePercent;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedName = siteName.trim() || activeProject.name;
    const resolvedSlug = slugManuallyEdited ? slug : sanitizeSlug(resolvedName);
    const clientCheck = validatePublishInput({
      name: resolvedName,
      creatorName,
      creatorEmail,
      priceCents: effectivePriceCents,
      html: activeProject.html,
    });
    if (!clientCheck.valid) {
      setError(clientCheck.error ?? 'Check your publish details and try again.');
      return;
    }

    setError(null);
    setPublishing(true);
    try {
      const res = await fetch('/api/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: activeProject.id,
          name: resolvedName,
          target: activeProject.target,
          html: activeProject.html,
          slug: resolvedSlug,
          creatorName: creatorName.trim(),
          creatorEmail: creatorEmail.trim(),
          priceCents: effectivePriceCents,
          summary: summary.trim(),
        }),
      });

      const data = (await res.json()) as {
        published?: PublishedApp;
        url?: string;
        error?: string;
      };

      if (!res.ok || !data.published || !data.url) {
        setError(data.error || 'Failed to publish app.');
        return;
      }

      const fullUrl = `${window.location.origin}${data.url}`;
      setSlug(data.published.slug);
      setJustPublished({
        url: fullUrl,
        priceCents: data.published.priceCents,
        slug: data.published.slug,
      });
      setPublishedList((prev) => {
        const filtered = prev.filter((item) => item.slug !== data.published!.slug);
        return [data.published!, ...filtered];
      });
    } catch {
      setError('Unable to reach server to publish app.');
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyUrl = async (targetSlug: string) => {
    const url = `${window.location.origin}/${targetSlug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(targetSlug);
      window.setTimeout(() => setCopiedSlug(null), 1800);
    } catch {
      setCopiedSlug(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-heading"
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="publish-heading" className="font-display text-lg font-bold text-slate-900">
              {isAr ? 'نشر الويب والتطبيق — مجاناً بدون بطاقة' : 'Publish Website & App — Free Without Card'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAr
                ? `انشر رابطاً عاماً فورياً مجاناً بدون بطاقة، أو حدد سعراً واربح ${creatorPercent}% عبر محفظتك`
                : `Publish to a live link immediately with zero card required, or price it to earn ${creatorPercent}% into your Wallet`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onOpenWallet && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWallet();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                {isAr ? 'المحفظة' : 'Wallet'}
              </button>
            )}
            {onOpenMarketplace && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMarketplace();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Store className="w-3.5 h-3.5" aria-hidden="true" />
                {isAr ? 'المتجر' : 'Marketplace'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close publish dialog"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 flex items-center gap-2 text-xs text-emerald-950">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              {isAr
                ? 'النشر والاستضافة متاح حالياً مجاناً بدون بطاقة — ويُنشأ رابط مباشر باسم الموقع الذي تصمّمه تلقائياً.'
                : 'Publishing is 100% free with no card required — your site automatically gets a clean link named after it.'}
            </span>
          </div>

          <form onSubmit={handlePublish} className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                {isAr ? `نشر "${siteName || activeProject.name}"` : `Release "${siteName || activeProject.name}"`}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                {activeProject.target === 'mobile' ? 'Mobile App' : 'Web App'} · {pricingMode === 'free' ? (isAr ? 'مجاني بدون بطاقة' : 'Free · No Card') : `Split ${creatorPercent}% / ${split.platformFeePercent}%`}
              </span>
            </div>

            <div>
              <label htmlFor="publish-site-name" className="block text-xs font-medium text-slate-700 mb-1">
                {isAr ? 'اسم الموقع (يصبح جزءاً من الرابط تلقائياً)' : 'Website Name (used automatically in the link)'}
              </label>
              <input
                id="publish-site-name"
                type="text"
                aria-label="Website name"
                value={siteName}
                onChange={(e) => {
                  const next = e.target.value;
                  setSiteName(next);
                  if (!slugManuallyEdited) {
                    setSlug(sanitizeSlug(next));
                  }
                }}
                placeholder={isAr ? 'مثال: متجر العطور أو Coffee House' : 'e.g. Coffee House'}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="publish-creator-name" className="block text-xs font-medium text-slate-700 mb-1">
                  {isAr
                    ? `اسم المنشئ ${pricingMode === 'free' ? '(اختياري)' : ''}`
                    : `Creator Name ${pricingMode === 'free' ? '(Optional)' : ''}`}
                </label>
                <input
                  id="publish-creator-name"
                  type="text"
                  aria-label="Creator name"
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="Layla Mansoor"
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label htmlFor="publish-creator-email" className="block text-xs font-medium text-slate-700 mb-1">
                  {isAr
                    ? `بريد المحفظة للأرباح ${pricingMode === 'free' ? '(اختياري)' : ''}`
                    : `Wallet Email ${pricingMode === 'free' ? '(Optional)' : ''}`}
                </label>
                <input
                  id="publish-creator-email"
                  type="email"
                  dir="ltr"
                  aria-label="Creator email"
                  value={creatorEmail}
                  onChange={(e) => setCreatorEmail(e.target.value)}
                  placeholder="creator@example.com"
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="publish-summary" className="block text-xs font-medium text-slate-700 mb-1">
                Marketplace Summary
              </label>
              <input
                id="publish-summary"
                type="text"
                dir="auto"
                aria-label="App summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="One-line pitch shown to buyers on the paywall & marketplace"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1">
                  Pricing Model
                </span>
                <div
                  role="group"
                  aria-label="App pricing mode"
                  className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg"
                >
                  <button
                    type="button"
                    aria-pressed={pricingMode === 'free'}
                    onClick={() => setPricingMode('free')}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      pricingMode === 'free'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isAr ? 'مجاني بدون بطاقة' : 'Free · No Card'}
                  </button>
                  <button
                    type="button"
                    aria-pressed={pricingMode === 'paid'}
                    onClick={() => setPricingMode('paid')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      pricingMode === 'paid'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isAr ? 'بيع مدفوع' : 'Paid Access'}
                  </button>
                </div>
              </div>

              {pricingMode === 'paid' ? (
                <div>
                  <label htmlFor="publish-price-usd" className="block text-xs font-medium text-slate-700 mb-1">
                    {isAr ? 'السعر بالدولار ($1–$999)' : 'Price (USD, $1–$999)'}
                  </label>
                  <div className="flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                    <span className="px-3 py-2 text-xs font-semibold text-slate-500 bg-slate-50 border-r border-slate-200">
                      $
                    </span>
                    <input
                      id="publish-price-usd"
                      type="number"
                      min={1}
                      max={999}
                      step={1}
                      dir="ltr"
                      aria-label="App price in USD"
                      value={priceUsd}
                      onChange={(e) => setPriceUsd(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-600">
                  {isAr
                    ? 'يُفتح الرابط للجميع فوراً بدون دفع أو بطاقة.'
                    : 'Public link opens immediately without a checkout gate or card.'}
                </div>
              )}
            </div>

            {pricingMode === 'paid' && (
              <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span className="text-slate-600">
                  Per sale split ({formatCents(split.grossCents)}):
                </span>
                <span className="font-medium text-slate-900">
                  <span className="text-emerald-700 font-semibold">
                    Creator earns {formatCents(split.creatorShareCents)} ({creatorPercent}%)
                  </span>
                  {' · '}
                  <span className="text-slate-600">
                    Platform fee {formatCents(split.platformFeeCents)} ({split.platformFeePercent}%)
                  </span>
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <div dir="ltr" className="flex-1 flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden min-w-0">
                <span className="px-2.5 py-2 text-xs font-mono text-slate-500 bg-slate-50 border-r border-slate-200 shrink-0 max-w-[150px] sm:max-w-[220px] truncate">
                  {typeof window !== 'undefined' ? `${window.location.host}/` : '/'}
                </span>
                <input
                  type="text"
                  aria-label="Publish URL slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setSlug(e.target.value);
                  }}
                  placeholder="my-website-name"
                  className="flex-1 px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none min-w-0"
                />
              </div>
              <button
                type="submit"
                disabled={publishing || !canPublishActive}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                {publishing ? (isAr ? 'جاري النشر...' : 'Publishing...') : (isAr ? 'نشر مجاني الآن' : 'Publish Live')}
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {justPublished && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900"
              >
                <div className="min-w-0">
                  <div className="font-semibold">
                    Live now ({justPublished.priceCents > 0 ? `Paywall ${formatCents(justPublished.priceCents)}` : 'Free public link'})
                  </div>
                  <div dir="ltr" className="font-mono text-[11px] truncate">{justPublished.url}</div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <a
                    href={justPublished.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                  >
                    Open Live App
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            )}
          </form>

          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Published Apps ({publishedList.length})
            </h3>

            {loading ? (
              <p className="text-xs text-slate-500">Loading published apps...</p>
            ) : publishedList.length === 0 ? (
              <div className="border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                No apps published yet. Publish the active project above to generate your named live website link.
              </div>
            ) : (
              <ul className="space-y-2.5">
                {publishedList.map((item) => (
                  <li
                    key={item.slug}
                    className="border border-slate-200 rounded-xl p-3.5 bg-white flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {item.name}
                        </span>
                        <span className="text-xs font-semibold tabular-nums text-slate-700">
                          {item.priceCents > 0 ? formatCents(item.priceCents) : 'Free'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {item.target === 'mobile' ? 'Mobile App' : 'Web App'} · by {item.creatorName} · <span dir="ltr" className="font-mono">/{item.slug}</span> · {item.salesCount} {item.salesCount === 1 ? 'sale' : 'sales'} · {formatCents(item.creatorEarningsCents)} earned · {item.views} {item.views === 1 ? 'view' : 'views'} · {formatRelativeTime(item.publishedAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl(item.slug)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                      >
                        {copiedSlug === item.slug ? (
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
                      <a
                        href={`/${item.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        Open
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
