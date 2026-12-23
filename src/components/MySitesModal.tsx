import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bell,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  Mail,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {
  EmailNotificationRecord,
  NotificationPreferences,
  PublishedApp,
} from '../types/studio';
import { buildDailyViewsSeries } from '../utils/imageAssetLogic';
import { formatCents, parseUsdToCents } from '../utils/monetizationLogic';
import {
  deletePublishedSiteFromCloud,
  getFirebaseAuthHeaders,
  loadNotificationPrefsFromCloud,
  saveNotificationPrefsToCloud,
  syncPublishedSiteToCloud,
} from '../lib/cloudSync';
import { useAuth } from '../context/AuthContext';
import type { SiteLang } from './WebsiteHome';

interface MySitesModalProps {
  isOpen: boolean;
  lang: SiteLang;
  onClose: () => void;
  onOpenPublish: () => void;
}

export function MySitesModal({
  isOpen,
  lang,
  onClose,
  onOpenPublish,
}: MySitesModalProps) {
  const isAr = lang === 'ar';
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<'sites' | 'domain' | 'notifications'>('sites');
  const [sites, setSites] = useState<PublishedApp[]>([]);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [stripeWebhookConfigured, setStripeWebhookConfigured] = useState(false);
  const [resendConfigured, setResendConfigured] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editPriceUsd, setEditPriceUsd] = useState('0');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);

  // Per-site custom domain state
  const [domainPanelSlug, setDomainPanelSlug] = useState<string | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [domainSaving, setDomainSaving] = useState(false);
  const [domainVerifying, setDomainVerifying] = useState(false);
  const [domainMessage, setDomainMessage] = useState<{
    slug: string;
    ok: boolean;
    text: string;
  } | null>(null);

  // Notifications & Preferences state
  const [notifEmail, setNotifEmail] = useState(() => user?.email || 'yassinhelal2001@gmail.com');
  const [notifications, setNotifications] = useState<EmailNotificationRecord[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>({
    salesAlerts: true,
    purchaseReceipts: true,
    supportUpdates: true,
    payoutReceipts: true,
  });
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifSaving, setNotifSaving] = useState(false);

  useEffect(() => {
    if (user?.email) {
      setNotifEmail(user.email);
    }
  }, [user?.email]);

  const loadSites = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pubRes, healthRes] = await Promise.all([
        fetch('/api/published'),
        fetch('/api/health'),
      ]);
      if (!pubRes.ok) throw new Error('Failed to load published sites');
      const data = (await pubRes.json()) as { published?: PublishedApp[] };
      const all = Array.isArray(data.published) ? data.published : [];
      setSites(all);
      if (healthRes.ok) {
        const health = (await healthRes.json()) as {
          stripeConfigured?: boolean;
          stripeWebhookConfigured?: boolean;
          resendConfigured?: boolean;
        };
        setStripeConfigured(Boolean(health.stripeConfigured));
        setStripeWebhookConfigured(Boolean(health.stripeWebhookConfigured));
        setResendConfigured(Boolean(health.resendConfigured));
      }
    } catch {
      setError(isAr ? 'تعذّر تحميل مواقعك المنشورة حالياً.' : 'Unable to load published sites.');
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  const loadNotifications = useCallback(
    async (targetEmail: string) => {
      setNotifLoading(true);
      try {
        const cleanEmail = targetEmail.trim().toLowerCase();
        const res = await fetch(
          `/api/notifications${cleanEmail ? `?email=${encodeURIComponent(cleanEmail)}` : ''}`,
        );
        if (res.ok) {
          const data = (await res.json()) as {
            notifications?: EmailNotificationRecord[];
            prefs?: NotificationPreferences;
            resendConfigured?: boolean;
          };
          setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
          if (typeof data.resendConfigured === 'boolean') {
            setResendConfigured(data.resendConfigured);
          }
          if (data.prefs) {
            setNotifPrefs(data.prefs);
          }
        }
        if (user?.uid) {
          const cloudPrefs = await loadNotificationPrefsFromCloud(user.uid);
          if (cloudPrefs) {
            setNotifPrefs(cloudPrefs);
          }
        }
      } catch {
        // Keep current state cleanly
      } finally {
        setNotifLoading(false);
      }
    },
    [user?.uid],
  );

  useEffect(() => {
    if (isOpen) {
      setEditingSlug(null);
      setConfirmDeleteSlug(null);
      setDomainMessage(null);
      void loadSites();
    }
  }, [isOpen, loadSites]);

  useEffect(() => {
    if (isOpen && activeTab === 'notifications') {
      void loadNotifications(notifEmail);
    }
  }, [isOpen, activeTab, notifEmail, loadNotifications]);

  if (!isOpen) return null;

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const startEdit = (site: PublishedApp) => {
    setEditingSlug(site.slug);
    setEditName(site.name);
    setEditSlug(site.slug);
    setEditSummary(site.summary);
    setEditPriceUsd(site.priceCents > 0 ? (site.priceCents / 100).toFixed(2) : '0');
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent, originalSlug: string) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const priceCents = Math.max(0, parseUsdToCents(editPriceUsd));
      const authHeaders = await getFirebaseAuthHeaders();
      const res = await fetch(`/api/published/${encodeURIComponent(originalSlug)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          name: editName.trim(),
          slug: editSlug.trim(),
          summary: editSummary.trim(),
          priceCents,
        }),
      });
      const data = (await res.json()) as { published?: PublishedApp; error?: string };
      if (!res.ok || !data.published) {
        setError(data.error || (isAr ? 'تعذّر حفظ التعديلات.' : 'Could not save changes.'));
        return;
      }

      if (user) {
        if (originalSlug !== data.published.slug) {
          void deletePublishedSiteFromCloud(user.uid, originalSlug).catch(() => {});
        }
        void syncPublishedSiteToCloud(user.uid, data.published).catch(() => {});
      }

      setEditingSlug(null);
      await loadSites();
    } catch {
      setError(isAr ? 'خطأ بالاتصال بالسيرفر.' : 'Network error while saving.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSite = async (slug: string) => {
    setDeletingSlug(slug);
    setError(null);
    try {
      const authHeaders = await getFirebaseAuthHeaders();
      const res = await fetch(`/api/published/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || (isAr ? 'تعذّر حذف الموقع.' : 'Failed to unpublish site.'));
        return;
      }
      if (user) {
        void deletePublishedSiteFromCloud(user.uid, slug).catch(() => {});
      }
      setConfirmDeleteSlug(null);
      await loadSites();
    } catch {
      setError(isAr ? 'تعذّر الاتصال بالسيرفر.' : 'Connection error.');
    } finally {
      setDeletingSlug(null);
    }
  };

  const toggleDomainPanel = (site: PublishedApp) => {
    if (domainPanelSlug === site.slug) {
      setDomainPanelSlug(null);
      return;
    }
    setDomainPanelSlug(site.slug);
    setDomainInput(site.customDomain || '');
    setDomainMessage(null);
  };

  const handleBindDomain = async (slug: string, explicitDomain?: string) => {
    setDomainSaving(true);
    setDomainMessage(null);
    setError(null);
    try {
      const authHeaders = await getFirebaseAuthHeaders();
      const res = await fetch(`/api/published/${encodeURIComponent(slug)}/domain`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({ domain: explicitDomain !== undefined ? explicitDomain : domainInput.trim() }),
      });
      const data = (await res.json()) as { published?: PublishedApp; error?: string };
      if (!res.ok || !data.published) {
        setDomainMessage({
          slug,
          ok: false,
          text: data.error || (isAr ? 'تعذّر حفظ النطاق المخصص.' : 'Could not bind custom domain.'),
        });
        return;
      }
      if (user) {
        void syncPublishedSiteToCloud(user.uid, data.published).catch(() => {});
      }
      setDomainInput(data.published.customDomain || '');
      setDomainMessage({
        slug,
        ok: true,
        text: data.published.customDomain
          ? isAr
            ? `تم ربط ${data.published.customDomain}. أضف السجلات أدناه ثم اضغط تحقق من DNS.`
            : `Bound ${data.published.customDomain}. Add the DNS records below and click Verify DNS.`
          : isAr
            ? 'تمت إزالة النطاق المخصص.'
            : 'Custom domain removed.',
      });
      await loadSites();
    } catch {
      setDomainMessage({
        slug,
        ok: false,
        text: isAr ? 'تعذّر الاتصال بالسيرفر.' : 'Network error updating domain.',
      });
    } finally {
      setDomainSaving(false);
    }
  };

  const handleVerifyDomain = async (slug: string) => {
    setDomainVerifying(true);
    setDomainMessage(null);
    try {
      const authHeaders = await getFirebaseAuthHeaders();
      const res = await fetch(`/api/published/${encodeURIComponent(slug)}/domain/verify`, {
        method: 'POST',
        headers: authHeaders,
      });
      const data = (await res.json()) as {
        verified?: boolean;
        message?: string;
        published?: PublishedApp;
        error?: string;
      };
      if (!res.ok) {
        setDomainMessage({
          slug,
          ok: false,
          text: data.error || (isAr ? 'فشل فحص DNS.' : 'DNS check failed.'),
        });
        return;
      }
      if (user && data.published) {
        void syncPublishedSiteToCloud(user.uid, data.published).catch(() => {});
      }
      setDomainMessage({
        slug,
        ok: Boolean(data.verified),
        text:
          data.message ||
          (data.verified
            ? isAr
              ? 'تم التحقق من DNS بنجاح!'
              : 'DNS verified!'
            : isAr
              ? 'سجل التحقق TXT لم يظهر بعد.'
              : 'TXT record not detected yet.'),
      });
      await loadSites();
    } catch {
      setDomainMessage({
        slug,
        ok: false,
        text: isAr ? 'تعذّر الاتصال بالسيرفر.' : 'Network error verifying DNS.',
      });
    } finally {
      setDomainVerifying(false);
    }
  };

  const handleToggleNotifPref = async (key: keyof NotificationPreferences) => {
    const cleanEmail = notifEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) return;
    const nextPrefs: NotificationPreferences = {
      ...notifPrefs,
      [key]: !notifPrefs[key],
    };
    setNotifPrefs(nextPrefs);
    setNotifSaving(true);
    try {
      await fetch('/api/notifications/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          ...nextPrefs,
        }),
      });
      if (user?.uid) {
        void saveNotificationPrefsToCloud(user.uid, nextPrefs);
      }
    } finally {
      setNotifSaving(false);
    }
  };

  const totalViews = sites.reduce((sum, s) => sum + (s.views || 0), 0);
  const totalSales = sites.reduce((sum, s) => sum + (s.salesCount || 0), 0);
  const totalEarnedCents = sites.reduce((sum, s) => sum + (s.creatorEarningsCents || 0), 0);

  const combinedDailyViews: Record<string, number> = {};
  for (const s of sites) {
    if (!s.dailyViews) continue;
    for (const [k, v] of Object.entries(s.dailyViews)) {
      combinedDailyViews[k] = (combinedDailyViews[k] || 0) + (Number(v) || 0);
    }
  }
  const chartSeries = buildDailyViewsSeries(combinedDailyViews, 7);
  const maxDayViews = Math.max(1, ...chartSeries.map((d) => d.views));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-sites-heading"
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2
              id="my-sites-heading"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {isAr ? 'لوحة مواقعي المنشورة والإعدادات' : 'My Published Sites & Settings'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? 'عدّل روابطك وأسعارك، تابع الزيارات اليومية، واضبط الدفع والدومين الخاص.'
                : 'Manage links, edit pricing, track daily visits, and configure payments & custom domain.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label={isAr ? 'أقسام إدارة المواقع' : 'Site manager sections'}
              className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'sites'}
                onClick={() => setActiveTab('sites')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'sites'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isAr ? `مواقعي (${sites.length})` : `My Sites (${sites.length})`}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'domain'}
                onClick={() => setActiveTab('domain')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'domain'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isAr ? 'الدفع والدومين' : 'Payments & Domain'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'notifications'}
                onClick={() => setActiveTab('notifications')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'notifications'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                {isAr ? 'الإشعارات' : 'Notifications'}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق لوحة المواقع' : 'Close site manager'}
              className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 bg-slate-50/50 dark:bg-slate-950/60 flex-1">
          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs text-red-800 dark:text-red-200"
            >
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                {error}
              </span>
              <button
                type="button"
                onClick={() => void loadSites()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 text-white font-semibold"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                {isAr ? 'تحديث' : 'Retry'}
              </button>
            </div>
          )}

          {activeTab === 'sites' ? (
            <>
              {/* 4-column KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr ? 'المواقع المنشورة' : 'Published Sites'}
                  </div>
                  <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    {sites.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr ? 'إجمالي الزيارات' : 'Total Views'}
                  </div>
                  <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    {totalViews}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr ? 'المبيعات' : 'Total Sales'}
                  </div>
                  <div className="font-display text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                    {totalSales}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr ? 'أرباح المنشئين' : 'Creator Earnings'}
                  </div>
                  <div className="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                    {formatCents(totalEarnedCents)}
                  </div>
                </div>
              </div>

              {/* Daily Views SVG Bar Chart */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-blue-600" aria-hidden="true" />
                    {isAr ? 'الزيارات اليومية (آخر 7 أيام)' : 'Daily Visits (Last 7 Days)'}
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {isAr ? `الإجمالي: ${totalViews}` : `Total: ${totalViews}`}
                  </span>
                </div>

                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox="0 0 560 140"
                    width="100%"
                    height="140"
                    role="img"
                    aria-label={isAr ? 'مخطط الزيارات اليومية' : 'Daily views chart'}
                    className="min-w-[360px]"
                  >
                    {chartSeries.map((point, idx) => {
                      const barH = Math.max(4, Math.round((point.views / maxDayViews) * 90));
                      const x = 24 + idx * 76;
                      const y = 108 - barH;
                      return (
                        <g key={point.date}>
                          <rect
                            x={x}
                            y={y}
                            width="44"
                            height={barH}
                            rx="6"
                            fill={point.views > 0 ? '#2563eb' : '#cbd5e1'}
                          />
                          <text
                            x={x + 22}
                            y={y - 6}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="600"
                            fill="#475569"
                          >
                            {point.views}
                          </text>
                          <text
                            x={x + 22}
                            y="128"
                            textAnchor="middle"
                            fontSize="11"
                            fill="#64748b"
                          >
                            {point.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Site List */}
              {loading && sites.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  {isAr ? 'جاري تحميل المواقع...' : 'Loading sites...'}
                </p>
              ) : sites.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {isAr ? 'لم تنشر أي موقع بعد' : 'No published sites yet'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPublish();
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                  >
                    {isAr ? 'انشر أول موقع مجاناً' : 'Publish First Site'}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {sites.map((site) => {
                    const isEditing = editingSlug === site.slug;
                    const isConfirmingDel = confirmDeleteSlug === site.slug;
                    const liveUrl = `${window.location.origin}/${site.slug}`;

                    return (
                      <div
                        key={site.slug}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                      >
                        {isEditing ? (
                          <form
                            onSubmit={(e) => void handleSaveEdit(e, site.slug)}
                            className="space-y-3"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                  {isAr ? 'اسم الموقع' : 'Site Name'}
                                </label>
                                <input
                                  type="text"
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  required
                                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                  {isAr ? 'الرابط المختصر' : 'URL Slug'}
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={editSlug}
                                  onChange={(e) => setEditSlug(e.target.value)}
                                  required
                                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                  {isAr ? 'السعر بالدولار (0 = مجاني)' : 'Price USD (0 = Free)'}
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  max="999"
                                  step="0.01"
                                  value={editPriceUsd}
                                  onChange={(e) => setEditPriceUsd(e.target.value)}
                                  className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                {isAr ? 'الوصف (يظهر في معاينة المشاركة SEO)' : 'Summary (used in SEO share card)'}
                              </label>
                              <input
                                type="text"
                                value={editSummary}
                                onChange={(e) => setEditSummary(e.target.value)}
                                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                              />
                            </div>

                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingSlug(null)}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                              >
                                {isAr ? 'إلغاء' : 'Cancel'}
                              </button>
                              <button
                                type="submit"
                                disabled={saving}
                                className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg"
                              >
                                {saving
                                  ? isAr ? 'جاري الحفظ...' : 'Saving...'
                                  : isAr ? 'حفظ التعديلات' : 'Save Changes'}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2.5">
                                <h4 dir="auto" className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {site.name}
                                </h4>
                                <span
                                  className={`text-xs font-semibold tabular-nums ${
                                    site.priceCents > 0
                                      ? 'text-blue-700 dark:text-blue-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {site.priceCents > 0 ? formatCents(site.priceCents) : isAr ? 'مجاني' : 'Free'}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                <span dir="ltr" className="font-mono">/{site.slug}</span>
                                {' · '}
                                {site.views} {isAr ? 'زيارة' : 'views'}
                                {' · '}
                                {site.salesCount} {isAr ? 'مبيعة' : 'sales'}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <a
                                href={`/${site.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 rounded-lg"
                              >
                                {isAr ? 'فتح' : 'Open'}
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>

                              <button
                                type="button"
                                onClick={() => void copyText(site.slug, liveUrl)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                              >
                                {copiedKey === site.slug ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                {copiedKey === site.slug
                                  ? isAr ? 'تم النسخ' : 'Copied'
                                  : isAr ? 'نسخ' : 'Copy'}
                              </button>

                              <button
                                type="button"
                                onClick={() => startEdit(site)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                {isAr ? 'تعديل' : 'Edit'}
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleDomainPanel(site)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-lg whitespace-nowrap ${
                                  site.customDomain
                                    ? 'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                                    : 'text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                                }`}
                              >
                                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                                {isAr ? 'نطاق مخصص' : 'Domain'}
                              </button>

                              {isConfirmingDel ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingSlug === site.slug}
                                    onClick={() => void handleDeleteSite(site.slug)}
                                    className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
                                  >
                                    {isAr ? 'تأكيد الحذف' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteSlug(null)}
                                    className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                                  >
                                    {isAr ? 'إلغاء' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteSlug(site.slug)}
                                  aria-label={isAr ? `حذف ${site.name}` : `Delete ${site.name}`}
                                  className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>

                            {domainPanelSlug === site.slug && (
                              <div className="w-full pt-3 mt-1 border-t border-slate-100 dark:border-slate-800 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                                    <Globe className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                                    <span>{isAr ? 'ربط نطاق مخصص والتحقق من DNS' : 'Custom Domain & DNS Verification'}</span>
                                  </div>
                                  {site.customDomain && (
                                    <span
                                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                        site.customDomainVerified
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-amber-700 dark:text-amber-400'
                                      }`}
                                    >
                                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                      {site.customDomainVerified
                                        ? isAr
                                          ? 'متحقق منه'
                                          : 'DNS Verified'
                                        : isAr
                                          ? 'بانتظار التحقق'
                                          : 'Pending DNS'}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={domainInput}
                                    onChange={(e) => setDomainInput(e.target.value)}
                                    placeholder="app.mybrand.com"
                                    aria-label={isAr ? 'النطاق المخصص' : 'Custom domain hostname'}
                                    className="flex-1 min-w-[200px] px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    disabled={domainSaving}
                                    onClick={() => void handleBindDomain(site.slug)}
                                    className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg whitespace-nowrap"
                                  >
                                    {domainSaving
                                      ? isAr
                                        ? 'جاري الحفظ...'
                                        : 'Saving...'
                                      : isAr
                                        ? 'ربط النطاق'
                                        : 'Bind Domain'}
                                  </button>
                                  {site.customDomain && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={domainVerifying}
                                        onClick={() => void handleVerifyDomain(site.slug)}
                                        className="px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap"
                                      >
                                        {domainVerifying
                                          ? isAr
                                            ? 'جاري الفحص...'
                                            : 'Checking...'
                                          : isAr
                                            ? 'تحقق من DNS الآن'
                                            : 'Verify DNS'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={domainSaving}
                                        onClick={() => void handleBindDomain(site.slug, '')}
                                        className="px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg whitespace-nowrap"
                                      >
                                        {isAr ? 'إلغاء الربط' : 'Unbind'}
                                      </button>
                                    </>
                                  )}
                                </div>

                                {site.customDomain && (
                                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-3 space-y-2 text-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-slate-500 dark:text-slate-400 font-semibold">
                                        1. CNAME ({site.customDomain})
                                      </span>
                                      <div className="flex items-center gap-2">
                                        <code dir="ltr" className="font-mono text-slate-900 dark:text-slate-100">
                                          {window.location.hostname}
                                        </code>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void copyText(`cname-${site.slug}`, window.location.hostname)
                                          }
                                          className="text-blue-600 dark:text-blue-400 font-semibold"
                                        >
                                          {copiedKey === `cname-${site.slug}`
                                            ? isAr
                                              ? 'تم'
                                              : 'Copied'
                                            : isAr
                                              ? 'نسخ'
                                              : 'Copy'}
                                        </button>
                                      </div>
                                    </div>
                                    {site.customDomainToken && (
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-slate-500 dark:text-slate-400 font-semibold">
                                          2. TXT (_forma-verify.{site.customDomain})
                                        </span>
                                        <div className="flex items-center gap-2">
                                          <code dir="ltr" className="font-mono text-slate-900 dark:text-slate-100">
                                            {site.customDomainToken}
                                          </code>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void copyText(`txt-${site.slug}`, site.customDomainToken || '')
                                            }
                                            className="text-blue-600 dark:text-blue-400 font-semibold"
                                          >
                                            {copiedKey === `txt-${site.slug}`
                                              ? isAr
                                                ? 'تم'
                                                : 'Copied'
                                              : isAr
                                                ? 'نسخ'
                                                : 'Copy'}
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {domainMessage && domainMessage.slug === site.slug && (
                                  <p
                                    className={`text-xs ${
                                      domainMessage.ok
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    {domainMessage.text}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : activeTab === 'domain' ? (
            /* Payments & Custom Domain Guide Tab */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-blue-600" aria-hidden="true" />
                    {isAr ? 'حالة الدفع و Webhooks (Stripe)' : 'Stripe Checkout & Webhooks'}
                  </h3>
                  <span
                    className={`text-xs font-semibold ${
                      stripeConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {stripeConfigured
                      ? isAr ? 'مفعّل' : 'Active'
                      : isAr ? 'وضع تجريبي' : 'Test Mode'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {stripeConfigured
                    ? isAr
                      ? 'بوابة Stripe مفعّلة على السيرفر وتستقبل المدفوعات الحقيقية بأمان مع تقسيم تلقائي للأرباح والتحقق عبر Webhook.'
                      : 'Stripe Checkout is live on the server with automatic revenue splits and Webhook unlock verification.'
                    : isAr
                      ? 'لتفعيل البطاقات الحقيقية واستلام المبيعات الفعلية: أضف STRIPE_SECRET_KEY و STRIPE_WEBHOOK_SECRET في إعدادات الاستضافة (Secrets). تبقى المفاتيح محمية داخل السيرفر فقط.'
                      : 'To process real cards and instant webhooks, add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET inside your host Secrets.'}
                </p>

                <div className="space-y-2">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 flex items-center justify-between gap-2">
                    <code dir="ltr" className="text-xs font-mono text-slate-800 dark:text-slate-100">
                      STRIPE_SECRET_KEY
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyText('stripe-env', 'STRIPE_SECRET_KEY')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400"
                    >
                      {copiedKey === 'stripe-env' ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {copiedKey === 'stripe-env' ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}
                    </button>
                  </div>

                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <code dir="ltr" className="text-xs font-mono text-slate-800 dark:text-slate-100 truncate">
                        STRIPE_WEBHOOK_SECRET
                      </code>
                      <span
                        className={`text-[11px] font-semibold whitespace-nowrap ${
                          stripeWebhookConfigured
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {stripeWebhookConfigured
                          ? isAr
                            ? 'موثّق'
                            : 'Verified'
                          : isAr
                            ? 'اختياري'
                            : 'Optional'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText('stripe-wh', '/api/webhooks/stripe')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 shrink-0"
                    >
                      {copiedKey === 'stripe-wh' ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {copiedKey === 'stripe-wh' ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ المسار' : 'Copy URL'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <Globe className="w-4 h-4 text-blue-600" aria-hidden="true" />
                  {isAr ? 'ربط الدومين الخاص formastudio.com' : 'Connect Custom Domain formastudio.com'}
                </h3>

                <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal list-inside">
                  <li>
                    {isAr
                      ? 'افتح زر "نطاق مخصص" بجانب أي موقع منشور في تبويب مواقعي لإصدار سجلات CNAME و TXT الخاصة به.'
                      : 'Click "Domain" on any site in My Sites to generate unique CNAME & TXT verification records.'}
                  </li>
                  <li>
                    {isAr
                      ? 'من إعدادات DNS في Cloudflare أو Namecheap، أضف سجل CNAME وسجل _forma-verify TXT.'
                      : 'Add the CNAME and _forma-verify TXT records inside Cloudflare or Namecheap DNS.'}
                  </li>
                  <li>
                    {isAr
                      ? 'اضغط "تحقق من DNS الآن" ليقوم السيرفر بفحص السجلات وخدمة موقعك على الدومين مباشرة.'
                      : 'Click "Verify DNS" to validate records live and route custom-domain traffic directly to your site.'}
                  </li>
                </ol>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 space-y-1.5 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Domain</span>
                    <code dir="ltr" className="font-mono font-semibold text-slate-900 dark:text-white">
                      formastudio.com
                    </code>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Build Command</span>
                    <code dir="ltr" className="font-mono text-slate-800 dark:text-slate-200">
                      npm run build
                    </code>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Start Command</span>
                    <code dir="ltr" className="font-mono text-slate-800 dark:text-slate-200">
                      npm start
                    </code>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Notifications & Email Preferences Tab */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                    <Mail className="w-4 h-4 text-blue-600" aria-hidden="true" />
                    {isAr ? 'تفضيلات التنبيهات البريدية' : 'Email Notification Preferences'}
                  </h3>
                  <span
                    className={`text-xs font-semibold ${
                      resendConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {resendConfigured
                      ? isAr
                        ? 'Resend مفعّل'
                        : 'Resend Live'
                      : isAr
                        ? 'وضع السجل الداخلي'
                        : 'Sandbox Log'}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'البريد الإلكتروني للمتابعة' : 'Notification Email'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      dir="ltr"
                      value={notifEmail}
                      onChange={(e) => setNotifEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void loadNotifications(notifEmail)}
                      className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 rounded-lg whitespace-nowrap"
                    >
                      {isAr ? 'تحديث' : 'Load'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  {(
                    [
                      {
                        key: 'salesAlerts',
                        ar: 'تنبيهات المبيعات الجديدة وأرباح المنشئ',
                        en: 'Creator new sale & revenue alerts',
                      },
                      {
                        key: 'purchaseReceipts',
                        ar: 'إيصالات الشراء وروابط الفتح الفورية',
                        en: 'Purchase receipts & unlock links',
                      },
                      {
                        key: 'supportUpdates',
                        ar: 'إشعارات تذاكر الدعم الفني وتحديثاتها',
                        en: 'Support ticket confirmations & status updates',
                      },
                      {
                        key: 'payoutReceipts',
                        ar: 'إيصالات السحب والتحويل من المحفظة',
                        en: 'Wallet withdrawal & payout receipts',
                      },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <span className="text-xs text-slate-700 dark:text-slate-200">
                        {isAr ? item.ar : item.en}
                      </span>
                      <input
                        type="checkbox"
                        checked={notifPrefs[item.key]}
                        disabled={notifSaving}
                        onChange={() => void handleToggleNotifPref(item.key)}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                    </label>
                  ))}
                </div>

                {!resendConfigured && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {isAr
                      ? 'لإرسال رسائل بريد خارجية حقيقية عبر Resend، أضف RESEND_API_KEY في Secrets. حالياً يتم تسجيل كل رسالة فوراً في سجل الإشعارات.'
                      : 'Add RESEND_API_KEY in host Secrets for external inbox delivery. In sandbox mode, every outgoing email is logged immediately here.'}
                  </p>
                )}
              </div>

              <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                    <Bell className="w-4 h-4 text-blue-600" aria-hidden="true" />
                    {isAr ? 'سجل الرسائل والإشعارات الصادرة' : 'Dispatched Email & Alert Log'}
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {notifications.length}
                  </span>
                </div>

                {notifLoading ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    {isAr ? 'جاري تحميل الإشعارات...' : 'Loading notifications...'}
                  </p>
                ) : notifications.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'لا توجد رسائل مسجلة لهذا البريد بعد. ستظهر هنا فوراً عند الشراء أو فتح تذكرة دعم أو سحب الرصيد.'
                      : 'No dispatched emails recorded for this email yet. Receipts, ticket updates, and payout alerts appear here automatically.'}
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                    {notifications.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1 bg-slate-50/60 dark:bg-slate-800/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {item.subject}
                          </span>
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {item.deliveryMode === 'resend'
                              ? isAr
                                ? 'Resend'
                                : 'Resend'
                              : isAr
                                ? 'سجل داخلي'
                                : 'Logged'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.bodyPreview}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span dir="ltr" className="font-mono">
                            {item.toEmail}
                          </span>
                          <span>{new Date(item.createdAt).toLocaleString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
