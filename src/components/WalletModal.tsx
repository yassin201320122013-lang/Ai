import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  Check,
  CreditCard,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { PayoutRequest, UserWalletSummary, WalletCard } from '../types/studio';
import type { SiteLang } from './WebsiteHome';
import { formatCents, parseUsdToCents, validatePayoutInput } from '../utils/monetizationLogic';
import { formatRelativeTime } from '../utils/studioLogic';
import {
  detectCardBrand,
  formatCardNumberInput,
  validateCardInput,
} from '../utils/walletLogic';

interface KnownWalletItem extends UserWalletSummary {
  cardsCount: number;
}

interface WalletModalProps {
  isOpen: boolean;
  lang: SiteLang;
  initialEmail?: string;
  onClose: () => void;
  onOpenMarketplace?: () => void;
}

const COPY = {
  ar: {
    title: 'المحفظة والبطاقات',
    subtitle: 'محفظة متكاملة لكل المستخدمين — أضف بطاقتك واسحب أرباحك في أي وقت، والنشر يعمل مجاناً بدون بطاقة',
    noCardNotice: 'النشر متاح مجاناً للجميع حالياً بدون الحاجة لإضافة أي بطاقة. إضافة البطاقة في المحفظة اختيارية لاستلام السحوبات.',
    accountLabel: 'حساب المحفظة (متاح لكل المستخدمين)',
    switchEmailPlaceholder: 'أدخل بريدك الإلكتروني (مثال: user@example.com)',
    loadWallet: 'فتح المحفظة',
    ownerBadge: 'محفظة مالك المنصة (15%)',
    creatorBadge: 'محفظة مستخدم ومنشئ (85%)',
    available: 'الرصيد المتاح للسحب',
    totalEarned: 'إجمالي الأرباح',
    withdrawn: 'إجمالي المسحوبات',
    cardsTitle: 'البطاقات المربوطة بالمحفظة',
    addCardBtn: 'إضافة بطاقة جديدة',
    hideAddCard: 'إلغاء',
    holderLabel: 'الاسم على البطاقة',
    holderPlaceholder: 'Yassin Helal',
    cardNumberLabel: 'رقم البطاقة (Visa / Mastercard)',
    expMonthLabel: 'الشهر (MM)',
    expYearLabel: 'السنة (YY)',
    cardNickLabel: 'تسمية البطاقة (اختياري)',
    cardNickPlaceholder: 'مثال: بطاقة السحب الرئيسية',
    saveCardBtn: 'حفظ البطاقة في المحفظة',
    savingCard: 'جاري الربط...',
    noCards: 'لا توجد بطاقات مربوطة في هذه المحفظة حالياً. يمكنك إضافة بطاقة الآن أو النشر مجاناً بدونها.',
    defaultTag: 'الافتراضية',
    setDefault: 'تعيين كافتراضية',
    removeCard: 'حذف البطاقة',
    withdrawTitle: 'سحب الرصيد للبطاقة — في أي وقت',
    withdrawDesc: 'اسحب أرباحك متى أردت إلى بطاقتك المربوطة أو عبر IBAN / PayPal بدون قيود.',
    selectCardLabel: 'البطاقة أو وسيلة السحب',
    useCustomMethod: 'وسيلة أخرى بدون بطاقة (IBAN / PayPal)',
    customMethodPlaceholder: 'أدخل رقم IBAN أو حساب PayPal أو زين كاش',
    amountLabel: 'المبلغ بالدولار (USD)',
    withdrawAll: 'سحب كل الرصيد',
    withdrawBtn: 'سحب إلى البطاقة الآن',
    withdrawing: 'جاري السحب...',
    zeroBalanceHint: 'رصيدك المتاح $0.00 حالياً. يمكنك تحقيق أرباح من بيع التطبيقات في المتجر ثم سحبها لبطاقتك في أي لحظة.',
    openMarket: 'تصفح المتجر والمبيعات',
    historyTitle: 'سجل عمليات السحب',
    noHistory: 'لا توجد عمليات سحب سابقة لهذا الحساب.',
    completedStatus: 'تم السحب',
    securityFooter: 'تشفير كامل: يتم حفظ آخر 4 أرقام فقط وتوكين السحب، ولا يُخزَّن رقم البطاقة الكامل أو CVV.',
  },
  en: {
    title: 'Multi-User Wallet, Cards & Instant Withdrawals',
    subtitle: 'Wallet for every user — link a payout card and withdraw earnings anytime. Publishing works free with zero card required.',
    noCardNotice: 'Publishing websites & apps is 100% free right now with no card required. Linking a card here is optional for withdrawing earnings.',
    accountLabel: 'Wallet Account (Open to All Users)',
    switchEmailPlaceholder: 'Enter any user email (e.g., user@example.com)',
    loadWallet: 'Open Wallet',
    ownerBadge: 'Platform Owner Wallet (15%)',
    creatorBadge: 'User & Creator Wallet (85%)',
    available: 'Available Balance',
    totalEarned: 'Total Earned',
    withdrawn: 'Total Withdrawn',
    cardsTitle: 'Linked Payout Cards',
    addCardBtn: 'Add Card',
    hideAddCard: 'Cancel',
    holderLabel: 'Cardholder Name',
    holderPlaceholder: 'Yassin Helal',
    cardNumberLabel: 'Card Number (Visa / Mastercard)',
    expMonthLabel: 'Month (MM)',
    expYearLabel: 'Year (YY)',
    cardNickLabel: 'Card Label (Optional)',
    cardNickPlaceholder: 'e.g., Primary Debit Card',
    saveCardBtn: 'Save Card to Wallet',
    savingCard: 'Saving...',
    noCards: 'No cards linked to this wallet yet. Link a card anytime or continue publishing free without one.',
    defaultTag: 'Default',
    setDefault: 'Make Default',
    removeCard: 'Remove card',
    withdrawTitle: 'Withdraw to Card — Anytime',
    withdrawDesc: 'Withdraw your available balance anytime to any linked card or custom payout destination.',
    selectCardLabel: 'Destination Card / Method',
    useCustomMethod: 'Other method without card (IBAN / PayPal)',
    customMethodPlaceholder: 'Enter PayPal email, IBAN, or wallet handle',
    amountLabel: 'Amount (USD)',
    withdrawAll: 'Withdraw All',
    withdrawBtn: 'Withdraw to Card Now',
    withdrawing: 'Processing...',
    zeroBalanceHint: 'Available balance is $0.00. Earn from paid app sales in the Marketplace and withdraw anytime to your card.',
    openMarket: 'Open Marketplace',
    historyTitle: 'Withdrawal History',
    noHistory: 'No withdrawals yet for this account.',
    completedStatus: 'Completed',
    securityFooter: 'Card privacy safeguard: only the card brand and last 4 digits are stored; full PAN and CVV are never saved.',
  },
};

