import { FolderArchive, LogIn, LogOut, Moon, Sun } from 'lucide-react';
import formaIconImg from '../assets/images/forma_studio_icon_1797671116685.jpg';
import type { AppTarget } from '../types/studio';
import type { SiteLang } from './WebsiteHome';

interface TopBarUser {
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface TopBarProps {
  activePage: 'home' | 'studio';
  lang: SiteLang;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onGoHome: () => void;
  onFocusStudio: () => void;
  onOpenTemplates: (filter: AppTarget | 'all') => void;
  onOpenMarketplace: () => void;
  onOpenMySites: () => void;
  onOpenWallet: () => void;
  onOpenSupport: () => void;
  onExportHtml: () => void;
  onExportZip: () => void;
  canExport: boolean;
  user: TopBarUser | null;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function TopBar({
  activePage,
  lang,
  theme,
  onToggleTheme,
  onToggleLang,
  onGoHome,
  onFocusStudio,
  onOpenTemplates,
  onOpenMarketplace,
  onOpenMySites,
  onOpenWallet,
  onOpenSupport,
  onExportHtml,
  onExportZip,
  canExport,
  user,
  authBusy,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const isAr = lang === 'ar';
  const navBtnClass =
    'hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-blue-600 rounded';

  return (
    <header
      dir={isAr ? 'rtl' : 'ltr'}
      className="h-14 shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4"
    >
      <button
        type="button"
        onClick={onGoHome}
        className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded-lg"
      >
        <img
          src={formaIconImg}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="w-7 h-7 rounded-lg object-cover shrink-0 shadow-xs"
        />
        <span>Forma Studio</span>
      </button>

      <nav
        aria-label="Primary navigation"
        className="hidden md:flex items-center gap-4 lg:gap-5 text-sm font-medium text-slate-600 dark:text-slate-300"
      >
        <button
          type="button"
          onClick={onGoHome}
          className={`${navBtnClass} ${
            activePage === 'home' ? 'text-slate-900 dark:text-white font-semibold' : ''
          }`}
        >
          {isAr ? 'الموقع' : 'Home'}
        </button>
        <button
          type="button"
          onClick={onFocusStudio}
          className={`${navBtnClass} ${
            activePage === 'studio' ? 'text-slate-900 dark:text-white font-semibold' : ''
          }`}
        >
          {isAr ? 'الاستوديو' : 'Studio'}
        </button>
        <button type="button" onClick={onOpenMySites} className={navBtnClass}>
          {isAr ? 'مواقعي' : 'My Sites'}
        </button>
        <button
          type="button"
          onClick={() => onOpenTemplates('all')}
          className={navBtnClass}
        >
          {isAr ? 'القوالب' : 'Templates'}
        </button>
        <button type="button" onClick={onOpenMarketplace} className={navBtnClass}>
          {isAr ? 'المتجر' : 'Marketplace'}
        </button>
        <button type="button" onClick={onOpenWallet} className={navBtnClass}>
          {isAr ? 'المحفظة' : 'Wallet'}
        </button>
        <button type="button" onClick={onOpenSupport} className={navBtnClass}>
          {isAr ? 'الدعم' : 'Support'}
        </button>
      </nav>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? (isAr ? 'تفعيل الوضع الفاتح' : 'Switch to light mode') : (isAr ? 'تفعيل الوضع الداكن' : 'Switch to dark mode')}
          title={theme === 'dark' ? (isAr ? 'الوضع الفاتح' : 'Light mode') : (isAr ? 'الوضع الداكن' : 'Dark mode')}
          className="p-2 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors shrink-0"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleLang}
          aria-label="Switch language"
          className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {isAr ? 'EN' : 'عربي'}
        </button>

        {user ? (
          <button
            type="button"
            onClick={onSignOut}
            disabled={authBusy}
            title={isAr ? `تسجيل الخروج (${user.email || user.displayName || ''})` : `Sign out (${user.email || user.displayName || ''})`}
            aria-label={isAr ? 'تسجيل الخروج' : 'Sign out'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'User'}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover shrink-0"
              />
            ) : (
              <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="hidden xl:inline max-w-[96px] truncate">
              {user.displayName || user.email?.split('@')[0]}
            </span>
            <LogOut className="w-3.5 h-3.5 opacity-70 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            disabled={authBusy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{isAr ? 'دخول' : 'Sign In'}</span>
          </button>
        )}

        {activePage === 'home' ? (
          <button
            type="button"
            onClick={onFocusStudio}
            className="hidden sm:inline-flex px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isAr ? 'افتح الاستوديو' : 'Open Studio'}
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onExportZip}
              disabled={!canExport}
              title={isAr ? 'تصدير مشروع ZIP متكامل' : 'Export full project ZIP'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FolderArchive className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ZIP</span>
            </button>
            <button
              type="button"
              onClick={onExportHtml}
              disabled={!canExport}
              className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {isAr ? 'تصدير' : 'Export'}
              <span className="hidden sm:inline">{isAr ? ' HTML' : ' HTML'}</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
