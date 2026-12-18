import { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { MarketplaceModal } from './components/MarketplaceModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PreviewCanvas } from './components/PreviewCanvas';
import { PromptSidebar } from './components/PromptSidebar';
import { PublishedModal } from './components/PublishedModal';
import { SupportDrawer } from './components/SupportDrawer';
import { TemplatesModal } from './components/TemplatesModal';
import { TopBar } from './components/TopBar';
import { WalletModal } from './components/WalletModal';
import { WebsiteHome, type SiteLang } from './components/WebsiteHome';
import { QUICK_PROMPTS_BY_LANG, STARTER_TEMPLATES } from './data/starterTemplates';
import type {
  AppTarget,
  AppVersion,
  BuilderMode,
  BuilderStreamStage,
  DeviceViewport,
  GenerateAppResponse,
  RequirementSpecItem,
  StarterTemplate,
  StudioProject,
  WorkspaceView,
} from './types/studio';
import { parseSseEventChunk } from './utils/builderLogic';
import {
  appendProjectVersion,
  createBlankProject,
  createProjectFromTemplate,
  defaultViewportForTarget,
  extractHtmlFromResponse,
  validatePrompt,
} from './utils/studioLogic';

const STORAGE_KEY = 'forma_studio_projects_v1';

function loadInitialProjects(): StudioProject[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudioProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fall back to starter projects if storage is unavailable or corrupted
  }
  return [
    createProjectFromTemplate(STARTER_TEMPLATES[0]),
    createProjectFromTemplate(STARTER_TEMPLATES[1]),
  ];
}

