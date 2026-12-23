import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  History,
  ImagePlus,
  ListChecks,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X,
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
import {
  type UploadedAsset,
  validateImageFileMeta,
} from '../utils/imageAssetLogic';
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
  liveDesignPalette?: string | null;
  referenceImage: { name: string; dataUrl: string } | null;
  error: string | null;
  onPromptChange: (value: string) => void;
  onBuilderModeChange: (mode: BuilderMode) => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (target: AppTarget) => void;
  onDeleteProject: (projectId: string) => void;
  onTargetChange: (target: AppTarget) => void;
  onSubmitPrompt: () => void;
  onQuickUpgrade: (upgradePrompt: string) => void;
  onSetReferenceImage: (img: { name: string; dataUrl: string } | null) => void;
  onRestoreVersion: (version: AppVersion) => void;
  onInsertLogo: (dataUrl: string, altText: string) => void;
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
  liveDesignPalette,
  referenceImage,
  error,
  onPromptChange,
  onBuilderModeChange,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onTargetChange,
  onSubmitPrompt,
  onQuickUpgrade,
  onSetReferenceImage,
  onRestoreVersion,
  onInsertLogo,
  onOpenTemplates,
  onOpenSupport,
}: PromptSidebarProps) {
  const isAr = lang === 'ar';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [assets, setAssets] = useState<UploadedAsset[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [enhanceError, setEnhanceError] = useState<string | null>(null);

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

  const compressImageFile = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Read error'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Decode error'));
        img.onload = () => {
          const maxDim = 800;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * scale));
            height = Math.max(1, Math.round(height * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas unavailable'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const mimeOut = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(mimeOut, 0.82));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const meta = validateImageFileMeta({ type: file.type, size: file.size });
    if (!meta.valid) {
      setUploadError(meta.error || (isAr ? 'ملف غير مدعوم.' : 'Unsupported image file.'));
      return;
    }

    setUploadError(null);
    setUploading(true);
    try {
      const dataUrl = await compressImageFile(file);
      const asset: UploadedAsset = {
        id: `img_${Date.now().toString(36)}`,
        name: file.name.slice(0, 50),
        dataUrl,
        mimeType:
          file.type === 'image/png'
            ? 'image/png'
            : file.type === 'image/webp'
              ? 'image/webp'
              : 'image/jpeg',
        sizeBytes: file.size,
        createdAt: new Date().toISOString(),
      };
      setAssets((prev) => [asset, ...prev].slice(0, 6));
    } catch {
      setUploadError(isAr ? 'تعذّر قراءة الصورة. جرّب صورة أخرى.' : 'Could not process image.');
    } finally {
      setUploading(false);
    }
  };

  const handleEnhancePrompt = async () => {
    const trimmed = prompt.trim();
    if (trimmed.length < 3) {
      setEnhanceError(
        isAr
          ? 'اكتب فكرة مختصرة أولاً (3 أحرف على الأقل) ليطورها الذكاء الاصطناعي.'
          : 'Type at least a brief idea first (3+ chars) to enhance with AI.',
      );
      return;
    }
    setEnhanceError(null);
    setEnhancing(true);
    try {
      const res = await fetch('/api/ai/enhance-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          target: activeProject.target,
          hasExistingCode,
        }),
      });
      const data = (await res.json()) as { enhancedPrompt?: string; error?: string };
      if (!res.ok || !data.enhancedPrompt) {
        setEnhanceError(data.error || (isAr ? 'تعذّر تحسين الوصف حالياً.' : 'Could not enhance prompt.'));
        return;
      }
      onPromptChange(data.enhancedPrompt);
    } catch {
      setEnhanceError(isAr ? 'تعذّر الاتصال بخدمة التحسين.' : 'Network error enhancing prompt.');
    } finally {
      setEnhancing(false);
    }
  };

  return (
    <aside
      dir={isAr ? 'rtl' : 'ltr'}
      className={`w-full lg:w-[390px] shrink-0 bg-white dark:bg-slate-900 border-b lg:border-b-0 ${
        isAr ? 'lg:border-l' : 'lg:border-r'
      } border-slate-200 dark:border-slate-800 flex flex-col lg:h-full overflow-y-auto`}
    >
      {/* Project switcher */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="project-selector"
            className="text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            {isAr ? 'المشروع النشط' : 'Active Project'}
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCreateProject(activeProject.target)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {isAr ? 'تطبيق جديد' : 'New App'}
            </button>
            <button
              type="button"
              onClick={() => onDeleteProject(activeProject.id)}
              aria-label={isAr ? `حذف ${activeProject.name}` : `Delete ${activeProject.name}`}
              title={isAr ? `حذف ${activeProject.name}` : `Delete ${activeProject.name}`}
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <select
          id="project-selector"
          value={activeProject.id}
          onChange={(e) => onSelectProject(e.target.value)}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
        >
          {projects.map((proj) => (
            <option key={proj.id} value={proj.id} dir="auto">
              {proj.name} · {proj.target === 'mobile' ? (isAr ? 'موبايل' : 'Mobile') : (isAr ? 'ويب' : 'Web')}
            </option>
          ))}
        </select>
      </div>

      {/* Platform Target, AI Precision Mode & Prompt Composer */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <div className="grid grid-cols-1 gap-3">
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {isAr ? 'نوع المشروع' : 'Build Target'}
            </span>
            <div
              role="group"
              aria-label="Build target platform"
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              <button
                type="button"
                onClick={() => onTargetChange('web')}
                aria-pressed={activeProject.target === 'web'}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeProject.target === 'web'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isAr ? 'تطبيق موبايل' : 'Mobile App'}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isAr ? 'مستوى ذكاء التنفيذ' : 'AI Execution Engine'}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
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
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              <button
                type="button"
                onClick={() => onBuilderModeChange('precision')}
                aria-pressed={builderMode === 'precision'}
                className={`px-2.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                  builderMode === 'precision'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isAr ? 'بناء سريع' : 'Fast Build'}
              </button>
            </div>
          </div>
        </div>

        {/* Studio Logo / Image Upload */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
              <ImagePlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              {isAr ? 'رفع شعار أو صورة للمشروع' : 'Upload Logo / Image'}
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {uploading
                ? isAr
                  ? 'جاري المعالجة...'
                  : 'Processing...'
                : isAr
                  ? 'اختيار صورة'
                  : 'Choose File'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
              aria-label={isAr ? 'رفع شعار أو صورة' : 'Upload logo or image'}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr
              ? 'PNG أو JPG أو WebP — أدرجها كشعار أو اجعلها مرجعاً بصرياً يبني AI مثل تصميمه.'
              : 'PNG, JPG, or WebP — insert as logo or set as AI visual design reference.'}
          </p>
          {uploadError && (
            <div className="text-[11px] text-red-600 dark:text-red-400">{uploadError}</div>
          )}
          {referenceImage && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/50 px-2.5 py-1.5 text-[11px] text-blue-800 dark:text-blue-200">
              <span className="truncate font-medium">
                {isAr ? `مرجع تصميم نشط: ${referenceImage.name}` : `Active AI Reference: ${referenceImage.name}`}
              </span>
              <button
                type="button"
                onClick={() => onSetReferenceImage(null)}
                aria-label={isAr ? 'إلغاء الصورة المرجعية' : 'Clear reference image'}
                className="p-0.5 hover:bg-blue-100 dark:hover:bg-blue-900 rounded shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          {assets.length > 0 && (
            <div className="grid grid-cols-1 gap-1.5 pt-1">
              {assets.map((asset) => {
                const isRefActive = referenceImage?.dataUrl === asset.dataUrl;
                return (
                  <div
                    key={asset.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={asset.dataUrl}
                        alt={asset.name}
                        className="w-8 h-8 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <span className="text-[11px] text-slate-700 dark:text-slate-200 truncate">
                        {asset.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onSetReferenceImage(
                            isRefActive ? null : { name: asset.name, dataUrl: asset.dataUrl },
                          )
                        }
                        className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                          isRefActive
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {isAr ? (isRefActive ? 'مرجع نشط' : 'مرجع للـ AI') : (isRefActive ? 'Ref Active' : 'AI Ref')}
                      </button>
                      <button
                        type="button"
                        disabled={!hasExistingCode}
                        onClick={() => onInsertLogo(asset.dataUrl, asset.name)}
                        className="px-2 py-1 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded transition-colors whitespace-nowrap"
                      >
                        {isAr ? 'شعار' : 'Logo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isRefActive) onSetReferenceImage(null);
                          setAssets((prev) => prev.filter((item) => item.id !== asset.id));
                        }}
                        aria-label={isAr ? 'حذف الصورة' : 'Remove image'}
                        className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate"
            >
              {hasExistingCode
                ? isAr
                  ? 'اطلب تعديلاً أو إضافة على التطبيق'
                  : 'Refine current app'
                : isAr
                  ? 'اكتب تفاصيل التطبيق المطلوبة'
                  : 'Describe your app in exact detail'}
            </label>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleEnhancePrompt()}
                disabled={isGenerating || enhancing}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {enhancing ? (
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Wand2 className="w-3 h-3" aria-hidden="true" />
                )}
                {enhancing
                  ? isAr
                    ? 'جاري التطوير...'
                    : 'Enhancing...'
                  : isAr
                    ? 'تطوير الوصف AI'
                    : 'AI Enhance'}
              </button>
              <button
                type="button"
                onClick={() => onOpenTemplates(activeProject.target)}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 hover:underline whitespace-nowrap"
              >
                {isAr ? 'القوالب' : 'Templates'}
              </button>
            </div>
          </div>

          <textarea
            id="app-prompt-input"
            rows={5}
            value={prompt}
            onChange={(e) => {
              onPromptChange(e.target.value);
              if (enhanceError) setEnhanceError(null);
            }}
            onKeyDown={handleKeyDown}
            disabled={isGenerating}
            placeholder={
              activeProject.target === 'mobile'
                ? isAr
                  ? 'اكتب فكرتك أو اضغط «تطوير الوصف AI» لتحويلها لمواصفات احترافية كاملة...'
                  : 'Describe your mobile app idea or click AI Enhance to expand it into full specs...'
                : isAr
                  ? 'اكتب فكرتك أو اضغط «تطوير الوصف AI» لتحويلها لمواصفات متكاملة...'
                  : 'Describe your web app idea or click AI Enhance to expand it into full specs...'
            }
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-600 focus:outline-none resize-y min-h-[112px]"
          />

          {(error || enhanceError) && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error || enhanceError}</span>
            </div>
          )}

          {isGenerating && (
            <div
              aria-live="polite"
              className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 p-3 space-y-2"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-800 dark:text-blue-200">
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
                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                            : active
                              ? 'bg-blue-600 text-white'
                              : 'bg-white/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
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
            disabled={isGenerating || enhancing}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 dark:disabled:bg-blue-800 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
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
          <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
            {isAr
              ? 'اختصار سريع: Ctrl + Enter للبدء فوراً'
              : 'Shortcut: Ctrl / ⌘ + Enter to build'}
          </p>
        </form>

        {/* Live or Latest Verified Requirements Checklist */}
        {displayedRequirements.length > 0 && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                {latestVersion?.verified && !isGenerating ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <ListChecks className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                )}
                {isAr
                  ? 'قائمة المتطلبات المنفذة بالحرف'
                  : 'Literal Requirements Checklist'}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {displayedRequirements.filter((r) => r.implemented).length}/
                {displayedRequirements.length}
              </span>
            </div>
            {(liveDesignPalette || latestVersion?.designPalette) && (
              <p className="text-[11px] text-slate-600 dark:text-slate-300 border-b border-slate-200/80 dark:border-slate-700 pb-1.5">
                {liveDesignPalette || latestVersion?.designPalette}
              </p>
            )}
            <ul className="space-y-1.5 max-h-64 overflow-y-auto">
              {displayedRequirements.map((req) => (
                <li
                  key={req.id}
                  className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 leading-snug"
                >
                  {req.implemented ? (
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <Loader2
                      className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400 animate-spin shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900 dark:text-white">{req.title}</span>
                    {req.verificationNote && (
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {req.verificationNote}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Smart AI Follow-Up Upgrade Chips */}
        {!isGenerating && latestVersion?.suggestedUpgrades && latestVersion.suggestedUpgrades.length > 0 && (
          <div className="space-y-2 pt-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {isAr ? 'ترقيات مقترحة بالذكاء الاصطناعي (بضغطة واحدة)' : 'AI Suggested Next Upgrades (1-Click)'}
            </span>
            <div className="flex flex-col gap-1.5">
              {latestVersion.suggestedUpgrades.map((upgrade) => (
                <button
                  key={upgrade}
                  type="button"
                  onClick={() => onQuickUpgrade(upgrade)}
                  className="text-start px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800/80 bg-blue-50/50 dark:bg-blue-950/30 hover:bg-blue-100/70 dark:hover:bg-blue-900/50 text-xs font-medium text-blue-900 dark:text-blue-200 transition-colors leading-snug"
                >
                  + {upgrade}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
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
                className="text-start px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-xs text-slate-700 dark:text-slate-200 transition-colors leading-snug"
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
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            {isAr ? 'سجل الإصدارات' : 'Version History'}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {activeProject.versions.length}{' '}
            {isAr
              ? 'إصدار'
              : activeProject.versions.length === 1
                ? 'build'
                : 'builds'}
          </span>
        </div>

        {activeProject.versions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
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
                        ? 'border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {isAr ? `الإصدار ${activeProject.versions.length - index}` : `Build ${activeProject.versions.length - index}`}
                        {ver.verified ? (isAr ? ' · موثّق' : ' · Verified') : ''}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatRelativeTime(ver.createdAt, undefined, lang)}
                      </span>
                    </div>
                    <p dir="auto" className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                      {isAr && ver.summary.startsWith('Initialized from ')
                        ? `قالب جاهز: ${ver.summary.replace('Initialized from ', '')}`
                        : ver.summary}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
        <button
          type="button"
          onClick={onOpenSupport}
          className="w-full px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors"
        >
          {isAr ? 'خدمة العملاء والتذاكر' : 'Customer Support & Tickets'}
        </button>
      </div>
    </aside>
  );
}
