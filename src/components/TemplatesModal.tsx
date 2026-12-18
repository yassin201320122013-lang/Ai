import { useState } from 'react';
import { Search, X } from 'lucide-react';
import type { AppTarget, StarterTemplate } from '../types/studio';
import { filterTemplates } from '../utils/studioLogic';

interface TemplatesModalProps {
  isOpen: boolean;
  templates: StarterTemplate[];
  initialFilter: AppTarget | 'all';
  onClose: () => void;
  onSelectTemplate: (template: StarterTemplate) => void;
}

export function TemplatesModal({
  isOpen,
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

  const activeFilter = filter;
  const visibleTemplates = filterTemplates(templates, activeFilter, query);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="templates-heading"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="templates-heading"
              className="font-display text-lg font-bold text-slate-900"
            >
              Starter Templates
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Launch an interactive web or mobile foundation and customize it with AI
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div
            role="group"
            aria-label="Filter templates by platform"
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
          >
            {(['all', 'web', 'mobile'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                aria-pressed={activeFilter === tab}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeFilter === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'web' ? 'Web Apps' : 'Mobile Apps'}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search templates..."
              aria-label="Search templates"
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
          {visibleTemplates.length === 0 ? (
            <div className="sm:col-span-2 py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900">
                No templates match your search
              </p>
              <p className="text-xs text-slate-500">
                Clear the search filter or switch between Web and Mobile tabs.
              </p>
            </div>
          ) : (
            visibleTemplates.map((tpl) => (
              <article
                key={tpl.id}
                className="border border-slate-200 rounded-xl p-5 bg-white flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                    <span>{tpl.target === 'mobile' ? 'Mobile App' : 'Web App'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tpl.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {tpl.screens} {tpl.screens === 1 ? 'screen' : 'screens'}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {tpl.name}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {tpl.summary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectTemplate(tpl)}
                  className="w-full px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  Open in Studio
                </button>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
