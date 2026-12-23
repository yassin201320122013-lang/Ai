import { useState } from 'react';
import { Search, X } from 'lucide-react';
import type { AppTarget, StarterTemplate } from '../types/studio';
import { filterTemplates } from '../utils/studioLogic';

import type { SiteLang } from './WebsiteHome';

interface TemplatesModalProps {
  isOpen: boolean;
  lang?: SiteLang;
  templates: StarterTemplate[];
  initialFilter: AppTarget | 'all';
  onClose: () => void;
  onSelectTemplate: (template: StarterTemplate) => void;
}

export function TemplatesModal({
  isOpen,
  lang = 'en',
  templates,
  initialFilter,
  onClose,
  onSelectTemplate,
}: TemplatesModalProps) {
  const [filter, setFilter] = useState<AppTarget | 'all'>(initialFilter);
  const [query, setQuery] = useState('');

  if (!isOpen) {
    return null;
  }

  const isAr = lang === 'ar';
  const activeFilter = filter;
  const visibleTemplates = filterTemplates(templates, activeFilter, query);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="templates-heading"
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-lg">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2
              id="templates-heading"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              {isAr ? 'قوالب جاهزة للبدء' : 'Starter Templates'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? 'ابدأ من قالب ويب أو موبايل تفاعلي وعدّله بالذكاء الاصطناعي فوراً'
                : 'Launch an interactive web or mobile foundation and customize it with AI'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق القوالب' : 'Close templates'}
            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60">
          <div
            role="group"
            aria-label={isAr ? 'تصفية القوالب حسب النوع' : 'Filter templates by platform'}
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg"
          >
            {(['all', 'web', 'mobile'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                aria-pressed={activeFilter === tab}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeFilter === tab
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab === 'all'
                  ? isAr ? 'الكل' : 'All'
                  : tab === 'web'
                    ? isAr ? 'مواقع ويب' : 'Web Apps'
                    : isAr ? 'تطبيقات موبايل' : 'Mobile Apps'}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search
              className={`w-4 h-4 text-slate-400 absolute ${isAr ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 pointer-events-none`}
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? 'ابحث في القوالب...' : 'Search templates...'}
              aria-label={isAr ? 'ابحث في القوالب' : 'Search templates'}
              className={`w-full ${isAr ? 'pr-9 pl-3' : 'pl-9 pr-3'} py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none`}
            />
          </div>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white dark:bg-slate-900">
          {visibleTemplates.length === 0 ? (
            <div className="sm:col-span-2 py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                {isAr ? 'لا توجد قوالب مطابقة لبحثك' : 'No templates match your search'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'امسح كلمة البحث أو بدّل بين تبويب الويب والموبايل.'
                  : 'Clear the search filter or switch between Web and Mobile tabs.'}
              </p>
            </div>
          ) : (
            visibleTemplates.map((tpl) => (
              <article
                key={tpl.id}
                className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-slate-950/60 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {tpl.target === 'mobile'
                        ? isAr ? 'تطبيق موبايل' : 'Mobile App'
                        : isAr ? 'موقع ويب' : 'Web App'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{tpl.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {tpl.screens}{' '}
                      {isAr
                        ? 'شاشة'
                        : tpl.screens === 1 ? 'screen' : 'screens'}
                    </span>
                  </div>
                  <h3 dir="auto" className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {tpl.name}
                  </h3>
                  <p dir="auto" className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tpl.summary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectTemplate(tpl)}
                  className="w-full px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  {isAr ? 'فتح في الاستوديو' : 'Open in Studio'}
                </button>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
