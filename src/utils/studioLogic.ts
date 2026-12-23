import type {
  AppTarget,
  AppVersion,
  BuilderMode,
  DeviceViewport,
  RequirementSpecItem,
  StarterTemplate,
  StudioProject,
} from '../types/studio';

export interface PromptValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePrompt(prompt: string): PromptValidationResult {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Describe the web or mobile app you want to build.',
    };
  }
  if (trimmed.length < 4) {
    return {
      valid: false,
      error: 'Add a few more details so the generator knows what to build.',
    };
  }
  if (trimmed.length > 8000) {
    return {
      valid: false,
      error: 'Prompt must be 8,000 characters or fewer.',
    };
  }
  return { valid: true };
}

export function sanitizeProjectName(name: string, fallback = 'Untitled App'): string {
  const cleaned = name.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return fallback;
  }
  return cleaned.slice(0, 60);
}

export function extractHtmlFromResponse(raw: string): string {
  let cleaned = raw.trim();
  const fencedMatch = cleaned.match(/^```(?:html|xml)?\s*\n([\s\S]*?)\n```$/i);
  if (fencedMatch && fencedMatch[1]) {
    cleaned = fencedMatch[1].trim();
  } else {
    cleaned = cleaned
      .replace(/^```(?:html|xml)?\s*\n?/i, '')
      .replace(/\n?```$/i, '')
      .trim();
  }

  if (!cleaned) {
    return '';
  }

  if (!/<!doctype html>/i.test(cleaned) && !/<html[\s>]/i.test(cleaned)) {
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #ffffff; color: #0f172a; }
    </style>
  </head>
  <body>
    ${cleaned}
  </body>
</html>`;
  }

  return cleaned;
}

export interface ViewportSpec {
  widthPx: number | null;
  heightPx: number | null;
  label: string;
  dimensionsLabel: string;
}

export function getViewportSpec(viewport: DeviceViewport): ViewportSpec {
  switch (viewport) {
    case 'mobile':
      return {
        widthPx: 390,
        heightPx: 844,
        label: 'Mobile',
        dimensionsLabel: '390 × 844',
      };
    case 'tablet':
      return {
        widthPx: 768,
        heightPx: 1024,
        label: 'Tablet',
        dimensionsLabel: '768 × 1024',
      };
    case 'desktop':
    default:
      return {
        widthPx: null,
        heightPx: null,
        label: 'Desktop',
        dimensionsLabel: 'Fluid 100%',
      };
  }
}

export function defaultViewportForTarget(target: AppTarget): DeviceViewport {
  return target === 'mobile' ? 'mobile' : 'desktop';
}

export interface CodeStats {
  lines: number;
  kilobytes: string;
  hasInteractivity: boolean;
}

export function computeCodeStats(html: string): CodeStats {
  if (!html) {
    return { lines: 0, kilobytes: '0.0 KB', hasInteractivity: false };
  }
  const lines = html.split('\n').length;
  const bytes = new TextEncoder().encode(html).length;
  const kilobytes = `${(bytes / 1024).toFixed(1)} KB`;
  const hasInteractivity = /<script[\s>]|onclick=|addEventListener/i.test(html);
  return { lines, kilobytes, hasInteractivity };
}

export function filterTemplates(
  templates: StarterTemplate[],
  targetFilter: AppTarget | 'all',
  query: string,
): StarterTemplate[] {
  const normalizedQuery = query.trim().toLowerCase();
  return templates.filter((item) => {
    if (targetFilter !== 'all' && item.target !== targetFilter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createProjectFromTemplate(template: StarterTemplate): StudioProject {
  const now = new Date().toISOString();
  return {
    id: createId('proj'),
    name: template.name,
    target: template.target,
    description: template.summary,
    screens: template.screens,
    html: template.html,
    updatedAt: now,
    versions: [
      {
        id: createId('ver'),
        prompt: template.prompt,
        summary: `Initialized from ${template.name}`,
        html: template.html,
        createdAt: now,
      },
    ],
  };
}

export function createBlankProject(target: AppTarget, name?: string): StudioProject {
  const now = new Date().toISOString();
  const resolvedName = sanitizeProjectName(
    name ?? (target === 'mobile' ? 'Untitled Mobile App' : 'Untitled Web App'),
  );
  return {
    id: createId('proj'),
    name: resolvedName,
    target,
    description:
      target === 'mobile'
        ? 'Blank mobile app canvas ready for your first prompt.'
        : 'Blank web application canvas ready for your first prompt.',
    screens: 1,
    html: '',
    updatedAt: now,
    versions: [],
  };
}

export function appendProjectVersion(
  project: StudioProject,
  params: {
    name?: string;
    summary: string;
    prompt: string;
    html: string;
    screens?: number;
    target?: AppTarget;
    builderMode?: BuilderMode;
    requirements?: RequirementSpecItem[];
    verified?: boolean;
    repairApplied?: boolean;
    architectureNotes?: string;
    designPalette?: string;
    suggestedUpgrades?: string[];
  },
): StudioProject {
  const now = new Date().toISOString();
  const nextVersion: AppVersion = {
    id: createId('ver'),
    prompt: params.prompt.trim(),
    summary: params.summary.trim() || 'Updated build',
    html: params.html,
    createdAt: now,
    builderMode: params.builderMode,
    requirements: params.requirements,
    verified: params.verified,
    repairApplied: params.repairApplied,
    architectureNotes: params.architectureNotes,
    designPalette: params.designPalette,
    suggestedUpgrades: params.suggestedUpgrades,
  };

  return {
    ...project,
    name: params.name ? sanitizeProjectName(params.name, project.name) : project.name,
    target: params.target ?? project.target,
    description: params.summary.trim() || project.description,
    screens: Math.max(1, params.screens ?? project.screens),
    html: params.html,
    updatedAt: now,
    versions: [nextVersion, ...project.versions].slice(0, 20),
  };
}

export function formatRelativeTime(
  isoDate: string,
  nowMs = Date.now(),
  lang: 'ar' | 'en' = 'en',
): string {
  const thenMs = Date.parse(isoDate);
  if (Number.isNaN(thenMs)) {
    return lang === 'ar' ? 'الآن' : 'just now';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - thenMs) / 1000));
  if (diffSec < 45) return lang === 'ar' ? 'الآن' : 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'ar' ? `قبل ${diffMin} د` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'ar' ? `قبل ${diffHr} س` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return lang === 'ar' ? `قبل ${diffDay} ي` : `${diffDay}d ago`;
}
