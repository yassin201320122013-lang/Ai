import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  Layers,
  MessageSquare,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  Store,
  Wallet,
  Wand2,
} from 'lucide-react';
import heroShowcaseImg from '../assets/images/forma_studio_hero_1797594741023.jpg';
import formaIconImg from '../assets/images/forma_studio_icon_1797671116685.jpg';
import type { AppTarget, PublishedApp } from '../types/studio';
import { formatCents } from '../utils/monetizationLogic';
import { formatRelativeTime } from '../utils/studioLogic';
import type { LegalTab } from './LegalModal';

export type SiteLang = 'ar' | 'en';

interface WebsiteHomeProps {
  lang: SiteLang;
  onEnterStudio: () => void;
  onQuickBuild: (ideaPrompt: string, target: AppTarget) => void;
  onRemixIdea: (appName: string, summary: string, target: AppTarget) => void;
  onOpenTemplates: (filter: AppTarget | 'all') => void;
  onOpenMarketplace: () => void;
  onOpenWallet: () => void;
  onOpenSupport: (initialQuestion?: string) => void;
  onOpenLegal: (tab: LegalTab) => void;
}

interface MarketplaceSummary {
  totalApps: number;
  paidApps: number;
  totalSales: number;
}

const COPY = {
  ar: {
    eyebrow: 'منصة متكاملة لبناء المواقع والتطبيقات بالذكاء الاصطناعي',
    heroTitle: 'صمّم موقعك وتطبيقك بالذكاء الاصطناعي، انشره فوراً واربح منه',
    heroDesc:
      'اكتب فكرتك ليبني الذكاء الاصطناعي موقع ويب متكامل أو تطبيق موبايل تفاعلي، ثم انشره فوراً برابط مباشر مجاني أو مدفوع مع دعم ذكي لعملائك 24/7.',
    ctaPrimary: 'ابدأ التصميم في الاستوديو',
    ctaWallet: 'المحفظة والبطاقات',
    ctaSupport: 'الدعم الذكي',
    ctaWatchDemo: 'فيديو الشرح',
    instantLabel: 'جرّب الذكاء الاصطناعي فوراً — اكتب فكرتك وسيتم بناؤها مباشرة:',
    instantPlaceholder: 'مثال: متجر قهوة مختصة مع سلة مشتريات وكود خصم COFFEE15...',
    instantSubmit: 'ابنِ التطبيق الآن',
    instantStarters: [
      { label: 'متجر عطور عربي + سلة وخصم', target: 'web' as const },
      { label: 'تطبيق حجز عيادة طبية', target: 'mobile' as const },
      { label: 'لوحة مبيعات ومصروفات ذكية', target: 'web' as const },
    ],
    metricsStrip: (feePct: number) => [
      { value: '$0', label: 'نشر مجاني بدون بطاقة ائتمان' },
      { value: `${100 - feePct}% / ${feePct}%`, label: 'حصة المبدع مقابل عمولة المنصة' },
      { value: 'Web + Mobile', label: 'معاينة حية وتعديل مباشر' },
      { value: '3-Stage AI', label: 'تحليل + برمجة + تدقيق ذاتي' },
    ],
    remixIdea: 'صمّم مثلها بالـ AI',
    videoTitle: 'شاهد كيف تعمل المنصة في دقيقة واحدة',
    videoSubtitle:
      'جولة عملية بصوت هادئ توضّح الوضع الفاتح والداكن، الاستوديو الذكي، النشر بدون بطاقة، تحليلات «مواقعي»، المتجر والمحفظة، ودعم العملاء 24/7.',
    videoMeta: '1280×720 HD · MP4 + Audio · 49s · 4.4 MB',
    videoDownload: 'تحميل الفيديو (MP4)',
    videoFallback: 'متصفحك لا يدعم تشغيل الفيديو مباشرة. يمكنك تحميل ملف MP4 من الزر أعلاه.',
    trustStats: (feePct: number, appsCount: number | null) =>
      `نشر مجاني بدون بطاقة · أرباح ${100 - feePct}% للمنشئ / ${feePct}% للمالك${appsCount !== null ? ` · ${appsCount} تطبيق منشور` : ''}`,
    heroVisualCaption: 'معاينة حية · نشر بدون بطاقة · دعم ذكي',
    marketTitle: 'المتجر والتطبيقات المنشورة',
    marketSubtitle: 'تصفّح المواقع والتطبيقات الجاهزة أو جرّب الفتح الفوري',
    viewAllMarket: 'فتح المتجر والأرباح',
    filterAll: 'الكل',
    filterWeb: 'مواقع ويب',
    filterMobile: 'تطبيقات موبايل',
    freeLabel: 'مجاني',
    openFree: 'فتح الموقع',
    unlockPaid: 'شراء وفتح',
    previewLink: 'معاينة',
    copyLink: 'نسخ الرابط',
    copiedLink: 'تم النسخ',
    loadError: 'تعذّر تحميل التطبيقات المنشورة حالياً.',
    retryLabel: 'إعادة المحاولة',
    supportBadge: 'خدمة العملاء بالذكاء الاصطناعي',
    emptyMarket: 'انشر أول تطبيق أو موقع من الاستوديو ليظهر هنا مباشرة للزوار.',
    howTitle: 'من الفكرة إلى موقع منشور وأرباح فعلية في 3 خطوات',
    steps: [
      {
        num: '01',
        title: 'توليد وتصميم فوري',
        desc: 'صف مشروعك بالعربية أو الإنجليزية أو اختر من القوالب الجاهزة، وعدّل الكود والمعاينة على الكمبيوتر والجوال لحظياً.',
      },
      {
        num: '02',
        title: 'رابط نشر مباشر وسريع',
        desc: 'بضغطة واحدة تحصل على رابط حي لموقعك أو تطبيقك لتشاركه مع عملائك كمنتج مجاني أو مدفوع من $1 إلى $999.',
      },
      {
        num: '03',
        title: 'تحصيل أرباح وخدمة عملاء AI',
        desc: 'تقسيم تلقائي للأرباح (85% للمنشئ و15% للمالك) مع مساعد ذكاء اصطناعي يرد على استفسارات العملاء ويحولها لتذاكر.',
      },
    ],
    supportTitle: 'خدمة العملاء بالذكاء الاصطناعي — متاحة 24/7',
    supportDesc:
      'يستقبل المساعد الذكي أسئلة عملائك بالعربية أو الإنجليزية ويرد عليها فوراً بمعلومات دقيقة عن المواقع، الدفع، والنشر، مع إمكانية فتح تذكرة دعم رسمية عند الحاجة.',
    supportInputPlaceholder: 'اكتب سؤالك لخدمة العملاء الآن (مثال: كيف أنشر موقعي وأربح منه؟)...',
    supportSend: 'إرسال للـ AI',
    supportQuickLabel: 'أسئلة سريعة للتجربة:',
    supportQuickPrompts: [
      'كيف أنشر موقعي وأستلم أرباح المبيعات؟',
      'أريد تصميم موقع شركة متكامل مع خدمة عملاء',
      'ما الفرق بين الدفع عبر Stripe والدفع التجريبي؟',
    ],
    footerTagline: 'منصة احترافية لصناعة ونشر مواقع الويب وتطبيقات الجوال مع الذكاء الاصطناعي.',
  },
  en: {
    eyebrow: 'AI Web & App Builder + Creator Marketplace Platform',
    heroTitle: 'Build complete websites & mobile apps with AI. Publish live & earn.',
    heroDesc:
      'Describe your idea to generate interactive web and mobile apps, publish instantly to shareable links with Free or Paid access, and let built-in AI Customer Service answer visitors 24/7.',
    ctaPrimary: 'Launch App Builder',
    ctaWallet: 'Wallet & Cards',
    ctaSupport: 'AI Support',
    ctaWatchDemo: 'Watch Demo',
    instantLabel: 'Try the AI Engine live — type an idea and build it straight in Studio:',
    instantPlaceholder: 'e.g., Specialty coffee storefront with live cart, filters, and promo code COFFEE15...',
    instantSubmit: 'Build Live Now',
    instantStarters: [
      { label: 'Perfume Store + Cart & Promo', target: 'web' as const },
      { label: 'Clinic Booking Mobile App', target: 'mobile' as const },
      { label: 'Sales & Expense Dashboard', target: 'web' as const },
    ],
    metricsStrip: (feePct: number) => [
      { value: '$0', label: 'Card-free instant live hosting' },
      { value: `${100 - feePct}% / ${feePct}%`, label: 'Creator / Platform revenue split' },
      { value: 'Web + Mobile', label: 'Responsive canvas & visual editor' },
      { value: '3-Stage AI', label: 'Architect + Build + Self-Audit' },
    ],
    remixIdea: 'Remix in AI',
    videoTitle: 'See how Forma Studio works in under a minute',
    videoSubtitle:
      'A soundtracked walkthrough featuring light & dark modes, the AI builder, card-free publishing, My Sites analytics, marketplace, wallet, and 24/7 AI support.',
    videoMeta: '1280×720 HD · MP4 + Audio · 49s · 4.4 MB',
    videoDownload: 'Download Video (MP4)',
    videoFallback: 'Your browser cannot play this video inline. Use the download button above to save the MP4.',
    trustStats: (feePct: number, appsCount: number | null) =>
      `Free publishing with no card · ${100 - feePct}% creator / ${feePct}% owner${appsCount !== null ? ` · ${appsCount} live apps` : ''}`,
    heroVisualCaption: 'Live Preview · Card-Free Publishing · AI Support',
    marketTitle: 'Live Website & App Marketplace',
    marketSubtitle: 'Browse live creator releases, test paywall previews, or launch your own product',
    viewAllMarket: 'Open Marketplace & Revenue',
    filterAll: 'All',
    filterWeb: 'Websites',
    filterMobile: 'Mobile Apps',
    freeLabel: 'Free',
    openFree: 'Open Site',
    unlockPaid: 'Unlock',
    previewLink: 'Paywall Preview',
    copyLink: 'Copy Link',
    copiedLink: 'Copied',
    loadError: 'Could not load published apps right now.',
    retryLabel: 'Retry',
    supportBadge: 'AI Customer Support',
    emptyMarket: 'Publish your first website or app from the Studio to feature it live here.',
    howTitle: 'From prompt to published website and automated revenue in 3 steps',
    steps: [
      {
        num: '01',
        title: 'AI Design & Live Code',
        desc: 'Describe any website or mobile app in English or Arabic, preview across viewports, and customize HTML/CSS/JS live.',
      },
      {
        num: '02',
        title: 'Publish to a Live Link',
        desc: 'Deploy immediately to a custom link named after your website as a free showcase or paid release priced from $1 to $999.',
      },
      {
        num: '03',
        title: 'Automated Split & AI Support',
        desc: 'Creators keep 85%, platform owner earns 15% with Stripe-ready checkout, and AI Support replies to customers instantly.',
      },
    ],
    supportTitle: '24/7 AI Customer Service Desk',
    supportDesc:
      'Visitors can ask questions in Arabic or English and get instant answers about your websites, pricing, Stripe payments, or escalate straight to a tracked support ticket.',
    supportInputPlaceholder: 'Ask AI Customer Service anything (e.g., How do I publish and earn?)...',
    supportSend: 'Ask AI',
    supportQuickLabel: 'Try asking:',
    supportQuickPrompts: [
      'How do I publish my website and collect payouts?',
      'كيف أنشر تطبيقي وأحصل على أرباح؟',
      'How does live Stripe checkout work on published site links?',
    ],
    footerTagline: 'Complete AI platform for designing, publishing, and monetizing websites and mobile apps.',
  },
};

