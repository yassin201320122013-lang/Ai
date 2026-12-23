import { useEffect, useState } from 'react';
import { FileText, MessageSquare, RotateCcw, Shield, Sparkles, X } from 'lucide-react';
import type { SiteLang } from './WebsiteHome';

export type LegalTab = 'privacy' | 'terms' | 'refunds' | 'about';

interface LegalModalProps {
  isOpen: boolean;
  initialTab: LegalTab;
  lang: SiteLang;
  onClose: () => void;
  onOpenSupport: () => void;
}

const LEGAL_SECTIONS = {
  ar: {
    title: 'السياسات والثقة والخصوصية',
    subtitle: 'اتفاقيات واضحة وشفافة تحمي منشئي التطبيقات والمشترين على منصة Forma Studio.',
    contactSupport: 'تواصل مع خدمة العملاء',
    close: 'إغلاق',
    tabs: [
      { id: 'privacy' as const, label: 'سياسة الخصوصية', icon: Shield },
      { id: 'terms' as const, label: 'الشروط والأحكام', icon: FileText },
      { id: 'refunds' as const, label: 'الاسترجاع والأرباح', icon: RotateCcw },
      { id: 'about' as const, label: 'من نحن والتواصل', icon: Sparkles },
    ],
    content: {
      privacy: [
        {
          heading: '١. البيانات التي نحفظها ولماذا',
          body: 'نحفظ مشاريعك وتفضيلات المظهر واللغة في السحابة الخاصة بحسابك لتتمكن من إكمال العمل من أي جهاز. بيانات بطاقات السحب تُحفظ بشكل مقنّع (آخر ٤ أرقام فقط) ولا يتم تخزين رقم البطاقة الكامل أو رمز CVV إطلاقاً.',
        },
        {
          heading: '٢. الروابط المنشورة والملكية',
          body: 'تبقى ملكية الكود والتصاميم التي تنشئها عبر Forma Studio لك بالكامل. عند ربط حسابك، يُحصر تعديل أو حذف أو ربط نطاق مواقعك المنشورة بصاحب الحساب فقط عبر التحقق التشفيري من الهوية.',
        },
        {
          heading: '٣. البريد الإلكتروني والتنبيهات',
          body: 'تُستخدم عناوين البريد الإلكتروني لإرسال إيصالات الشراء وروابط فتح المنتجات وتحديثات التذاكر وإشعارات المبيعات والسحب فقط، ويمكنك التحكم بكل نوع من تفضيلات الإشعارات أو إيقافه في أي لحظة.',
        },
      ],
      terms: [
        {
          heading: '١. استخدام الاستوديو والنشر',
          body: 'النشر إلى رابط عام باسم الموقع مجاني تماماً ولا يتطلب إضافة بطاقة بنكية. يلتزم المنشئ بأن لا تتضمن التطبيقات المنشورة محتوى مخالفاً للقوانين أو برمجيات خبيثة أو انتحالاً لهوية أطراف أخرى.',
        },
        {
          heading: '٢. النطاقات المخصصة (Custom Domains)',
          body: 'يمكن لملّاك المواقع ربط نطاقاتهم الخاصة بعد التحقق من ملكية النطاق عبر سجلات DNS (CNAME و TXT). تحتفظ المنصة بحق تعليق أي نطاق لا يجتاز التحقق أو يسيء الاستخدام.',
        },
        {
          heading: '٣. حماية الدفع عبر Stripe Webhook',
          body: 'يتم تأكيد عمليات الدفع الحية عبر Stripe Checkout والتحقق الآلي من تواقيع Webhook لضمان فتح المنتج للمشتري فوراً وتسجيل حصة المنشئ دون تكرار.',
        },
      ],
      refunds: [
        {
          heading: '١. تقسيم الأرباح والعمولة',
          body: 'يحصل منشئ التطبيق على النسبة الأكبر من كل عملية بيع (افتراضياً 85% للمنشئ و15% رسوم تشغيل المنصة)، وتُضاف الأرباح إلى المحفظة فور تأكيد الدفع.',
        },
        {
          heading: '٢. سياسة الاسترجاع للمشترين',
          body: 'نظراً لأن المنتجات رقمية وتُفتح بروابط فورية، يحق للمشتري طلب مراجعة واسترجاع خلال 7 أيام عبر تذاكر الدعم في حال وجود خلل تقني جوهري في التطبيق لم يتم إصلاحه أو عدم مطابقة الوصف المنشور.',
        },
        {
          heading: '٣. السحب وتحويل الرصيد',
          body: 'يمكن لأي منشئ أو لمالك المنصة سحب الرصيد المتاح في المحفظة في أي وقت عبر البطاقة المحفوظة أو وسيلة التحويل المعتمدة مع إصدار مرجع عملية (WD-) وإيصال بريدي.',
        },
      ],
      about: [
        {
          heading: 'عن Forma Studio',
          body: 'منصة متكاملة لبناء مواقع الويب وتطبيقات الجوال التفاعلية بالذكاء الاصطناعي، مع محرر بصري مباشر، تصدير مشروع متكامل (HTML و ZIP)، نشر فوري، متجر وتقييمات، ومحفظة أرباح وخدمة عملاء ذكية 24/7.',
        },
        {
          heading: 'التواصل والدعم الرسمي',
          body: 'للاستفسارات التجارية أو طلبات الاسترجاع أو الدعم التقني، يمكنك استخدام خدمة العملاء بالذكاء الاصطناعي على مدار الساعة أو فتح تذكرة رسمية موثقة برقم مرجعي، أو التواصل مع إدارة المنصة: yassinhelal2001@gmail.com.',
        },
      ],
    },
  },
  en: {
    title: 'Trust, Legal & Policies',
    subtitle: 'Clear agreements protecting app creators, site owners, and buyers on Forma Studio.',
    contactSupport: 'Contact Customer Support',
    close: 'Close',
    tabs: [
      { id: 'privacy' as const, label: 'Privacy Policy', icon: Shield },
      { id: 'terms' as const, label: 'Terms of Service', icon: FileText },
      { id: 'refunds' as const, label: 'Refunds & Payouts', icon: RotateCcw },
      { id: 'about' as const, label: 'About & Contact', icon: Sparkles },
    ],
    content: {
      privacy: [
        {
          heading: '1. Data We Store & Security',
          body: 'Your studio projects and UI preferences sync securely to your authenticated workspace. Payout cards only store masked last-4 digits and expiry metadata — full card numbers and CVVs are never persisted.',
        },
        {
          heading: '2. Ownership & Cryptographic Access',
          body: 'You retain 100% ownership of websites and apps you create and export. Signed-in creators have cryptographic ID-token verification protecting site updates, custom domain binding, and deletions.',
        },
        {
          heading: '3. Transactional Emails & Preferences',
          body: 'Email addresses are used solely for purchase receipts, unlock links, sales alerts, payout confirmations, and support ticket updates. Each category can be toggled off anytime in Notification Preferences.',
        },
      ],
      terms: [
        {
          heading: '1. Studio Publishing & Acceptable Use',
          body: 'Publishing websites to shareable live URLs is free with no credit card required. Creators agree not to publish deceptive, abusive, or unlawful web pages.',
        },
        {
          heading: '2. Custom Domain Binding',
          body: 'Site owners may connect external domains by configuring DNS CNAME and _forma-verify TXT records. Unverified domains will not activate live custom routing.',
        },
        {
          heading: '3. Automated Payment Confirmation',
          body: 'Live payments processed via Stripe Checkout are verified server-side and idempotently confirmed through signed Stripe Webhook events before unlocking buyer access.',
        },
      ],
      refunds: [
        {
          heading: '1. Transparent Revenue Split',
          body: 'Creators earn their net share automatically (default 85% creator / 15% platform fee) upon confirmed purchase.',
        },
        {
          heading: '2. Buyer Refund Eligibility',
          body: 'Because published apps deliver instant digital unlock links, buyers may request a refund within 7 days via a Support Ticket if the app fails to function as described and the issue remains unresolved.',
        },
        {
          heading: '3. Creator & Owner Withdrawals',
          body: 'Available wallet balances can be withdrawn anytime to a saved payout card or method with a tracked WD- reference and receipt notification.',
        },
      ],
      about: [
        {
          heading: 'About Forma Studio',
          body: 'Forma Studio empowers builders to go from natural-language ideas to visually edited, SEO-ready websites and mobile apps with ZIP export, custom domains, marketplace reviews, Stripe-ready sales, and 24/7 AI support.',
        },
        {
          heading: 'Official Contact',
          body: 'Reach our 24/7 AI Customer Service Desk for instant assistance, open a tracked support ticket, or contact platform administration at yassinhelal2001@gmail.com.',
        },
      ],
    },
  },
};

export function LegalModal({
  isOpen,
  initialTab,
  lang,
  onClose,
  onOpenSupport,
}: LegalModalProps) {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const t = LEGAL_SECTIONS[lang];
  const isAr = lang === 'ar';
  const sections = t.content[activeTab];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {t.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5 shrink-0">
          {t.tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {sections.map((section) => (
            <div
              key={section.heading}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-1.5"
            >
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {section.heading}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {section.body}
              </p>
            </div>
          ))}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSupport();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            {t.contactSupport}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}
