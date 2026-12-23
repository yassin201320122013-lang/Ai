import { useEffect, useRef, useState } from 'react';
import { MessageSquare, X } from 'lucide-react';
import { LegalModal, type LegalTab } from './components/LegalModal';
import { MarketplaceModal } from './components/MarketplaceModal';
import { MySitesModal } from './components/MySitesModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PreviewCanvas } from './components/PreviewCanvas';
import { PromptSidebar } from './components/PromptSidebar';
import { PublishedModal } from './components/PublishedModal';
import { SupportDrawer } from './components/SupportDrawer';
import { TemplatesModal } from './components/TemplatesModal';
import { TopBar } from './components/TopBar';
import { WalletModal } from './components/WalletModal';
import { WebsiteHome, type SiteLang } from './components/WebsiteHome';
import { useAuth } from './context/AuthContext';
import { QUICK_PROMPTS_BY_LANG, STARTER_TEMPLATES } from './data/starterTemplates';
import {
  deleteProjectFromCloud,
  loadCloudProjects,
  saveProjectToCloud,
  saveThemePreferenceToCloud,
  syncPublishedSiteToCloud,
} from './lib/cloudSync';
import type {
  AppTarget,
  AppVersion,
  BuilderMode,
  BuilderStreamStage,
  DeviceViewport,
  GenerateAppResponse,
  PublishedApp,
  RequirementSpecItem,
  StarterTemplate,
  StudioProject,
  WorkspaceView,
} from './types/studio';
import { parseSseEventChunk } from './utils/builderLogic';
import { injectLogoIntoHtml } from './utils/imageAssetLogic';
import {
  appendProjectVersion,
  createBlankProject,
  createProjectFromTemplate,
  defaultViewportForTarget,
  extractHtmlFromResponse,
  validatePrompt,
} from './utils/studioLogic';
import { stripVisualEditorArtifacts } from './utils/visualEditLogic';
import { createProjectZipBlob } from './utils/zipBuilder';

const STORAGE_KEY = 'forma_studio_projects_v1';
const THEME_STORAGE_KEY = 'forma_theme';

function loadInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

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
  const { user, profileReady, authBusy, authError, signInWithGoogle, signOutUser, clearAuthError } =
    useAuth();
  const [projects, setProjects] = useState<StudioProject[]>(() => loadInitialProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => projects[0].id);
  const [activePage, setActivePage] = useState<'home' | 'studio'>('home');
  const [lang, setLang] = useState<SiteLang>('ar');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadInitialTheme());

  const [prompt, setPrompt] = useState('');
  const [builderMode, setBuilderMode] = useState<BuilderMode>('precision');
  const [isGenerating, setIsGenerating] = useState(false);
  const [buildStage, setBuildStage] = useState<BuilderStreamStage | null>(null);
  const [buildProgressLabel, setBuildProgressLabel] = useState<string | null>(null);
  const [liveRequirements, setLiveRequirements] = useState<RequirementSpecItem[]>([]);
  const [liveDesignPalette, setLiveDesignPalette] = useState<string | null>(null);
  const [referenceImage, setReferenceImage] = useState<{ name: string; dataUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<WorkspaceView>('preview');
  const [viewport, setViewport] = useState<DeviceViewport>(() =>
    defaultViewportForTarget(projects[0].target),
  );
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateFilter, setTemplateFilter] = useState<AppTarget | 'all'>('all');
  const [publishedOpen, setPublishedOpen] = useState(false);
  const [mySitesOpen, setMySitesOpen] = useState(false);
  const [marketplaceOpen, setMarketplaceOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletEmail, setWalletEmail] = useState<string>('yassinhelal2001@gmail.com');
  const [supportOpen, setSupportOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>('privacy');
  const [pendingSupportQuestion, setPendingSupportQuestion] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<'builder' | 'canvas'>('canvas');

  const lastCloudSyncSignatureRef = useRef<string>('');
  const loadedCloudUidRef = useRef<string | null>(null);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
    if (user && profileReady) {
      void saveThemePreferenceToCloud(user.uid, theme);
    }
  }, [theme, user, profileReady]);

  useEffect(() => {
    if (!user) {
      loadedCloudUidRef.current = null;
      return;
    }
    if (user.email) {
      setWalletEmail(user.email);
    }
    if (loadedCloudUidRef.current === user.uid) return;
    loadedCloudUidRef.current = user.uid;

    void loadCloudProjects(user.uid)
      .then((cloudProjects) => {
        if (cloudProjects.length === 0) return;
        setProjects((prev) => {
          const map = new Map<string, StudioProject>();
          for (const item of prev) map.set(item.id, item);
          for (const remote of cloudProjects) {
            const local = map.get(remote.id);
            if (!local || new Date(remote.updatedAt) > new Date(local.updatedAt)) {
              map.set(remote.id, remote);
            }
          }
          return Array.from(map.values());
        });
      })
      .catch(() => {
        // Non-fatal cloud load fallback to local state
      });
  }, [user]);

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

  useEffect(() => {
    if (!user || !profileReady || !activeProject) return;
    const signature = `${user.uid}:${activeProject.id}:${activeProject.name}:${activeProject.updatedAt}:${activeProject.html.length}`;
    if (lastCloudSyncSignatureRef.current === signature) return;

    const timer = window.setTimeout(() => {
      lastCloudSyncSignatureRef.current = signature;
      void saveProjectToCloud(user.uid, activeProject).catch(() => {
        // Non-fatal cloud save failure
      });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [user, profileReady, activeProject]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (templatesOpen) setTemplatesOpen(false);
      else if (publishedOpen) setPublishedOpen(false);
      else if (mySitesOpen) setMySitesOpen(false);
      else if (marketplaceOpen) setMarketplaceOpen(false);
      else if (walletOpen) setWalletOpen(false);
      else if (supportOpen) setSupportOpen(false);
      else if (legalOpen) setLegalOpen(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [templatesOpen, publishedOpen, mySitesOpen, marketplaceOpen, walletOpen, supportOpen, legalOpen]);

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
    if (user) {
      void deleteProjectFromCloud(user.uid, projectId).catch(() => {});
    }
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

  const handleSubmitPrompt = async (
    overridePrompt?: string,
    projectOverride?: StudioProject,
  ) => {
    const effectiveProject = projectOverride ?? activeProject;
    const rawPrompt = typeof overridePrompt === 'string' ? overridePrompt : prompt;
    const validation = validatePrompt(rawPrompt);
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
    setLiveDesignPalette(null);

    const payload = {
      prompt: rawPrompt.trim(),
      target: effectiveProject.target,
      currentHtml: effectiveProject.html || undefined,
      projectName: effectiveProject.name,
      mode: builderMode,
      referenceImageDataUrl: referenceImage?.dataUrl || undefined,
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
              } else if (ev.type === 'spec') {
                if (Array.isArray(ev.requirements)) {
                  setLiveRequirements(ev.requirements);
                }
                if (ev.designPalette) {
                  setLiveDesignPalette(ev.designPalette);
                }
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

      const updated = appendProjectVersion(effectiveProject, {
        name: finalResult.name,
        summary: finalResult.summary || rawPrompt.trim(),
        prompt: rawPrompt.trim(),
        html: cleanHtml,
        screens: finalResult.screens,
        target: effectiveProject.target,
        builderMode: finalResult.builderMode ?? builderMode,
        requirements: finalResult.requirements,
        verified: finalResult.verified,
        repairApplied: finalResult.repairApplied,
        architectureNotes: finalResult.architectureNotes,
        designPalette: finalResult.designPalette,
        suggestedUpgrades: finalResult.suggestedUpgrades,
      });

      updateProject(updated);
      setPrompt('');
      setReferenceImage(null);
      setMobilePanel('canvas');
    } catch {
      setError('Unable to reach the generation service. Check your connection and try again.');
    } finally {
      setIsGenerating(false);
      setBuildStage(null);
      setBuildProgressLabel(null);
    }
  };

  const handleQuickBuildFromHome = (ideaPrompt: string, target: AppTarget) => {
    const cleanPrompt = ideaPrompt.trim();
    if (!cleanPrompt) {
      setActivePage('studio');
      return;
    }
    const created = createBlankProject(target, cleanPrompt.slice(0, 42));
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setViewport(defaultViewportForTarget(target));
    setPrompt(cleanPrompt);
    setReferenceImage(null);
    setError(null);
    setActivePage('studio');
    setMobilePanel('canvas');
    void handleSubmitPrompt(cleanPrompt, created);
  };

  const handleRemixIdeaFromHome = (appName: string, summary: string, target: AppTarget) => {
    const starterPrompt =
      lang === 'ar'
        ? `صمّم نسخة مخصصة وحديثة مستوحاة من "${appName}": ${summary}. أضف بحثاً فورياً، بيانات عربية جاهزة، وتصميماً متجاوباً عالي التباين.`
        : `Design a customized modern version inspired by "${appName}": ${summary}. Include live search, rich sample data, and clean responsive design.`;
    const created = createBlankProject(target, appName);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setViewport(defaultViewportForTarget(target));
    setPrompt(starterPrompt);
    setReferenceImage(null);
    setError(null);
    setActivePage('studio');
    setMobilePanel('builder');
    window.setTimeout(() => {
      document.getElementById('app-prompt-input')?.focus();
    }, 60);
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
    const cleanHtml = stripVisualEditorArtifacts(activeProject.html);
    if (!cleanHtml.trim()) return;
    const blob = new Blob([cleanHtml], { type: 'text/html;charset=utf-8' });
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

  const handleExportZip = () => {
    const cleanHtml = stripVisualEditorArtifacts(activeProject.html);
    if (!cleanHtml.trim()) return;
    const blob = createProjectZipBlob({
      name: activeProject.name,
      target: activeProject.target,
      description: activeProject.description,
      html: cleanHtml,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug = activeProject.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    link.href = url;
    link.download = `${slug || 'forma-app'}-project.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleVisualEditCommit = (nextHtml: string, summary: string) => {
    const cleanHtml = stripVisualEditorArtifacts(nextHtml);
    const updated = appendProjectVersion(activeProject, {
      name: activeProject.name,
      summary,
      prompt: summary,
      html: cleanHtml,
      screens: activeProject.screens,
      target: activeProject.target,
    });
    updateProject(updated);
  };

  const closeAllOverlays = () => {
    setTemplatesOpen(false);
    setPublishedOpen(false);
    setMySitesOpen(false);
    setMarketplaceOpen(false);
    setWalletOpen(false);
    setSupportOpen(false);
    setLegalOpen(false);
  };

  const handleOpenTemplates = (filter: AppTarget | 'all') => {
    setTemplateFilter(filter);
    closeAllOverlays();
    setTemplatesOpen(true);
  };

  const handleOpenMarketplace = () => {
    closeAllOverlays();
    setMarketplaceOpen(true);
  };

  const handleOpenMySites = () => {
    closeAllOverlays();
    setMySitesOpen(true);
  };

  const handleOpenWallet = (email?: string) => {
    closeAllOverlays();
    if (email && email.trim()) {
      setWalletEmail(email.trim());
    }
    setWalletOpen(true);
  };

  const handleOpenPublished = () => {
    closeAllOverlays();
    setActivePage('studio');
    setPublishedOpen(true);
  };

  const handleOpenSupport = (initialQuestion?: string) => {
    closeAllOverlays();
    if (initialQuestion && initialQuestion.trim()) {
      setPendingSupportQuestion(initialQuestion.trim());
    }
    setSupportOpen(true);
  };

  const handleOpenLegal = (tab: LegalTab) => {
    closeAllOverlays();
    setLegalTab(tab);
    setLegalOpen(true);
  };

  const handleInsertLogo = (dataUrl: string, altText: string) => {
    if (!activeProject.html.trim()) return;
    const nextHtml = injectLogoIntoHtml(activeProject.html, dataUrl, altText);
    updateProject({
      ...activeProject,
      html: nextHtml,
      updatedAt: new Date().toISOString(),
    });
    setMobilePanel('canvas');
  };

  const handleSitePublished = (site: PublishedApp) => {
    if (user) {
      void syncPublishedSiteToCloud(user.uid, site).catch(() => {});
    }
  };

  const handleUseQuickPrompt = () => {
    setPrompt(QUICK_PROMPTS_BY_LANG[lang][activeProject.target][0]);
    setMobilePanel('builder');
    window.setTimeout(() => {
      document.getElementById('app-prompt-input')?.focus();
    }, 50);
  };

  return (
    <div className="h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      <TopBar
        activePage={activePage}
        lang={lang}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onToggleLang={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
        onGoHome={() => {
          closeAllOverlays();
          setActivePage('home');
        }}
        onFocusStudio={() => {
          closeAllOverlays();
          setActivePage('studio');
        }}
        onOpenTemplates={handleOpenTemplates}
        onOpenMarketplace={handleOpenMarketplace}
        onOpenMySites={handleOpenMySites}
        onOpenWallet={() => handleOpenWallet()}
        onOpenSupport={() => handleOpenSupport()}
        onExportHtml={handleExportHtml}
        onExportZip={handleExportZip}
        canExport={activeProject.html.trim().length > 0}
        user={
          user
            ? {
                displayName: user.displayName,
                email: user.email,
                photoURL: user.photoURL,
              }
            : null
        }
        authBusy={authBusy}
        onSignIn={() => void signInWithGoogle()}
        onSignOut={() => void signOutUser()}
      />

      {authError && (
        <div
          role="alert"
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0"
        >
          <span>{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            aria-label="Dismiss auth notice"
            className="p-1 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Mobile Navigation Bar */}
      <div
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0"
      >
        <div
          role="group"
          aria-label="Mobile view switcher"
          className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
        >
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activePage === 'home' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {lang === 'ar' ? 'الموقع' : 'Home'}
          </button>
          <button
            type="button"
            onClick={() => setActivePage('studio')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activePage === 'studio' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {lang === 'ar' ? 'الاستوديو' : 'Studio'}
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={handleOpenMySites}
            className="px-2 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 rounded-md whitespace-nowrap shrink-0"
          >
            {lang === 'ar' ? 'مواقعي' : 'Sites'}
          </button>
          <button
            type="button"
            onClick={() => handleOpenWallet()}
            className="px-2 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 rounded-md whitespace-nowrap shrink-0"
          >
            {lang === 'ar' ? 'المحفظة' : 'Wallet'}
          </button>
          <button
            type="button"
            onClick={() => handleOpenSupport()}
            className="px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-md whitespace-nowrap shrink-0"
          >
            {lang === 'ar' ? 'الدعم' : 'Support'}
          </button>
        </div>
      </div>

      {activePage === 'home' ? (
        <WebsiteHome
          lang={lang}
          onEnterStudio={() => setActivePage('studio')}
          onQuickBuild={handleQuickBuildFromHome}
          onRemixIdea={handleRemixIdeaFromHome}
          onOpenTemplates={handleOpenTemplates}
          onOpenMarketplace={handleOpenMarketplace}
          onOpenWallet={() => handleOpenWallet()}
          onOpenSupport={handleOpenSupport}
          onOpenLegal={handleOpenLegal}
        />
      ) : (
        <>
          {/* Mobile Studio Builder / Canvas Switcher */}
          <div className="lg:hidden bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-2 shrink-0">
            <div
              role="group"
              aria-label="Mobile workspace panel"
              className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg flex-1"
            >
              <button
                type="button"
                onClick={() => setMobilePanel('builder')}
                aria-pressed={mobilePanel === 'builder'}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mobilePanel === 'builder'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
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
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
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
                liveDesignPalette={liveDesignPalette}
                referenceImage={referenceImage}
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
                onSubmitPrompt={() => void handleSubmitPrompt()}
                onQuickUpgrade={(upgradePrompt) => {
                  setPrompt(upgradePrompt);
                  void handleSubmitPrompt(upgradePrompt);
                }}
                onSetReferenceImage={setReferenceImage}
                onRestoreVersion={handleRestoreVersion}
                onInsertLogo={handleInsertLogo}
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
                onVisualEditCommit={handleVisualEditCommit}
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
        !mySitesOpen &&
        !marketplaceOpen &&
        !templatesOpen &&
        !legalOpen && (
          <button
            type="button"
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
            onClick={() => handleOpenSupport()}
            aria-label={lang === 'ar' ? 'فتح خدمة العملاء بالذكاء الاصطناعي' : 'Open AI Customer Support'}
            className={`fixed bottom-3 sm:bottom-5 ${
              lang === 'ar' ? 'left-3 sm:left-5' : 'right-3 sm:right-5'
            } z-40 inline-flex items-center gap-2 p-2.5 sm:px-4 sm:py-3 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 border border-slate-700 dark:border-blue-500 rounded-full shadow-lg transition-colors whitespace-nowrap`}
          >
            <MessageSquare className="w-4 h-4 text-blue-400 dark:text-white shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{lang === 'ar' ? 'دعم ذكي' : 'AI Support'}</span>
          </button>
        )}

      <TemplatesModal
        key={templateFilter + String(templatesOpen)}
        isOpen={templatesOpen}
        lang={lang}
        templates={STARTER_TEMPLATES}
        initialFilter={templateFilter}
        onClose={() => setTemplatesOpen(false)}
        onSelectTemplate={handleSelectTemplate}
      />

      <MySitesModal
        isOpen={mySitesOpen}
        lang={lang}
        onClose={() => setMySitesOpen(false)}
        onOpenPublish={handleOpenPublished}
      />

      <PublishedModal
        isOpen={publishedOpen}
        activeProject={activeProject}
        lang={lang}
        ownerUid={user?.uid}
        onSitePublished={handleSitePublished}
        onClose={() => setPublishedOpen(false)}
        onOpenMarketplace={handleOpenMarketplace}
        onOpenWallet={() => handleOpenWallet()}
      />

      <MarketplaceModal
        isOpen={marketplaceOpen}
        lang={lang}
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

      <LegalModal
        isOpen={legalOpen}
        initialTab={legalTab}
        lang={lang}
        onClose={() => setLegalOpen(false)}
        onOpenSupport={() => handleOpenSupport()}
      />

      <OfflineIndicator />
    </div>
  );
}