export function WebsiteHome({
  lang,
  onEnterStudio,
  onQuickBuild,
  onRemixIdea,
  onOpenTemplates,
  onOpenMarketplace,
  onOpenWallet,
  onOpenSupport,
  onOpenLegal,
}: WebsiteHomeProps) {
  const [apps, setApps] = useState<PublishedApp[]>([]);
  const [totals, setTotals] = useState<MarketplaceSummary | null>(null);
  const [feePercent, setFeePercent] = useState(15);
  const [loadingMarket, setLoadingMarket] = useState(true);
  const [marketError, setMarketError] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [filter, setFilter] = useState<AppTarget | 'all'>('all');
  const [quickQuestion, setQuickQuestion] = useState('');
  const [heroIdea, setHeroIdea] = useState('');
  const [heroTarget, setHeroTarget] = useState<AppTarget>('web');

  const loadMarketplace = useCallback(async () => {
    setLoadingMarket(true);
    setMarketError(false);
    try {
      const res = await fetch('/api/marketplace');
      if (!res.ok) throw new Error('Failed');
      const data = (await res.json()) as {
        apps?: PublishedApp[];
        totals?: MarketplaceSummary;
        platformFeePercent?: number;
      };
      if (Array.isArray(data.apps)) setApps(data.apps);
      if (data.totals) setTotals(data.totals);
      if (typeof data.platformFeePercent === 'number') {
        setFeePercent(data.platformFeePercent);
      }
    } catch {
      setMarketError(true);
    } finally {
      setLoadingMarket(false);
    }
  }, []);

  useEffect(() => {
    void loadMarketplace();
  }, [loadMarketplace]);

  const handleCopySiteLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${slug}`);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 1800);
    } catch {
      setCopiedSlug(null);
    }
  };

  const t = COPY[lang];
  const isRtl = lang === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const visibleApps = apps
    .filter((a) => filter === 'all' || a.target === filter)
    .slice(0, 6);

  const handleHeroBuildSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = heroIdea.trim();
    if (!trimmed) {
      onEnterStudio();
      return;
    }
    onQuickBuild(trimmed, heroTarget);
  };

  const handleQuickAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickQuestion.trim();
    if (!trimmed) {
      onOpenSupport();
      return;
    }
    setQuickQuestion('');
    onOpenSupport(trimmed);
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {/* Hero Section */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="text-xs font-semibold text-blue-700 dark:text-blue-400 tracking-wide">
              {t.eyebrow}
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.22] [text-wrap:balance]">
              {t.heroTitle}
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl [text-wrap:pretty]">
              {t.heroDesc}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onEnterStudio}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                {t.ctaPrimary}
                <ArrowIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <a
                href="#demo-video"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                {t.ctaWatchDemo}
              </a>

              <button
                type="button"
                onClick={onOpenWallet}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
              >
                <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                {t.ctaWallet}
              </button>
            </div>

            {/* Instant AI Idea Builder Bar */}
            <form
              onSubmit={handleHeroBuildSubmit}
              className="mt-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/70 p-3 sm:p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="home-instant-idea"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Wand2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                  <span>{t.instantLabel}</span>
                </label>

                <div
                  role="group"
                  aria-label={lang === 'ar' ? 'نوع التطبيق السريع' : 'Quick build target'}
                  className="inline-flex items-center gap-1 p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <button
                    type="button"
                    aria-pressed={heroTarget === 'web'}
                    onClick={() => setHeroTarget('web')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                      heroTarget === 'web'
                        ? 'bg-slate-900 dark:bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t.filterWeb}
                  </button>
                  <button
                    type="button"
                    aria-pressed={heroTarget === 'mobile'}
                    onClick={() => setHeroTarget('mobile')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                      heroTarget === 'mobile'
                        ? 'bg-slate-900 dark:bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t.filterMobile}
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="home-instant-idea"
                  type="text"
                  value={heroIdea}
                  onChange={(e) => setHeroIdea(e.target.value)}
                  placeholder={t.instantPlaceholder}
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {t.instantSubmit}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {t.instantStarters.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    onClick={() => {
                      setHeroIdea(starter.label);
                      setHeroTarget(starter.target);
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    + {starter.label}
                  </button>
                ))}
              </div>
            </form>

            <div className="pt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums leading-relaxed">
              {t.trustStats(feePercent, totals ? totals.totalApps : null)}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 shadow-sm">
              <div className="rounded-xl overflow-hidden bg-gradient-to-br from-slate-100 to-blue-50 dark:from-slate-800 dark:to-slate-900 aspect-video">
                <img
                  src={heroShowcaseImg}
                  alt="Forma Studio web and mobile app builder showcase"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="px-2 pt-2.5 pb-1 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">{t.heroVisualCaption}</span>
                <span dir="ltr" className="font-mono text-[11px] text-slate-400 shrink-0 hidden sm:inline">
                  /site-name
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Platform Capabilities Strip */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-slate-200 dark:divide-slate-800">
          {t.metricsStrip(feePercent).map((metric) => (
            <div key={metric.label} className="py-5 px-3 sm:px-5 space-y-1">
              <div dir="ltr" className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {metric.value}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                {metric.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Product Walkthrough Video Section */}
      <section id="demo-video" className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {t.videoTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.videoSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span dir="ltr" className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {t.videoMeta}
              </span>
              <a
                href="/videos/forma-studio-demo.mp4"
                download="forma-studio-demo.mp4"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 rounded-xl transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {t.videoDownload}
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-sm max-w-5xl mx-auto">
            <video
              controls
              playsInline
              preload="metadata"
              poster="/videos/forma-studio-demo-poster.jpg"
              aria-label={t.videoTitle}
              className="w-full h-auto rounded-xl aspect-video bg-slate-950 block"
            >
              <source src="/videos/forma-studio-demo.mp4" type="video/mp4" />
              {t.videoFallback}
            </video>
          </div>
        </div>
      </section>

      {/* Live Marketplace Showcase */}
      <section className="max-w-7xl mx-auto px-4 lg:px-8 py-12 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {t.marketTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t.marketSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Filter home marketplace"
              className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg"
            >
              {(
                [
                  { id: 'all', label: t.filterAll },
                  { id: 'web', label: t.filterWeb },
                  { id: 'mobile', label: t.filterMobile },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    filter === item.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenMarketplace}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 rounded-lg transition-colors"
            >
              <Store className="w-3.5 h-3.5" aria-hidden="true" />
              {t.viewAllMarket}
            </button>
          </div>
        </div>

        {loadingMarket ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-3 animate-pulse"
              >
                <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-3 w-1/2 bg-slate-100 dark:bg-slate-800/70 rounded" />
                <div className="h-10 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
              </div>
            ))}
          </div>
        ) : marketError ? (
          <div className="border border-red-200 dark:border-red-900/60 rounded-xl bg-red-50/70 dark:bg-red-950/40 p-6 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-red-800 dark:text-red-300">{t.loadError}</span>
            <button
              type="button"
              onClick={() => void loadMarketplace()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              {t.retryLabel}
            </button>
          </div>
        ) : visibleApps.length === 0 ? (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.emptyMarket}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleApps.map((appItem) => {
              const isPaid = appItem.priceCents > 0;
              return (
                <article
                  key={appItem.slug}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <h3 dir="auto" className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                        {appItem.name}
                      </h3>
                      <span
                        className={`font-display text-sm font-bold tabular-nums shrink-0 ${
                          isPaid ? 'text-slate-900 dark:text-white' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isPaid ? formatCents(appItem.priceCents) : t.freeLabel}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{appItem.target === 'mobile' ? t.filterMobile : t.filterWeb}</span>
                      <span aria-hidden="true">·</span>
                      <span>{appItem.creatorName}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {appItem.salesCount}{' '}
                        {lang === 'ar'
                          ? appItem.salesCount === 1
                            ? 'مبيعة'
                            : 'مبيعات'
                          : appItem.salesCount === 1
                            ? 'sale'
                            : 'sales'}
                      </span>
                      {(appItem.reviewsCount ?? 0) > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
                            <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                            {(appItem.avgRating ?? 0).toFixed(1)} ({appItem.reviewsCount})
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(appItem.publishedAt, undefined, lang)}</span>
                    </div>

                    <p dir="auto" className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                      {appItem.summary}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5">
                      {isPaid ? (
                        <button
                          type="button"
                          onClick={onOpenMarketplace}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                          {t.unlockPaid} ({formatCents(appItem.priceCents)})
                        </button>
                      ) : (
                        <a
                          href={`/${appItem.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                        >
                          {t.openFree}
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => onRemixIdea(appItem.name, appItem.summary, appItem.target)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Wand2 className="w-3 h-3" aria-hidden="true" />
                        {t.remixIdea}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCopySiteLink(appItem.slug)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                    >
                      {copiedSlug === appItem.slug ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          {t.copiedLink}
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          {t.copyLink}
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3-Step Workflow Section */}
      <section className="bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12 space-y-6">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {t.howTitle}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {t.steps.map((step) => (
              <div
                key={step.num}
                className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/60 dark:bg-slate-950/60 p-5 space-y-2.5"
              >
                <div className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                  {step.num}
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {step.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive AI Customer Service Band */}
      <section className="max-w-7xl mx-auto px-4 lg:px-8 py-12">
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              <span>{t.supportBadge}</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {t.supportTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.supportDesc}
            </p>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <form onSubmit={handleQuickAskSubmit} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                aria-label="Ask website AI customer support"
                value={quickQuestion}
                onChange={(e) => setQuickQuestion(e.target.value)}
                placeholder={t.supportInputPlaceholder}
                className="flex-1 px-4 py-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                {t.supportSend}
              </button>
            </form>

            <div className="space-y-1.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.supportQuickLabel}</div>
              <div className="flex flex-wrap gap-2">
                {t.supportQuickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onOpenSupport(q)}
                    className="px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors text-start"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 pb-20 sm:pb-8">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
              <img
                src={formaIconImg}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-md object-cover shrink-0 shadow-xs"
              />
              <span>Forma Studio</span>
            </div>
            <p>{t.footerTagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={onEnterStudio}
              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white whitespace-nowrap transition-colors"
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'ar' ? 'الاستوديو' : 'Studio'}
            </button>
            <button
              type="button"
              onClick={() => onOpenTemplates('all')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap transition-colors"
            >
              {lang === 'ar' ? 'القوالب' : 'Templates'}
            </button>
            <button
              type="button"
              onClick={onOpenMarketplace}
              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'ar' ? 'المتجر' : 'Marketplace'}
            </button>
            <button
              type="button"
              onClick={onOpenWallet}
              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'ar' ? 'المحفظة والبطاقات' : 'Wallet'}
            </button>
            <button
              type="button"
              onClick={() => onOpenSupport()}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {lang === 'ar' ? 'خدمة العملاء' : 'AI Support'}
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-3 pb-6 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {lang === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {lang === 'ar' ? 'الشروط والأحكام' : 'Terms of Service'}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('refunds')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {lang === 'ar' ? 'الاسترجاع والأرباح' : 'Refunds & Payouts'}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('about')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {lang === 'ar' ? 'من نحن والتواصل' : 'About & Contact'}
            </button>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Sitemap
            </a>
          </div>
          <span>© {new Date().getFullYear()} Forma Studio</span>
        </div>
      </footer>
    </div>
  );
}