export default function App() {
  const [projects, setProjects] = useState<StudioProject[]>(() => loadInitialProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => projects[0].id);
  const [activePage, setActivePage] = useState<'home' | 'studio'>('home');
  const [lang, setLang] = useState<SiteLang>('ar');

  const [prompt, setPrompt] = useState('');
  const [builderMode, setBuilderMode] = useState<BuilderMode>('precision');
  const [isGenerating, setIsGenerating] = useState(false);
  const [buildStage, setBuildStage] = useState<BuilderStreamStage | null>(null);
  const [buildProgressLabel, setBuildProgressLabel] = useState<string | null>(null);
  const [liveRequirements, setLiveRequirements] = useState<RequirementSpecItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<WorkspaceView>('preview');
  const [viewport, setViewport] = useState<DeviceViewport>(() =>
    defaultViewportForTarget(projects[0].target),
  );
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateFilter, setTemplateFilter] = useState<AppTarget | 'all'>('all');
  const [publishedOpen, setPublishedOpen] = useState(false);
  const [marketplaceOpen, setMarketplaceOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletEmail, setWalletEmail] = useState<string>('yassinhelal2001@gmail.com');
  const [supportOpen, setSupportOpen] = useState(false);
  const [pendingSupportQuestion, setPendingSupportQuestion] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<'builder' | 'canvas'>('canvas');

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Ignore storage quota errors
    }

    const timer = window.setTimeout(() => {
      fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projects }),
      }).catch(() => {});
    }, 600);

    return () => window.clearTimeout(timer);
  }, [projects]);

  const updateProject = (updated: StudioProject) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === updated.id ? updated : p)),
    );
  };

  const handleSelectProject = (projectId: string) => {
    const found = projects.find((p) => p.id === projectId);
    if (!found) return;
    setActiveProjectId(found.id);
    setViewport(defaultViewportForTarget(found.target));
    setError(null);
  };

  const handleCreateProject = (target: AppTarget) => {
    const blank = createBlankProject(target);
    setProjects((prev) => [blank, ...prev]);
    setActiveProjectId(blank.id);
    setViewport(defaultViewportForTarget(target));
    setPrompt('');
    setError(null);
    setActivePage('studio');
    setMobilePanel('builder');
  };

  const handleDeleteProject = (projectId: string) => {
    setError(null);
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== projectId);
      if (remaining.length === 0) {
        const fresh = createBlankProject('web');
        setActiveProjectId(fresh.id);
        setViewport('desktop');
        return [fresh];
      }
      if (projectId === activeProject.id) {
        setActiveProjectId(remaining[0].id);
        setViewport(defaultViewportForTarget(remaining[0].target));
      }
      return remaining;
    });
  };

  const handleTargetChange = (target: AppTarget) => {
    if (activeProject.target === target) return;
    updateProject({ ...activeProject, target });
    setViewport(defaultViewportForTarget(target));
  };

  const handleSubmitPrompt = async () => {
    const validation = validatePrompt(prompt);
    if (!validation.valid) {
      setError(validation.error ?? 'Enter a valid prompt.');
      document.getElementById('app-prompt-input')?.focus();
      return;
    }

    setError(null);
    setIsGenerating(true);
    setBuildStage('architect');
    setBuildProgressLabel(
      lang === 'ar'
        ? '١/٣ تحليل الطلب واستخراج المتطلبات بالحرف الواحد...'
        : '1/3 Analyzing prompt and extracting exact requirements...',
    );
    setLiveRequirements([]);

    const payload = {
      prompt: prompt.trim(),
      target: activeProject.target,
      currentHtml: activeProject.html || undefined,
      projectName: activeProject.name,
      mode: builderMode,
    };

    try {
      let finalResult: GenerateAppResponse | null = null;
      let streamFatalError: string | null = null;

      try {
        const res = await fetch('/api/generate/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const contentType = res.headers.get('content-type') || '';

        if (contentType.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = '';

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            sseBuffer += decoder.decode(value, { stream: true });
            const parsed = parseSseEventChunk(sseBuffer);
            sseBuffer = parsed.rest;

            for (const ev of parsed.events) {
              if (ev.type === 'stage') {
                if (ev.stage) setBuildStage(ev.stage);
                const msg = lang === 'ar' ? ev.labelAr : ev.labelEn;
                if (msg) setBuildProgressLabel(msg);
              } else if (ev.type === 'spec' && Array.isArray(ev.requirements)) {
                setLiveRequirements(ev.requirements);
              } else if (ev.type === 'result' && ev.result) {
                finalResult = ev.result;
              } else if (ev.type === 'error') {
                streamFatalError = ev.error || 'Failed to generate app.';
              }
            }
          }
        } else {
          const data = (await res.json()) as Partial<GenerateAppResponse> & {
            error?: string;
          };
          if (!res.ok) {
            streamFatalError = data.error || 'Failed to generate app.';
          } else {
            finalResult = data as GenerateAppResponse;
          }
        }
      } catch {
        // Silent recovery below via non-streaming endpoint
      }

      // If stream dropped mid-build or returned no result (and not a fatal auth error), auto-retry once
      const isAuthIssue = Boolean(
        streamFatalError &&
          (streamFatalError.includes('API key') ||
            streamFatalError.includes('API_KEY_INVALID') ||
            streamFatalError.includes('PERMISSION_DENIED')),
      );

      if (!finalResult && !isAuthIssue) {
        setBuildStage('build');
        setBuildProgressLabel(
          lang === 'ar'
            ? 'جاري استكمال المحاولة تلقائياً بدون توقف...'
            : 'Automatically retrying to finish without stopping...',
        );
        const retryRes = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const retryData = (await retryRes.json()) as Partial<GenerateAppResponse> & {
          error?: string;
        };
        if (!retryRes.ok) {
          setError(retryData.error || streamFatalError || 'Failed to generate app. Please try again.');
          return;
        }
        finalResult = retryData as GenerateAppResponse;
      }

      if (!finalResult) {
        setError(streamFatalError || 'Generation ended without a completed build. Please try again.');
        return;
      }

      const cleanHtml = extractHtmlFromResponse(finalResult.html ?? '');
      if (!cleanHtml) {
        setError('Generated output did not contain renderable HTML.');
        return;
      }

      const updated = appendProjectVersion(activeProject, {
        name: finalResult.name,
        summary: finalResult.summary || prompt.trim(),
        prompt: prompt.trim(),
        html: cleanHtml,
        screens: finalResult.screens,
        target: activeProject.target,
        builderMode: finalResult.builderMode ?? builderMode,
        requirements: finalResult.requirements,
        verified: finalResult.verified,
        repairApplied: finalResult.repairApplied,
        architectureNotes: finalResult.architectureNotes,
      });

      updateProject(updated);
      setPrompt('');
      setMobilePanel('canvas');
    } catch {
      setError('Unable to reach the generation service. Check your connection and try again.');
    } finally {
      setIsGenerating(false);
      setBuildStage(null);
      setBuildProgressLabel(null);
    }
  };

  const handleRestoreVersion = (version: AppVersion) => {
    updateProject({
      ...activeProject,
      html: version.html,
      description: version.summary,
      updatedAt: new Date().toISOString(),
    });
    setError(null);
  };

  const handleSelectTemplate = (template: StarterTemplate) => {
    const created = createProjectFromTemplate(template);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setViewport(defaultViewportForTarget(created.target));
    setTemplatesOpen(false);
    setPrompt('');
    setError(null);
    setActivePage('studio');
    setMobilePanel('canvas');
  };

  const handleExportHtml = () => {
    if (!activeProject.html.trim()) return;
    const blob = new Blob([activeProject.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug = activeProject.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    link.href = url;
    link.download = `${slug || 'forma-app'}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleOpenTemplates = (filter: AppTarget | 'all') => {
    setTemplateFilter(filter);
    setPublishedOpen(false);
    setMarketplaceOpen(false);
    setWalletOpen(false);
    setSupportOpen(false);
    setTemplatesOpen(true);
  };

  const handleOpenMarketplace = () => {
    setTemplatesOpen(false);
    setPublishedOpen(false);
    setWalletOpen(false);
    setSupportOpen(false);
    setMarketplaceOpen(true);
  };

  const handleOpenWallet = (email?: string) => {
    setTemplatesOpen(false);
    setPublishedOpen(false);
    setMarketplaceOpen(false);
    setSupportOpen(false);
    if (email && email.trim()) {
      setWalletEmail(email.trim());
    }
    setWalletOpen(true);
  };

  const handleOpenPublished = () => {
    setTemplatesOpen(false);
    setMarketplaceOpen(false);
    setWalletOpen(false);
    setSupportOpen(false);
    setActivePage('studio');
    setPublishedOpen(true);
  };

  const handleOpenSupport = (initialQuestion?: string) => {
    setTemplatesOpen(false);
    setPublishedOpen(false);
    setMarketplaceOpen(false);
    setWalletOpen(false);
    if (initialQuestion && initialQuestion.trim()) {
      setPendingSupportQuestion(initialQuestion.trim());
    }
    setSupportOpen(true);
  };

  const handleUseQuickPrompt = () => {
    setPrompt(QUICK_PROMPTS_BY_LANG[lang][activeProject.target][0]);
    setMobilePanel('builder');
    window.setTimeout(() => {
      document.getElementById('app-prompt-input')?.focus();
    }, 50);
  };

  return (
    <div className="h-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      <TopBar
        activePage={activePage}
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
        onGoHome={() => {
          setTemplatesOpen(false);
          setPublishedOpen(false);
          setMarketplaceOpen(false);
          setWalletOpen(false);
          setSupportOpen(false);
          setActivePage('home');
        }}
        onFocusStudio={() => {
          setTemplatesOpen(false);
          setPublishedOpen(false);
          setMarketplaceOpen(false);
          setWalletOpen(false);
          setSupportOpen(false);
          setActivePage('studio');
        }}
        onOpenTemplates={handleOpenTemplates}
        onOpenMarketplace={handleOpenMarketplace}
        onOpenWallet={() => handleOpenWallet()}
        onOpenSupport={() => handleOpenSupport()}
        onExportHtml={handleExportHtml}
        canExport={activeProject.html.trim().length > 0}
      />

      {/* Mobile Navigation Bar */}
      <div className="md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center justify-between gap-2 shrink-0">
        <div
          role="group"
          aria-label="Mobile view switcher"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activePage === 'home' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {lang === 'ar' ? 'الموقع' : 'Home'}
          </button>
          <button
            type="button"
            onClick={() => setActivePage('studio')}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activePage === 'studio' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {lang === 'ar' ? 'الاستوديو' : 'Studio'}
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleOpenWallet()}
            className="px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap shrink-0"
          >
            {lang === 'ar' ? 'المحفظة' : 'Wallet'}
          </button>
          <button
            type="button"
            onClick={handleOpenMarketplace}
            className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0"
          >
            {lang === 'ar' ? 'المتجر' : 'Market'}
          </button>
          <button
            type="button"
            onClick={() => handleOpenSupport()}
            className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
          >
            {lang === 'ar' ? 'الدعم' : 'Support'}
          </button>
        </div>
      </div>

      {activePage === 'home' ? (
        <WebsiteHome
          lang={lang}
          onEnterStudio={() => setActivePage('studio')}
          onOpenTemplates={handleOpenTemplates}
          onOpenMarketplace={handleOpenMarketplace}
          onOpenWallet={() => handleOpenWallet()}
          onOpenSupport={handleOpenSupport}
        />
      ) : (
        <>
          {/* Mobile Studio Builder / Canvas Switcher */}
          <div className="lg:hidden bg-slate-50 border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2 shrink-0">
            <div
              role="group"
              aria-label="Mobile workspace panel"
              className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg flex-1"
            >
              <button
                type="button"
                onClick={() => setMobilePanel('builder')}
                aria-pressed={mobilePanel === 'builder'}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mobilePanel === 'builder'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                {lang === 'ar' ? 'المُنشئ الذكي' : 'Builder'}
              </button>
              <button
                type="button"
                onClick={() => setMobilePanel('canvas')}
                aria-pressed={mobilePanel === 'canvas'}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mobilePanel === 'canvas'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                {lang === 'ar' ? 'المعاينة والكود' : 'Preview & Code'}
              </button>
            </div>
          </div>

          <main
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
            className="flex-1 flex min-h-0 overflow-hidden"
          >
            <div
              className={`${
                mobilePanel === 'builder' ? 'flex' : 'hidden'
              } lg:flex w-full lg:w-auto min-h-0`}
            >
              <PromptSidebar
                lang={lang}
                projects={projects}
                activeProject={activeProject}
                prompt={prompt}
                builderMode={builderMode}
                isGenerating={isGenerating}
                buildStage={buildStage}
                buildProgressLabel={buildProgressLabel}
                liveRequirements={liveRequirements}
                error={error}
                onPromptChange={(val) => {
                  setPrompt(val);
                  if (error) setError(null);
                }}
                onBuilderModeChange={setBuilderMode}
                onSelectProject={handleSelectProject}
                onCreateProject={handleCreateProject}
                onDeleteProject={handleDeleteProject}
                onTargetChange={handleTargetChange}
                onSubmitPrompt={handleSubmitPrompt}
                onRestoreVersion={handleRestoreVersion}
                onOpenTemplates={handleOpenTemplates}
                onOpenSupport={() => handleOpenSupport()}
              />
            </div>

            <div
              className={`${
                mobilePanel === 'canvas' ? 'flex' : 'hidden'
              } lg:flex flex-1 min-w-0 min-h-0`}
            >
              <PreviewCanvas
                lang={lang}
                project={activeProject}
                viewMode={viewMode}
                viewport={viewport}
                isGenerating={isGenerating}
                buildProgressLabel={buildProgressLabel}
                onViewModeChange={setViewMode}
                onViewportChange={setViewport}
                onCodeChange={(nextHtml) =>
                  updateProject({
                    ...activeProject,
                    html: nextHtml,
                    updatedAt: new Date().toISOString(),
                  })
                }
                onOpenTemplates={handleOpenTemplates}
                onOpenPublished={() => setPublishedOpen(true)}
                onUseQuickPrompt={handleUseQuickPrompt}
              />
            </div>
          </main>
        </>
      )}

      {/* Floating AI Customer Service Launcher on Public Website */}
      {activePage === 'home' &&
        !supportOpen &&
        !walletOpen &&
        !publishedOpen &&
        !marketplaceOpen &&
        !templatesOpen && (
          <button
            type="button"
            onClick={() => handleOpenSupport()}
            aria-label="Open AI Customer Support"
            className={`fixed bottom-5 ${
              lang === 'ar' ? 'left-5' : 'right-5'
            } z-40 inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl shadow-md transition-colors`}
          >
            <MessageSquare className="w-4 h-4 text-blue-400" aria-hidden="true" />
            <span>{lang === 'ar' ? 'خدمة العملاء AI' : 'AI Support'}</span>
          </button>
        )}

      <TemplatesModal
        key={templateFilter + String(templatesOpen)}
        isOpen={templatesOpen}
        templates={STARTER_TEMPLATES}
        initialFilter={templateFilter}
        onClose={() => setTemplatesOpen(false)}
        onSelectTemplate={handleSelectTemplate}
      />

      <PublishedModal
        isOpen={publishedOpen}
        activeProject={activeProject}
        lang={lang}
        onClose={() => setPublishedOpen(false)}
        onOpenMarketplace={handleOpenMarketplace}
        onOpenWallet={() => handleOpenWallet()}
      />

      <MarketplaceModal
        isOpen={marketplaceOpen}
        onClose={() => setMarketplaceOpen(false)}
        onOpenPublished={handleOpenPublished}
        onOpenWallet={(email) => handleOpenWallet(email)}
      />

      <WalletModal
        isOpen={walletOpen}
        lang={lang}
        initialEmail={walletEmail}
        onClose={() => setWalletOpen(false)}
        onOpenMarketplace={handleOpenMarketplace}
      />

      <SupportDrawer
        key={lang}
        isOpen={supportOpen}
        projectName={activeProject.name}
        target={activeProject.target}
        lang={lang}
        pendingQuestion={pendingSupportQuestion}
        onClearPendingQuestion={() => setPendingSupportQuestion(null)}
        onClose={() => setSupportOpen(false)}
      />

      <OfflineIndicator />
    </div>
  );
}
