import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  Layers,
  MessageSquare,
  Play,
  Send,
  Sparkles,
  Store,
  Wallet,
} from 'lucide-react';
import type { AppTarget, PublishedApp } from '../types/studio';
import { formatCents } from '../utils/monetizationLogic';
import { formatRelativeTime } from '../utils/studioLogic';

export type SiteLang = 'ar' | 'en';

interface WebsiteHomeProps {
  lang: SiteLang;
  onEnterStudio: () => void;
  onOpenTemplates: (filter: AppTarget | 'all') => void;
  onOpenMarketplace: () => void;
  onOpenWallet: () => void;
  onOpenSupport: (initialQuestion?: string) => void;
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
      'اكتب فكرتك ليقوم الذكاء الاصطناعي ببناء موقع ويب متكامل أو تطبيق موبايل تفاعلي، ثم انشره برابط مباشر مجاني أو مدفوع مع خدمة عملاء ذكية ترد على زبائنك على مدار الساعة.',
    ctaPrimary: 'ابدأ التصميم في الاستوديو',
    ctaWallet: 'المحفظة والبطاقات',
    ctaSupport: 'خدمة العملاء AI',
    ctaWatchDemo: 'فيديو الشرح',
    videoTitle: 'شاهد كيف تعمل المنصة في دقيقة واحدة',
    videoSubtitle:
      'جولة عملية حقيقية توضّح الاستوديو الذكي، النشر الفوري بدون بطاقة، المتجر والأرباح، المحفظة لكل المستخدمين، وخدمة العملاء بالذكاء الاصطناعي.',
    videoMeta: '1280×720 HD · MP4 · 58s · 2.1 MB',
    videoDownload: 'تحميل الفيديو للنشر (MP4)',
    videoFallback: 'متصفحك لا يدعم تشغيل الفيديو مباشرة. يمكنك تحميل ملف MP4 من الزر أعلاه.',
    trustStats: (feePct: number, appsCount: number) =>
      `نشر مجاني بدون بطاقة حالياً · محفظة لكل المستخدمين (${100 - feePct}% للمنشئ / ${feePct}% للمالك) · ${appsCount} تطبيق منشور`,
    heroVisualCaption: 'معاينة حية للويب والجوال · نشر بدون بطاقة · محفظة وسحب فوري وخدمة عملاء AI',
    marketTitle: 'المتجر والتطبيقات المنشورة',
    marketSubtitle: 'تصفّح المواقع والتطبيقات الجاهزة أو جرّب الشراء والفتح الفوري',
    viewAllMarket: 'فتح المتجر ولوحة الأرباح',
    filterAll: 'الكل',
    filterWeb: 'مواقع ويب',
    filterMobile: 'تطبيقات موبايل',
    freeLabel: 'مجاني',
    openFree: 'فتح الموقع',
    unlockPaid: 'شراء وفتح',
    previewLink: 'معاينة البوابة',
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
    videoTitle: 'See how Forma Studio works in under a minute',
    videoSubtitle:
      'A real walkthrough covering the precision AI builder, card-free publishing, marketplace revenue split, multi-user wallet, and 24/7 AI customer support.',
    videoMeta: '1280×720 HD · MP4 · 58s · 2.1 MB',
    videoDownload: 'Download Video (MP4)',
    videoFallback: 'Your browser cannot play this video inline. Use the download button above to save the MP4.',
    trustStats: (feePct: number, appsCount: number) =>
      `Free publishing with no card needed · Multi-user Wallet (${100 - feePct}% creator / ${feePct}% owner) · ${appsCount} live apps`,
    heroVisualCaption: 'Live Web & Mobile Preview · Card-Free Publishing · Multi-User Wallet & AI Support',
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
  onOpenTemplates,
  onOpenMarketplace,
  onOpenWallet,
  onOpenSupport,
}: WebsiteHomeProps) {
  const [apps, setApps] = useState<PublishedApp[]>([]);
  const [totals, setTotals] = useState<MarketplaceSummary>({
    totalApps: 0,
    paidApps: 0,
    totalSales: 0,
  });
  const [feePercent, setFeePercent] = useState(15);
  const [filter, setFilter] = useState<AppTarget | 'all'>('all');
  const [quickQuestion, setQuickQuestion] = useState('');

  useEffect(() => {
    fetch('/api/marketplace')
      .then((res) => res.json())
      .then(
        (data: {
          apps?: PublishedApp[];
          totals?: MarketplaceSummary;
          platformFeePercent?: number;
        }) => {
          if (Array.isArray(data.apps)) setApps(data.apps);
          if (data.totals) setTotals(data.totals);
          if (typeof data.platformFeePercent === 'number') {
            setFeePercent(data.platformFeePercent);
          }
        },
      )
      .catch(() => {});
  }, []);

  const t = COPY[lang];
  const isRtl = lang === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const visibleApps = apps
    .filter((a) => filter === 'all' || a.target === filter)
    .slice(0, 6);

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
      className="flex-1 overflow-y-auto bg-slate-50 text-slate-900"
    >
      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="text-xs font-semibold text-blue-700 tracking-wide">
              {t.eyebrow}
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.2]">
              {t.heroTitle}
            </h1>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              {t.heroDesc}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onEnterStudio}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                {t.ctaPrimary}
                <ArrowIcon className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenWallet}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-[13px] font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
              >
                <Wallet className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                {t.ctaWallet}
              </button>

              <button
                type="button"
                onClick={() => onOpenSupport()}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-[13px] font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
              >
                <Bot className="w-4 h-4 text-blue-600" aria-hidden="true" />
                {t.ctaSupport}
              </button>

              <a
                href="#demo-video"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-[13px] font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-blue-600" aria-hidden="true" />
                {t.ctaWatchDemo}
              </a>
            </div>

            <div className="pt-2 text-xs text-slate-500 tabular-nums leading-relaxed">
              {t.trustStats(feePercent, totals.totalApps || apps.length)}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 shadow-sm">
              <img
                src="/src/assets/images/forma_studio_hero_1797594741023.jpg"
                alt="Forma Studio web and mobile app builder showcase"
                className="w-full h-auto rounded-xl object-cover aspect-video bg-white"
              />
              <div className="px-2.5 pt-2.5 pb-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>{t.heroVisualCaption}</span>
                <span dir="ltr" className="font-mono text-[11px] text-slate-400 shrink-0">
                  /site-name
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product Walkthrough Video Section */}
      <section id="demo-video" className="bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                {t.videoTitle}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t.videoSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span dir="ltr" className="text-xs text-slate-500 tabular-nums">
                {t.videoMeta}
              </span>
              <a
                href="/videos/forma-studio-demo.mp4"
                download="forma-studio-demo.mp4"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {t.videoDownload}
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm max-w-5xl mx-auto">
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
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {t.marketTitle}
            </h2>
            <p className="text-sm text-slate-600 mt-1">{t.marketSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Filter home marketplace"
              className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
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
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenMarketplace}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
            >
              <Store className="w-3.5 h-3.5" aria-hidden="true" />
              {t.viewAllMarket}
            </button>
          </div>
        </div>

        {visibleApps.length === 0 ? (
          <div className="border border-slate-200 rounded-xl bg-white p-8 text-center text-sm text-slate-500">
            {t.emptyMarket}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleApps.map((appItem) => {
              const isPaid = appItem.priceCents > 0;
              return (
                <article
                  key={appItem.slug}
                  className="border border-slate-200 rounded-xl bg-white p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {appItem.name}
                      </h3>
                      <span
                        className={`font-display text-sm font-bold tabular-nums shrink-0 ${
                          isPaid ? 'text-slate-900' : 'text-emerald-700'
                        }`}
                      >
                        {isPaid ? formatCents(appItem.priceCents) : t.freeLabel}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 tabular-nums">
                      {appItem.target === 'mobile' ? t.filterMobile : t.filterWeb} · {appItem.creatorName} · {appItem.salesCount} {lang === 'ar' ? 'مبيعات' : 'sales'} · {formatRelativeTime(appItem.publishedAt)}
                    </div>

                    <p dir="auto" className="text-xs text-slate-600 leading-relaxed">
                      {appItem.summary}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    {isPaid ? (
                      <button
                        type="button"
                        onClick={onOpenMarketplace}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                      >
                        <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                        {t.unlockPaid} ({formatCents(appItem.priceCents)})
                      </button>
                    ) : (
                      <a
                        href={`/${appItem.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                      >
                        {t.openFree}
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}

                    <a
                      href={`/${appItem.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      {t.previewLink}
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3-Step Workflow Section */}
      <section className="bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12 space-y-6">
          <h2 className="font-display text-2xl font-bold text-slate-900">
            {t.howTitle}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {t.steps.map((step) => (
              <div
                key={step.num}
                className="border border-slate-200 rounded-xl bg-slate-50/60 p-5 space-y-2.5"
              >
                <div className="font-mono text-xs font-semibold text-blue-600 tabular-nums">
                  {step.num}
                </div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {step.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive AI Customer Service Band */}
      <section className="max-w-7xl mx-auto px-4 lg:px-8 py-12">
        <div className="border border-slate-200 rounded-2xl bg-white p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700">
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              <span>AI Customer Support</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {t.supportTitle}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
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
                className="flex-1 px-4 py-3 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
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
              <div className="text-xs text-slate-500">{t.supportQuickLabel}</div>
              <div className="flex flex-wrap gap-2">
                {t.supportQuickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onOpenSupport(q)}
                    className="px-3 py-1.5 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors text-start"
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
      <footer className="bg-white border-t border-slate-200 pb-16 sm:pb-6">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="space-y-1">
            <div className="font-display text-sm font-bold text-slate-900">
              Forma Studio
            </div>
            <p>{t.footerTagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium text-slate-600">
            <button
              type="button"
              onClick={onEnterStudio}
              className="inline-flex items-center gap-1 hover:text-slate-900"
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              Studio
            </button>
            <button
              type="button"
              onClick={() => onOpenTemplates('all')}
              className="hover:text-slate-900"
            >
              Templates
            </button>
            <button
              type="button"
              onClick={onOpenMarketplace}
              className="inline-flex items-center gap-1 hover:text-slate-900"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'ar' ? 'المتجر' : 'Marketplace'}
            </button>
            <button
              type="button"
              onClick={onOpenWallet}
              className="inline-flex items-center gap-1 hover:text-slate-900"
            >
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'ar' ? 'المحفظة والبطاقات' : 'Wallet'}
            </button>
            <button
              type="button"
              onClick={() => onOpenSupport()}
              className="hover:text-slate-900"
            >
              {lang === 'ar' ? 'خدمة العملاء' : 'AI Support'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