export function WalletModal({
  isOpen,
  lang,
  initialEmail,
  onClose,
  onOpenMarketplace,
}: WalletModalProps) {
  const isAr = lang === 'ar';
  const t = COPY[lang];

  const [activeEmail, setActiveEmail] = useState(initialEmail || 'yassinhelal2001@gmail.com');
  const [emailInput, setEmailInput] = useState(initialEmail || 'yassinhelal2001@gmail.com');
  const [wallet, setWallet] = useState<UserWalletSummary | null>(null);
  const [cards, setCards] = useState<WalletCard[]>([]);
  const [withdrawals, setWithdrawals] = useState<PayoutRequest[]>([]);
  const [knownWallets, setKnownWallets] = useState<KnownWalletItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Add Card form
  const [showAddCard, setShowAddCard] = useState(false);
  const [holderName, setHolderName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiryMonth, setExpiryMonth] = useState('12');
  const [expiryYear, setExpiryYear] = useState('28');
  const [cardLabel, setCardLabel] = useState('');
  const [savingCard, setSavingCard] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);
  const [cardSuccess, setCardSuccess] = useState<string | null>(null);

  // Withdraw form
  const [selectedCardId, setSelectedCardId] = useState<string>('');
  const [customMethod, setCustomMethod] = useState('');
  const [withdrawUsd, setWithdrawUsd] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);

  const loadWallet = useCallback(async (targetEmail: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/wallet?email=${encodeURIComponent(targetEmail.trim())}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        wallet: UserWalletSummary;
        cards: WalletCard[];
        withdrawals: PayoutRequest[];
        knownWallets: KnownWalletItem[];
      };
      setWallet(data.wallet);
      setCards(data.cards);
      setWithdrawals(data.withdrawals);
      setKnownWallets(data.knownWallets);

      const defCard = data.cards.find((c) => c.isDefault) || data.cards[0];
      setSelectedCardId(defCard ? defCard.id : '');
      if (data.wallet.availableCents >= 100) {
        setWithdrawUsd((data.wallet.availableCents / 100).toFixed(2));
      } else {
        setWithdrawUsd('');
      }
    } catch {
      // Keep current state on transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setCardError(null);
      setCardSuccess(null);
      setWithdrawError(null);
      setWithdrawSuccess(null);
      void loadWallet(activeEmail);
    }
  }, [isOpen, activeEmail, loadWallet]);

  if (!isOpen) return null;

  const handleSwitchWallet = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setCardError(isAr ? 'أدخل بريداً إلكترونياً صحيحاً لفتح المحفظة.' : 'Enter a valid email address.');
      return;
    }
    setCardError(null);
    setWithdrawError(null);
    setActiveEmail(trimmed);
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCardInput({
      userEmail: activeEmail,
      holderName,
      cardNumber,
      expiryMonth,
      expiryYear,
    });
    if (!check.valid) {
      setCardError(check.error || 'Invalid card details.');
      return;
    }

    setCardError(null);
    setCardSuccess(null);
    setSavingCard(true);
    try {
      const res = await fetch('/api/wallet/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: activeEmail,
          holderName: holderName.trim(),
          cardNumber,
          expiryMonth,
          expiryYear,
          label: cardLabel.trim(),
        }),
      });
      const data = (await res.json()) as { card?: WalletCard; error?: string };
      if (!res.ok || !data.card) {
        setCardError(data.error || 'Failed to save card.');
        return;
      }
      setCardSuccess(
        isAr
          ? `تم ربط البطاقة ${data.card.brand} •••• ${data.card.last4} بالمحفظة بنجاح.`
          : `Linked ${data.card.brand} •••• ${data.card.last4} to wallet.`,
      );
      setHolderName('');
      setCardNumber('');
      setCardLabel('');
      setShowAddCard(false);
      await loadWallet(activeEmail);
    } catch {
      setCardError('Unable to reach wallet server.');
    } finally {
      setSavingCard(false);
    }
  };

  const handleSetDefaultCard = async (cardId: string) => {
    setCardError(null);
    try {
      const res = await fetch(`/api/wallet/cards/${encodeURIComponent(cardId)}/default`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail: activeEmail }),
      });
      if (res.ok) {
        setSelectedCardId(cardId);
        await loadWallet(activeEmail);
      }
    } catch {
      setCardError('Could not update default card.');
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    setCardError(null);
    try {
      const res = await fetch(
        `/api/wallet/cards/${encodeURIComponent(cardId)}?email=${encodeURIComponent(activeEmail)}`,
        { method: 'DELETE' },
      );
      if (res.ok) {
        await loadWallet(activeEmail);
      }
    } catch {
      setCardError('Could not remove card.');
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const availableCents = wallet?.availableCents ?? 0;
    const amountCents = parseUsdToCents(withdrawUsd);
    const chosenCard = cards.find((c) => c.id === selectedCardId);
    const resolvedMethod = chosenCard
      ? `${chosenCard.brand} •••• ${chosenCard.last4}`
      : customMethod.trim();

    const check = validatePayoutInput({
      creatorEmail: activeEmail,
      payoutMethod: resolvedMethod,
      amountCents,
      availableCents,
    });
    if (!check.valid) {
      setWithdrawError(check.error || 'Check withdrawal amount and card.');
      return;
    }

    setWithdrawError(null);
    setWithdrawSuccess(null);
    setWithdrawing(true);
    try {
      const res = await fetch('/api/wallet/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: activeEmail,
          cardId: chosenCard?.id || undefined,
          payoutMethod: chosenCard ? undefined : customMethod.trim(),
          amountCents,
        }),
      });
      const data = (await res.json()) as {
        payout?: PayoutRequest;
        error?: string;
      };
      if (!res.ok || !data.payout) {
        setWithdrawError(data.error || 'Withdrawal failed.');
        return;
      }

      setWithdrawSuccess(
        isAr
          ? `تم سحب ${formatCents(data.payout.amountCents)} بنجاح إلى ${data.payout.payoutMethod} (مرجع ${data.payout.reference}).`
          : `Withdrew ${formatCents(data.payout.amountCents)} to ${data.payout.payoutMethod} (Ref ${data.payout.reference}).`,
      );
      setCustomMethod('');
      await loadWallet(activeEmail);
    } catch {
      setWithdrawError('Unable to reach withdrawal endpoint.');
    } finally {
      setWithdrawing(false);
    }
  };

  const liveBrand = detectCardBrand(cardNumber);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-heading"
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-lg">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <h2 id="wallet-heading" className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                {t.title}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet"
            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 bg-slate-50/50 dark:bg-slate-950/60 flex-1">
          {/* No-card publishing reassurance */}
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950 dark:text-emerald-200">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{t.noCardNotice}</span>
            </div>
          </div>

          {/* User Switcher Bar (All Users) */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="wallet-user-email" className="text-xs font-semibold text-slate-900 dark:text-white">
                {t.accountLabel}
              </label>
              {wallet && (
                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-md ${
                    wallet.isPlatformOwner
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {wallet.isPlatformOwner ? t.ownerBadge : t.creatorBadge}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5">
                <select
                  aria-label="Select existing user wallet"
                  value={
                    knownWallets.some(
                      (k) => k.userEmail.toLowerCase() === activeEmail.toLowerCase(),
                    )
                      ? knownWallets.find(
                          (k) => k.userEmail.toLowerCase() === activeEmail.toLowerCase(),
                        )?.userEmail
                      : ''
                  }
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setEmailInput(e.target.value);
                    setActiveEmail(e.target.value);
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  {knownWallets.map((kw) => (
                    <option key={kw.userEmail} value={kw.userEmail}>
                      {kw.userEmail} ({formatCents(kw.availableCents)})
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleSwitchWallet} className="md:col-span-7 flex gap-2">
                <input
                  id="wallet-user-email"
                  type="email"
                  dir="ltr"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder={t.switchEmailPlaceholder}
                  className="flex-1 px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {t.loadWallet}
                </button>
              </form>
            </div>
          </div>

          {/* 3-Column Balance Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.available}</div>
              <div className="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                {loading && !wallet ? '...' : formatCents(wallet?.availableCents ?? 0)}
              </div>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.totalEarned}</div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {loading && !wallet ? '...' : formatCents(wallet?.totalEarnedCents ?? 0)}
              </div>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.withdrawn}</div>
              <div className="font-display text-2xl font-bold text-blue-700 dark:text-blue-400 mt-1">
                {loading && !wallet ? '...' : formatCents(wallet?.withdrawnCents ?? 0)}
              </div>
            </div>
          </div>

          {/* Main 2-Column Area: Linked Cards + Withdraw Anytime */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Cards Column (7 cols) */}
            <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span>
                    {t.cardsTitle} ({cards.length})
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddCard((prev) => !prev);
                    setCardError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  {showAddCard ? t.hideAddCard : t.addCardBtn}
                </button>
              </div>

              {cardError && (
                <div role="alert" className="flex items-start gap-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{cardError}</span>
                </div>
              )}

              {cardSuccess && (
                <div role="status" className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3">
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{cardSuccess}</span>
                </div>
              )}

              {showAddCard && (
                <form
                  onSubmit={(e) => void handleAddCard(e)}
                  className="border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="card-holder" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {t.holderLabel}
                      </label>
                      <input
                        id="card-holder"
                        type="text"
                        value={holderName}
                        onChange={(e) => setHolderName(e.target.value)}
                        placeholder={t.holderPlaceholder}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="card-label" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {t.cardNickLabel}
                      </label>
                      <input
                        id="card-label"
                        type="text"
                        value={cardLabel}
                        onChange={(e) => setCardLabel(e.target.value)}
                        placeholder={t.cardNickPlaceholder}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="card-number" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t.cardNumberLabel}
                      </label>
                      <span className="text-[11px] font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {liveBrand}
                      </span>
                    </div>
                    <input
                      id="card-number"
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      autoComplete="cc-number"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumberInput(e.target.value))}
                      placeholder="4111 1111 1111 4242"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="card-exp-month" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {t.expMonthLabel}
                      </label>
                      <input
                        id="card-exp-month"
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        maxLength={2}
                        value={expiryMonth}
                        onChange={(e) => setExpiryMonth(e.target.value.replace(/\D/g, '').slice(0, 2))}
                        placeholder="12"
                        className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="card-exp-year" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {t.expYearLabel}
                      </label>
                      <input
                        id="card-exp-year"
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        maxLength={4}
                        value={expiryYear}
                        onChange={(e) => setExpiryYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="28"
                        className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingCard}
                    className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 rounded-lg transition-colors"
                  >
                    {savingCard ? t.savingCard : t.saveCardBtn}
                  </button>
                </form>
              )}

              {cards.length === 0 ? (
                <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t.noCards}
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {cards.map((card) => (
                    <li
                      key={card.id}
                      className={`border rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                        card.isDefault
                          ? 'border-blue-300 dark:border-blue-700 bg-blue-50/40 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 dark:text-white px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">
                            {card.brand}
                          </span>
                          <span dir="ltr" className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                            {card.maskedNumber}
                          </span>
                          {card.isDefault && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                              <Star className="w-3 h-3 fill-blue-600 text-blue-600 dark:fill-blue-400 dark:text-blue-400" aria-hidden="true" />
                              {t.defaultTag}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {card.holderName}
                          {card.label ? ` · ${card.label}` : ''} · {card.expiryMonth}/{card.expiryYear}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!card.isDefault && (
                          <button
                            type="button"
                            onClick={() => void handleSetDefaultCard(card.id)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors"
                          >
                            {t.setDefault}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteCard(card.id)}
                          aria-label={`${t.removeCard} ${card.maskedNumber}`}
                          className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">{t.securityFooter}</p>
            </div>

            {/* Withdraw Column (5 cols) */}
            <form
              onSubmit={(e) => void handleWithdraw(e)}
              className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-3.5"
            >
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ArrowDownToLine className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>{t.withdrawTitle}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.withdrawDesc}</p>
              </div>

              <div>
                <label htmlFor="withdraw-card-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.selectCardLabel}
                </label>
                <select
                  id="withdraw-card-select"
                  value={selectedCardId}
                  onChange={(e) => setSelectedCardId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                >
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.brand} •••• {c.last4} ({c.expiryMonth}/{c.expiryYear})
                    </option>
                  ))}
                  <option value="">{t.useCustomMethod}</option>
                </select>
              </div>

              {!selectedCardId && (
                <div>
                  <label htmlFor="withdraw-custom-method" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.useCustomMethod}
                  </label>
                  <input
                    id="withdraw-custom-method"
                    type="text"
                    value={customMethod}
                    onChange={(e) => setCustomMethod(e.target.value)}
                    placeholder={t.customMethodPlaceholder}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="withdraw-amount" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t.amountLabel}
                  </label>
                  {(wallet?.availableCents ?? 0) >= 100 && (
                    <button
                      type="button"
                      onClick={() =>
                        setWithdrawUsd(((wallet?.availableCents ?? 0) / 100).toFixed(2))
                      }
                      className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      {t.withdrawAll} ({formatCents(wallet?.availableCents ?? 0)})
                    </button>
                  )}
                </div>
                <input
                  id="withdraw-amount"
                  type="number"
                  min={1}
                  step="0.01"
                  dir="ltr"
                  value={withdrawUsd}
                  onChange={(e) => setWithdrawUsd(e.target.value)}
                  placeholder="10.00"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              {withdrawError && (
                <div role="alert" className="flex items-start gap-1.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg p-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{withdrawError}</span>
                </div>
              )}

              {withdrawSuccess && (
                <div role="status" className="text-xs text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3">
                  {withdrawSuccess}
                </div>
              )}

              {(wallet?.availableCents ?? 0) < 100 && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
                  <p>{t.zeroBalanceHint}</p>
                  {onOpenMarketplace && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenMarketplace();
                      }}
                      className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      {t.openMarket}
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={withdrawing || (wallet?.availableCents ?? 0) < 100}
                className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 rounded-lg transition-colors"
              >
                {withdrawing ? t.withdrawing : t.withdrawBtn}
              </button>
            </form>
          </div>

          {/* Withdrawal History */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.historyTitle} ({withdrawals.length})
              </h3>
            </div>

            {withdrawals.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 dark:text-slate-400 text-center">{t.noHistory}</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {withdrawals.map((wd) => (
                  <li
                    key={wd.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="font-mono font-semibold text-slate-900 dark:text-white">
                        {wd.reference}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">{wd.payoutMethod}</span>
                      <span className="text-slate-400 dark:text-slate-500">· {formatRelativeTime(wd.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="text-slate-900 dark:text-white">{formatCents(wd.amountCents)}</span>
                      <span className="text-emerald-700 dark:text-emerald-400">· {t.completedStatus}</span>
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
