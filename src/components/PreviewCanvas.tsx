import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Laptop,
  MousePointerClick,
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
import {
  injectVisualEditorOverlay,
  stripVisualEditorArtifacts,
  type VisualElementSelection,
} from '../utils/visualEditLogic';
import { PWAInstallButton } from './PWAInstallButton';
import type { SiteLang } from './WebsiteHome';

function cssColorToHex(color: string, fallback = '#0f172a'): string {
  const trimmed = color.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent') return fallback;
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
  const match = trimmed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/i);
  if (!match) return fallback;
  if (match[4] !== undefined && Number(match[4]) === 0) return fallback;
  const toHex = (n: string) =>
    Math.min(255, Math.max(0, Number(n) || 0))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`;
}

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
  onVisualEditCommit?: (html: string, summary: string) => void;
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
  onVisualEditCommit,
  onOpenTemplates,
  onOpenPublished,
  onUseQuickPrompt,
}: PreviewCanvasProps) {
  const [copied, setCopied] = useState(false);
  const [reloadSeed, setReloadSeed] = useState(0);
  const [visualEditMode, setVisualEditMode] = useState(false);
  const [selectedEl, setSelectedEl] = useState<VisualElementSelection | null>(null);
  const [editText, setEditText] = useState('');
  const [editColor, setEditColor] = useState('#0f172a');
  const [editBgColor, setEditBgColor] = useState('#ffffff');
  const [justAppliedVisual, setJustAppliedVisual] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const isAr = lang === 'ar';
  const stats = computeCodeStats(project.html);
  const viewportSpec = getViewportSpec(viewport);
  const hasHtml = project.html.trim().length > 0;
  const latestVersion = project.versions[0];

  useEffect(() => {
    setSelectedEl(null);
    setVisualEditMode(false);
  }, [project.id]);

  useEffect(() => {
    if (!visualEditMode) return;
    const onMessage = (ev: MessageEvent) => {
      if (!ev.data || ev.data.source !== 'forma-visual-editor') return;
      if (ev.data.type === 'select' && typeof ev.data.editId === 'string') {
        const selection: VisualElementSelection = {
          editId: ev.data.editId,
          tagName: String(ev.data.tagName || 'TEXT'),
          text: String(ev.data.text || ''),
          color: cssColorToHex(String(ev.data.color || ''), '#0f172a'),
          backgroundColor: cssColorToHex(String(ev.data.backgroundColor || ''), '#ffffff'),
        };
        setSelectedEl(selection);
        setEditText(selection.text);
        setEditColor(selection.color);
        setEditBgColor(selection.backgroundColor);
      } else if (ev.data.type === 'html-sync' && typeof ev.data.html === 'string') {
        const clean = stripVisualEditorArtifacts(ev.data.html);
        if (onVisualEditCommit) {
          onVisualEditCommit(
            clean,
            isAr ? 'تعديل بصري مباشر' : 'Visual inline edit',
          );
        } else {
          onCodeChange(clean);
        }
        setJustAppliedVisual(true);
        window.setTimeout(() => setJustAppliedVisual(false), 1600);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [visualEditMode, isAr, onCodeChange, onVisualEditCommit]);

  const handleApplyVisualEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEl || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      {
        source: 'forma-studio-host',
        type: 'apply',
        editId: selectedEl.editId,
        text: editText,
        color: editColor,
        backgroundColor:
          editBgColor !== selectedEl.backgroundColor ? editBgColor : undefined,
      },
      '*',
    );
  };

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
      className="flex-1 flex flex-col min-w-0 min-h-0 bg-slate-50 dark:bg-slate-950"
    >
      {/* Workspace Toolbar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 dir="auto" className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
            {project.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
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
            className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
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
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
              className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              <button
                type="button"
                onClick={() => onViewportChange('desktop')}
                aria-label="Desktop viewport"
                aria-pressed={viewport === 'desktop'}
                className={`p-1.5 rounded-md transition-colors ${
                  viewport === 'desktop'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Smartphone className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {showPreview && (
            <button
              type="button"
              onClick={() => {
                setVisualEditMode((prev) => !prev);
                setSelectedEl(null);
              }}
              disabled={!hasHtml || isGenerating}
              aria-pressed={visualEditMode}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                visualEditMode
                  ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                  : 'text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5" aria-hidden="true" />
              {isAr ? 'تعديل مباشر' : 'Visual Edit'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setReloadSeed((s) => s + 1)}
            disabled={!hasHtml}
            aria-label={isAr ? 'إعادة تحميل المعاينة' : 'Reload preview'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            {isAr ? 'إعادة' : 'Reload'}
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            disabled={!hasHtml}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            {isAr ? 'نشر الرابط' : 'Publish'}
          </button>

          <PWAInstallButton />
        </div>
      </div>

      {/* Inline Visual Direct Editor Bar */}
      {showPreview && visualEditMode && hasHtml && (
        <div
          data-testid="visual-edit-bar"
          className="bg-emerald-50/90 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-800 px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0"
        >
          {!selectedEl ? (
            <div className="text-xs font-medium text-emerald-900 dark:text-emerald-200">
              {isAr
                ? 'وضع التعديل المباشر مفعّل — اضغط على أي عنوان، نص، أو زر داخل المعاينة لتعديله فوراً.'
                : 'Visual Edit active — click any heading, paragraph, link, or button inside the preview to edit it directly.'}
            </div>
          ) : (
            <form
              onSubmit={handleApplyVisualEdit}
              className="flex flex-wrap items-center gap-2.5 w-full"
            >
              <span className="font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300 shrink-0">
                &lt;{selectedEl.tagName.toLowerCase()}&gt;
              </span>
              <input
                type="text"
                aria-label={isAr ? 'تعديل النص' : 'Edit text'}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                className="flex-1 min-w-[180px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                <span>{isAr ? 'اللون' : 'Text'}</span>
                <input
                  type="color"
                  value={editColor}
                  onChange={(e) => setEditColor(e.target.value)}
                  className="w-7 h-7 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                <span>{isAr ? 'الخلفية' : 'Bg'}</span>
                <input
                  type="color"
                  value={editBgColor}
                  onChange={(e) => setEditBgColor(e.target.value)}
                  className="w-7 h-7 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                />
              </label>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
              >
                {justAppliedVisual
                  ? isAr
                    ? 'تم الحفظ'
                    : 'Saved'
                  : isAr
                    ? 'تطبيق وحفظ'
                    : 'Apply & Save'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Main Viewport Area */}
      <div
        className={`flex-1 min-h-0 overflow-hidden p-4 lg:p-5 grid gap-4 ${
          viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {showPreview && (
          <div className="h-full min-h-[420px] lg:min-h-0 flex flex-col items-center justify-center overflow-hidden">
            {!hasHtml ? (
              <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {project.target === 'mobile'
                    ? isAr
                      ? 'جاهز لبناء تطبيق الموبايل الخاص بك'
                      : 'Ready to build your mobile app'
                    : isAr
                      ? 'جاهز لبناء موقعك وتطبيق الويب'
                      : 'Ready to build your web app'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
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
                    className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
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
                    ref={iframeRef}
                    key={`${project.id}-${reloadSeed}-${visualEditMode ? 'edit' : 'view'}`}
                    title={`Live preview of ${project.name}`}
                    srcDoc={
                      visualEditMode
                        ? injectVisualEditorOverlay(project.html)
                        : project.html
                    }
                    sandbox="allow-scripts allow-forms allow-modals"
                    className="w-full flex-1 min-h-0 bg-white border-0"
                  />
                </div>

                <div
                  dir={isAr ? 'rtl' : 'ltr'}
                  className="mt-2.5 text-xs text-slate-500 tabular-nums shrink-0"
                >
                  {isAr
                    ? `${viewport === 'mobile' ? 'موبايل' : viewport === 'tablet' ? 'تابلت' : 'سطح المكتب'} · ${viewport === 'desktop' ? 'عرض مرن 100%' : viewportSpec.dimensionsLabel}`
                    : `${viewportSpec.label} · ${viewportSpec.dimensionsLabel}`}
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
