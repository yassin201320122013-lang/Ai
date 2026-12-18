import { useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Laptop,
  RotateCw,
  ShieldCheck,
  Smartphone,
  Tablet,
} from 'lucide-react';
import type {
  AppTarget,
  DeviceViewport,
  StudioProject,
  WorkspaceView,
} from '../types/studio';
import { computeCodeStats, getViewportSpec } from '../utils/studioLogic';
import { PWAInstallButton } from './PWAInstallButton';
import type { SiteLang } from './WebsiteHome';

interface PreviewCanvasProps {
  lang: SiteLang;
  project: StudioProject;
  viewMode: WorkspaceView;
  viewport: DeviceViewport;
  isGenerating: boolean;
  buildProgressLabel: string | null;
  onViewModeChange: (mode: WorkspaceView) => void;
  onViewportChange: (viewport: DeviceViewport) => void;
  onCodeChange: (html: string) => void;
  onOpenTemplates: (filter: AppTarget | 'all') => void;
  onOpenPublished: () => void;
  onUseQuickPrompt: () => void;
}

export function PreviewCanvas({
  lang,
  project,
  viewMode,
  viewport,
  isGenerating,
  buildProgressLabel,
  onViewModeChange,
  onViewportChange,
  onCodeChange,
  onOpenTemplates,
  onOpenPublished,
  onUseQuickPrompt,
}: PreviewCanvasProps) {
  const [copied, setCopied] = useState(false);
  const [reloadSeed, setReloadSeed] = useState(0);

  const isAr = lang === 'ar';
  const stats = computeCodeStats(project.html);
  const viewportSpec = getViewportSpec(viewport);
  const hasHtml = project.html.trim().length > 0;
  const latestVersion = project.versions[0];

  const handleCopyCode = async () => {
    if (!hasHtml) return;
    try {
      await navigator.clipboard.writeText(project.html);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const showPreview = viewMode === 'preview' || viewMode === 'split';
  const showCode = viewMode === 'code' || viewMode === 'split';

  const modeLabels: Record<WorkspaceView, string> = isAr
    ? { preview: 'معاينة', code: 'الكود', split: 'مقسم' }
    : { preview: 'Preview', code: 'Code', split: 'Split' };

  return (
    <section
      dir={isAr ? 'rtl' : 'ltr'}
      aria-label="Workspace canvas"
      className="flex-1 flex flex-col min-w-0 min-h-0 bg-slate-50"
    >
      {/* Workspace Toolbar */}
      <div className="bg-white border-b border-slate-200 px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 className="font-display text-sm font-semibold text-slate-900 truncate">
            {project.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>
              {project.target === 'mobile'
                ? isAr
                  ? 'تطبيق موبايل'
                  : 'Mobile App'
                : isAr
                  ? 'موقع ويب'
                  : 'Web App'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {project.screens}{' '}
              {isAr
                ? 'شاشة'
                : project.screens === 1
                  ? 'screen'
                  : 'screens'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {stats.lines} {isAr ? 'سطر' : 'lines'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{stats.kilobytes}</span>
            {latestVersion?.verified && latestVersion.requirements && latestVersion.requirements.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  {isAr
                    ? `تم التحقق من ${latestVersion.requirements.length} متطلبات`
                    : `${latestVersion.requirements.length} specs verified`}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Segmented Control */}
          <div
            role="group"
            aria-label="Canvas view mode"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-100 rounded-lg"
          >
            {(['preview', 'code', 'split'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onViewModeChange(mode)}
                aria-pressed={viewMode === mode}
                className={`${
                  mode === 'split' ? 'hidden md:inline-flex' : 'inline-flex'
                } px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === mode
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {modeLabels[mode]}
              </button>
            ))}
          </div>

          {/* Device Viewport Selector */}
          {showPreview && (
            <div
              role="group"
              aria-label="Device frame size"
              className="inline-flex items-center gap-0.5 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => onViewportChange('desktop')}
                aria-label="Desktop viewport"
                aria-pressed={viewport === 'desktop'}
                className={`p-1.5 rounded-md transition-colors ${
                  viewport === 'desktop'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Laptop className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onViewportChange('tablet')}
                aria-label="Tablet viewport"
                aria-pressed={viewport === 'tablet'}
                className={`p-1.5 rounded-md transition-colors ${
                  viewport === 'tablet'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Tablet className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onViewportChange('mobile')}
                aria-label="Mobile viewport"
                aria-pressed={viewport === 'mobile'}
                className={`p-1.5 rounded-md transition-colors ${
                  viewport === 'mobile'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setReloadSeed((s) => s + 1)}
            disabled={!hasHtml}
            aria-label={isAr ? 'إعادة تحميل المعاينة' : 'Reload preview'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            {isAr ? 'إعادة' : 'Reload'}
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            disabled={!hasHtml}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                {isAr ? 'تم النسخ' : 'Copied'}
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                {isAr ? 'نسخ الكود' : 'Copy Code'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenPublished}
            disabled={!hasHtml}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
            {isAr ? 'نشر الرابط' : 'Publish'}
          </button>

          <PWAInstallButton />
        </div>
      </div>

      {/* Main Viewport Area */}
      <div
        className={`flex-1 min-h-0 overflow-hidden p-4 lg:p-5 grid gap-4 ${
          viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {showPreview && (
          <div className="h-full min-h-[420px] lg:min-h-0 flex flex-col items-center justify-center overflow-hidden">
            {!hasHtml ? (
              <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  {project.target === 'mobile'
                    ? isAr
                      ? 'جاهز لبناء تطبيق الموبايل الخاص بك'
                      : 'Ready to build your mobile app'
                    : isAr
                      ? 'جاهز لبناء موقعك وتطبيق الويب'
                      : 'Ready to build your web app'}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {isAr
                    ? 'اكتب كل تفاصيل ومتطلبات مشروعك في اللوحة الجانبية ليقوم الذكاء الاصطناعي ببنائها وتدقيقها حرفياً.'
                    : 'Describe every feature and interaction in the builder panel, or start from a curated template.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenTemplates(project.target)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {isAr ? 'تصفح القوالب' : 'Browse Templates'}
                  </button>
                  <button
                    type="button"
                    onClick={onUseQuickPrompt}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {isAr ? 'تعبئة فكرة جاهزة' : 'Fill Starter Prompt'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center min-h-0">
                <div
                  data-testid="preview-frame-container"
                  data-viewport={viewport}
                  className={`relative bg-white transition-all duration-200 overflow-hidden flex-1 min-h-0 flex flex-col ${
                    viewport === 'mobile'
                      ? 'w-[390px] max-w-full max-h-[760px] rounded-[32px] border-[8px] border-slate-900 shadow-sm'
                      : viewport === 'tablet'
                        ? 'w-[768px] max-w-full rounded-xl border border-slate-200 shadow-sm'
                        : 'w-full rounded-xl border border-slate-200 shadow-sm'
                  }`}
                >
                  {viewport === 'mobile' && (
                    <div className="h-6 bg-slate-900 flex items-center justify-center shrink-0">
                      <div className="w-16 h-1.5 rounded-full bg-slate-700" />
                    </div>
                  )}

                  {isGenerating && (
                    <div className="px-4 py-2 bg-blue-50 border-b border-blue-200 text-xs font-medium text-blue-700 flex items-center justify-between">
                      <span>
                        {buildProgressLabel ||
                          (isAr
                            ? 'جاري تنفيذ التعديلات وتحديث التطبيق...'
                            : 'Generating updated application code...')}
                      </span>
                    </div>
                  )}

                  <iframe
                    key={`${project.id}-${reloadSeed}`}
                    title={`Live preview of ${project.name}`}
                    srcDoc={project.html}
                    sandbox="allow-scripts allow-forms allow-modals"
                    className="w-full flex-1 min-h-0 bg-white border-0"
                  />
                </div>

                <div
                  dir="ltr"
                  className="mt-2.5 text-xs text-slate-500 tabular-nums shrink-0"
                >
                  {viewportSpec.label} · {viewportSpec.dimensionsLabel}
                </div>
              </div>
            )}
          </div>
        )}

        {showCode && (
          <div
            dir="ltr"
            className="h-full min-h-[380px] lg:min-h-0 flex flex-col rounded-xl border border-slate-800 bg-slate-950 overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs text-slate-300 shrink-0">
              <span className="font-mono font-medium">index.html</span>
              <span className="font-mono text-slate-400 tabular-nums">
                {stats.lines} lines · {stats.kilobytes}
              </span>
            </div>
            <textarea
              aria-label="Generated HTML source code"
              value={project.html}
              onChange={(e) => onCodeChange(e.target.value)}
              spellCheck={false}
              placeholder="Generated HTML, CSS, and JavaScript code will appear here..."
              className="flex-1 min-h-0 w-full bg-slate-950 text-slate-100 font-mono text-[13px] leading-relaxed p-4 focus:outline-none resize-none"
            />
          </div>
        )}
      </div>
    </section>
  );
}
