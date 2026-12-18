import {
  AlertCircle,
  CheckCircle2,
  History,
  ListChecks,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { QUICK_PROMPTS_BY_LANG } from '../data/starterTemplates';
import type {
  AppTarget,
  AppVersion,
  BuilderMode,
  BuilderStreamStage,
  RequirementSpecItem,
  StudioProject,
} from '../types/studio';
import { formatRelativeTime } from '../utils/studioLogic';
import type { SiteLang } from './WebsiteHome';

interface PromptSidebarProps {
  lang: SiteLang;
  projects: StudioProject[];
  activeProject: StudioProject;
  prompt: string;
  builderMode: BuilderMode;
  isGenerating: boolean;
  buildStage: BuilderStreamStage | null;
  buildProgressLabel: string | null;
  liveRequirements: RequirementSpecItem[];
  error: string | null;
  onPromptChange: (value: string) => void;
  onBuilderModeChange: (mode: BuilderMode) => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (target: AppTarget) => void;
  onDeleteProject: (projectId: string) => void;
  onTargetChange: (target: AppTarget) => void;
  onSubmitPrompt: () => void;
  onRestoreVersion: (version: AppVersion) => void;
  onOpenTemplates: (filter: AppTarget | 'all') => void;
  onOpenSupport: () => void;
}

export function PromptSidebar({
  lang,
  projects,
  activeProject,
  prompt,
  builderMode,
  isGenerating,
  buildStage,
  buildProgressLabel,
  liveRequirements,
  error,
  onPromptChange,
  onBuilderModeChange,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onTargetChange,
  onSubmitPrompt,
  onRestoreVersion,
  onOpenTemplates,
  onOpenSupport,
}: PromptSidebarProps) {
  const isAr = lang === 'ar';
  const hasExistingCode = activeProject.html.trim().length > 0;
  const suggestions = QUICK_PROMPTS_BY_LANG[lang][activeProject.target];
  const latestVersion = activeProject.versions[0];
  const displayedRequirements =
    isGenerating && liveRequirements.length > 0
      ? liveRequirements
      : latestVersion?.requirements ?? [];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onSubmitPrompt();
    }
  };

  return (
    <aside
      dir={isAr ? 'rtl' : 'ltr'}
      className={`w-full lg:w-[390px] shrink-0 bg-white border-b lg:border-b-0 ${
        isAr ? 'lg:border-l' : 'lg:border-r'
      } border-slate-200 flex flex-col lg:h-full overflow-y-auto`}
    >
      {/* Project switcher */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="project-selector"
            className="text-xs font-semibold text-slate-600"
          >
            {isAr ? 'المشروع النشط' : 'Active Project'}
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCreateProject(activeProject.target)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {isAr ? 'تطبيق جديد' : 'New App'}
            </button>
            <button
              type="button"
              onClick={() => onDeleteProject(activeProject.id)}
              aria-label={isAr ? `حذف ${activeProject.name}` : `Delete ${activeProject.name}`}
              title={isAr ? `حذف ${activeProject.name}` : `Delete ${activeProject.name}`}
              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <select
          id="project-selector"
          value={activeProject.id}
          onChange={(e) => onSelectProject(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
        >
          {projects.map((proj) => (
            <option key={proj.id} value={proj.id}>
              {proj.name} ({proj.target === 'mobile' ? (isAr ? 'موبايل' : 'Mobile') : (isAr ? 'ويب' : 'Web')})
            </option>
          ))}
        </select>
      </div>

      {/* Platform Target, AI Precision Mode & Prompt Composer */}
      <div className="p-4 border-b border-slate-200 space-y-4">
        <div className="grid grid-cols-1 gap-3">
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-600">
              {isAr ? 'نوع المشروع' : 'Build Target'}
            </span>
            <div
              role="group"
              aria-label="Build target platform"
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => onTargetChange('web')}
                aria-pressed={activeProject.target === 'web'}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeProject.target === 'web'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isAr ? 'موقع ويب' : 'Web App'}
              </button>
              <button
                type="button"
                onClick={() => onTargetChange('mobile')}
                aria-pressed={activeProject.target === 'mobile'}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeProject.target === 'mobile'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isAr ? 'تطبيق موبايل' : 'Mobile App'}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">
                {isAr ? 'مستوى ذكاء التنفيذ' : 'AI Execution Engine'}
              </span>
              <span className="text-[11px] text-slate-500">
                {builderMode === 'precision'
                  ? isAr
                    ? 'تحليل + برمجة + تدقيق ذاتي'
                    : 'Architect + Build + Audit'
                  : isAr
                    ? 'مرحلة واحدة سريعة'
                    : 'Single-pass build'}
              </span>
            </div>
            <div
              role="group"
              aria-label="AI Execution Engine"
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => onBuilderModeChange('precision')}
                aria-pressed={builderMode === 'precision'}
                className={`px-2.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                  builderMode === 'precision'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isAr ? 'تنفيذ دقيق بالحرف' : 'Literal Precision'}
              </button>
              <button
                type="button"
                onClick={() => onBuilderModeChange('fast')}
                aria-pressed={builderMode === 'fast'}
                className={`px-2.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                  builderMode === 'fast'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isAr ? 'بناء سريع' : 'Fast Build'}
              </button>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitPrompt();
          }}
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="app-prompt-input"
              className="text-xs font-semibold text-slate-600"
            >
              {hasExistingCode
                ? isAr
                  ? 'اطلب تعديلاً أو إضافة على التطبيق'
                  : 'Refine current app'
                : isAr
                  ? 'اكتب كل تفاصيل التطبيق المطلوبة'
                  : 'Describe your app in exact detail'}
            </label>
            <button
              type="button"
              onClick={() => onOpenTemplates(activeProject.target)}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap"
            >
              {isAr ? 'تصفح القوالب' : 'Browse templates'}
            </button>
          </div>

          <textarea
            id="app-prompt-input"
            rows={5}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isGenerating}
            placeholder={
              activeProject.target === 'mobile'
                ? isAr
                  ? 'اكتب كل شاشة وميزة بالتفصيل: مثال تطبيق موبايل لحساب المصروفات مع تصنيفات، ميزانية شهرية، رسم بياني وحفظ في الجهاز...'
                  : 'Describe every screen, button, rule, and state in detail...'
                : isAr
                  ? 'اكتب كل شاشة وميزة بالتفصيل: مثال متجر عطور عربي مع بحث فوري، فلاتر، سلة جانبية، وكود خصم VIP10...'
                  : 'Describe every page, feature, layout, and rule in exact detail...'
            }
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none resize-y min-h-[112px]"
          />

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {isGenerating && (
            <div
              aria-live="polite"
              className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 space-y-2"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-800">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>
                  {buildProgressLabel ||
                    (isAr
                      ? 'جاري تحليل المتطلبات وبناء التطبيق...'
                      : 'Analyzing requirements and building...')}
                </span>
              </div>
              {builderMode === 'precision' && (
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-medium">
                  {(
                    [
                      {
                        id: 'architect',
                        label: isAr ? '١. تفكيك الطلب' : '1. Architect',
                      },
                      {
                        id: 'build',
                        label: isAr ? '٢. برمجة كاملة' : '2. Synthesize',
                      },
                      {
                        id: 'verify',
                        label: isAr ? '٣. تدقيق وإصلاح' : '3. Audit',
                      },
                    ] as const
                  ).map((step, idx) => {
                    const stageOrder: Record<BuilderStreamStage, number> = {
                      architect: 0,
                      build: 1,
                      verify: 2,
                      repair: 2,
                      done: 3,
                    };
                    const currentIdx = buildStage ? stageOrder[buildStage] : 0;
                    const done = currentIdx > idx;
                    const active = currentIdx === idx;
                    return (
                      <div
                        key={step.id}
                        className={`px-2 py-1 rounded text-center truncate ${
                          done
                            ? 'bg-emerald-100 text-emerald-800'
                            : active
                              ? 'bg-blue-600 text-white'
                              : 'bg-white/80 text-slate-500'
                        }`}
                      >
                        {step.label}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={isGenerating}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                {isAr ? 'جاري التنفيذ الحرفي...' : 'Building with Precision AI...'}
              </>
            ) : hasExistingCode ? (
              isAr ? 'تطبيق التعديلات بدقة' : 'Apply Exact Changes'
            ) : isAr ? (
              'بناء التطبيق وتنفيذ كل متطلب'
            ) : (
              'Build App to Spec'
            )}
          </button>
        </form>

        {/* Live or Latest Verified Requirements Checklist */}
        {displayedRequirements.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                {latestVersion?.verified && !isGenerating ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <ListChecks className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                )}
                {isAr
                  ? 'قائمة المتطلبات المنفذة بالحرف'
                  : 'Literal Requirements Checklist'}
              </span>
              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                {displayedRequirements.filter((r) => r.implemented).length}/
                {displayedRequirements.length}
              </span>
            </div>
            <ul className="space-y-1.5 max-h-64 overflow-y-auto">
              {displayedRequirements.map((req) => (
                <li
                  key={req.id}
                  className="flex items-start gap-2 text-xs text-slate-700 leading-snug"
                >
                  {req.implemented ? (
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <Loader2
                      className="w-3.5 h-3.5 text-blue-500 animate-spin shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900">{req.title}</span>
                    {req.verificationNote && (
                      <span className="block text-[11px] text-slate-500">
                        {req.verificationNote}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <span className="block text-xs font-medium text-slate-500">
            {activeProject.target === 'mobile'
              ? isAr
                ? 'أفكار سريعة لتطبيقات الموبايل'
                : 'Quick mobile ideas'
              : isAr
                ? 'أفكار سريعة لمواقع الويب'
                : 'Quick web ideas'}
          </span>
          <div className="flex flex-col gap-1.5">
            {suggestions.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => onPromptChange(idea)}
                className="text-start px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs text-slate-700 transition-colors leading-snug"
              >
                {idea}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Build History */}
      <div className="p-4 flex-1">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            {isAr ? 'سجل الإصدارات' : 'Version History'}
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            {activeProject.versions.length}{' '}
            {isAr
              ? 'إصدار'
              : activeProject.versions.length === 1
                ? 'build'
                : 'builds'}
          </span>
        </div>

        {activeProject.versions.length === 0 ? (
          <p className="text-xs text-slate-500 leading-relaxed">
            {isAr
              ? 'لا توجد إصدارات مسجلة بعد. اكتب وصف تطبيقك بالأعلى للبدء.'
              : 'No builds recorded yet. Enter a prompt above to generate your first version.'}
          </p>
        ) : (
          <ul className="space-y-2">
            {activeProject.versions.map((ver, index) => {
              const isCurrent = ver.html === activeProject.html && index === 0;
              return (
                <li key={ver.id}>
                  <button
                    type="button"
                    onClick={() => onRestoreVersion(ver)}
                    className={`w-full text-start px-3 py-2.5 rounded-lg border transition-colors ${
                      isCurrent
                        ? 'border-blue-200 bg-blue-50/60'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {isAr ? `الإصدار ${activeProject.versions.length - index}` : `Build ${activeProject.versions.length - index}`}
                        {ver.verified ? (isAr ? ' · موثّق' : ' · Verified') : ''}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {formatRelativeTime(ver.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                      {ver.summary}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70">
        <button
          type="button"
          onClick={onOpenSupport}
          className="w-full px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
        >
          {isAr ? 'خدمة العملاء والتذاكر' : 'Customer Support & Tickets'}
        </button>
      </div>
    </aside>
  );
}
