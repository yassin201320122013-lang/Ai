import type { AppTarget } from '../types/studio';
import type { SiteLang } from './WebsiteHome';

interface TopBarProps {
  activePage: 'home' | 'studio';
  lang: SiteLang;
  onToggleLang: () => void;
  onGoHome: () => void;
  onFocusStudio: () => void;
  onOpenTemplates: (filter: AppTarget | 'all') => void;
  onOpenMarketplace: () => void;
  onOpenWallet: () => void;
  onOpenSupport: () => void;
  onExportHtml: () => void;
  canExport: boolean;
}

export function TopBar({
  activePage,
  lang,
  onToggleLang,
  onGoHome,
  onFocusStudio,
  onOpenTemplates,
  onOpenMarketplace,
  onOpenWallet,
  onOpenSupport,
  onExportHtml,
  canExport,
}: TopBarProps) {
  const isAr = lang === 'ar';

  return (
    <header
      dir={isAr ? 'rtl' : 'ltr'}
      className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-6"
    >
      <button
        type="button"
        onClick={onGoHome}
        className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded"
      >
        Forma Studio
      </button>

      <nav
        aria-label="Primary navigation"
        className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-600"
      >
        <button
          type="button"
          onClick={onGoHome}
          className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-blue-600 rounded ${
            activePage === 'home' ? 'text-slate-900 font-semibold' : ''
          }`}
        >
          {isAr ? 'الموقع' : 'Home'}
        </button>
        <button
          type="button"
          onClick={onFocusStudio}
          className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-blue-600 rounded ${
            activePage === 'studio' ? 'text-slate-900 font-semibold' : ''
          }`}
        >
          {isAr ? 'الاستوديو' : 'Studio'}
        </button>
        <button
          type="button"
          onClick={() => onOpenTemplates('all')}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
        >
          {isAr ? 'القوالب' : 'Templates'}
        </button>
        <button
          type="button"
          onClick={onOpenMarketplace}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
        >
          {isAr ? 'المتجر' : 'Marketplace'}
        </button>
        <button
          type="button"
          onClick={onOpenWallet}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
        >
          {isAr ? 'المحفظة والبطاقات' : 'Wallet'}
        </button>
        <button
          type="button"
          onClick={onOpenSupport}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
        >
          {isAr ? 'خدمة العملاء' : 'Support'}
        </button>
      </nav>

      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleLang}
          aria-label="Switch language"
          className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
        >
          {isAr ? 'EN' : 'عربي'}
        </button>

        {activePage === 'home' ? (
          <button
            type="button"
            onClick={onFocusStudio}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isAr ? 'افتح الاستوديو' : 'Open Studio'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onExportHtml}
            disabled={!canExport}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Export HTML
          </button>
        )}
      </div>
    </header>
  );
}
