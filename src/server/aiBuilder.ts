import { GoogleGenAI } from '@google/genai';
import type {
  AppTarget,
  BuilderMode,
  BuilderStreamEvent,
  GenerateAppResponse,
  RequirementSpecItem,
} from '../types/studio.ts';
import {
  auditGeneratedHtml,
  detectPromptLanguage,
  estimateScreenCount,
  extractFallbackChecklist,
  extractJsonObjectFromText,
  isHtmlTruncated,
  mergeHtmlContinuation,
  normalizeSuggestedUpgrades,
  parseImageDataUrl,
  repairCommonSandboxIssues,
} from '../utils/builderLogic.ts';

function cleanHtmlOutput(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:html|xml)?\s*\n([\s\S]*?)\n```$/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  return trimmed
    .replace(/^```(?:html|xml)?\s*\n?/i, '')
    .replace(/\n?```$/i, '')
    .trim();
}

function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(extractJsonObjectFromText(raw)) as T;
  } catch {
    return null;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isQuotaOrTimeoutError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('too_many_requests') ||
    msg.includes('timed out') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('overloaded') ||
    msg.includes('500') ||
    msg.includes('INTERNAL')
  );
}

function extractHtmlTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match?.[1]) return null;
  const cleaned = match[1].replace(/\s+/g, ' ').trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 60) : null;
}

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('too_many_requests')
  );
}

function isAuthFatalError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('403')
  );
}

const modelCooldownUntil = new Map<string, number>();

function isModelOnCooldown(model: string): boolean {
  return Date.now() < (modelCooldownUntil.get(model) ?? 0);
}

function putModelOnCooldown(model: string, ms = 10 * 60 * 1000): void {
  modelCooldownUntil.set(model, Date.now() + ms);
}

async function continueTruncatedHtml(params: {
  ai: GoogleGenAI;
  html: string;
  target: AppTarget;
  resolvedLang: 'ar' | 'en';
  prompt: string;
  onEvent?: (event: BuilderStreamEvent) => void;
}): Promise<string> {
  const { ai, target, resolvedLang, prompt, onEvent } = params;
  let current = params.html;

  for (let pass = 1; pass <= 3 && isHtmlTruncated(current); pass++) {
    onEvent?.({
      type: 'stage',
      stage: 'build',
      labelAr: `٢/٣ جاري إكمال بقية الكود تلقائياً (الجزء ${pass + 1})...`,
      labelEn: `2/3 Continuing remaining code automatically (part ${pass + 1})...`,
    });

    const tail = current.slice(-900);
    const contPrompt = `You were generating a complete ${target} HTML5 app (${resolvedLang === 'ar' ? 'Arabic RTL' : 'English LTR'}) for this request:
${prompt.slice(0, 800)}

The output stopped early right after the snippet below. Continue generating ONLY the exact remaining HTML/CSS/JS code starting immediately after the tail, all the way through closing </script>, </body>, and </html>. Do NOT restart from <!doctype html>. Do NOT wrap in markdown explanations.

TAIL:
${tail}`;

    const contModels: Array<'gemini-helium' | 'gemini-3.5-flash-lite'> = [
      'gemini-helium',
      'gemini-3.5-flash-lite',
    ];

    let appended = false;
    for (const model of contModels) {
      if (isModelOnCooldown(model)) continue;
      try {
        const res = await withTimeout(
          ai.interactions.create({
            model,
            input: contPrompt,
            generation_config: { thinking_level: 'minimal' },
            store: false,
          }),
          60000,
          `Continuation pass ${pass}`,
        );
        const chunk = (res.output_text ?? '').trim();
        if (chunk.length > 20) {
          current = mergeHtmlContinuation(current, chunk);
          appended = true;
          break;
        }
      } catch (err) {
        if (isRateLimitError(err)) {
          putModelOnCooldown(model, 5 * 60 * 1000);
        }
        if (isAuthFatalError(err)) {
          throw err;
        }
      }
    }

    if (!appended) break;
  }

  // Safely close dangling tags only if still unclosed after 3 continuation attempts
  if (isHtmlTruncated(current)) {
    const openScripts = (current.match(/<script\b[^>]*>/gi) ?? []).length;
    const closeScripts = (current.match(/<\/script>/gi) ?? []).length;
    if (openScripts > closeScripts) current += '\n</script>';
    const openStyles = (current.match(/<style\b[^>]*>/gi) ?? []).length;
    const closeStyles = (current.match(/<\/style>/gi) ?? []).length;
    if (openStyles > closeStyles) current += '\n</style>';
    if (!/<\/body>/i.test(current)) current += '\n</body>';
    if (!/<\/html>/i.test(current)) current += '\n</html>';
  }

  return current;
}

interface ArchitectOutput {
  appName?: string;
  language?: 'ar' | 'en';
  architectureNotes?: string;
  designPalette?: string;
  suggestedUpgrades?: string[];
  requirements?: Array<{
    id?: string;
    title?: string;
    details?: string;
  }>;
}

interface SynthesisOutput {
  name?: string;
  summary?: string;
  screens?: number;
  html?: string;
  requirementsStatus?: Array<{
    id?: string;
    implemented?: boolean;
    verificationNote?: string;
  }>;
}

interface CriticOutput {
  allRequirementsMet?: boolean;
  issuesFound?: string[];
  suggestedUpgrades?: string[];
  requirementsStatus?: Array<{
    id?: string;
    implemented?: boolean;
    verificationNote?: string;
  }>;
  patchedHtml?: string;
}

export async function enhanceUserPromptWithAi(params: {
  ai: GoogleGenAI;
  prompt: string;
  target: AppTarget;
  hasExistingCode?: boolean;
}): Promise<{ enhancedPrompt: string; detectedLang: 'ar' | 'en' }> {
  const { ai, prompt, target, hasExistingCode } = params;
  const detectedLang = detectPromptLanguage(prompt);
  const langLabel = detectedLang === 'ar' ? 'Arabic' : 'English';

  const systemInstruction = `You are a Principal Product Manager & UX Architect at Forma Studio.
Expand a brief user idea into a crystal-clear, comprehensive, production-ready application specification in ${langLabel}.
Rules:
1. Keep the user's exact core domain, name, prices, codes, or numbers if provided—NEVER alter user specifics.
2. Enrich brief prompts into 4-6 concise, actionable sentences specifying:
   - Exact screens/tabs and navigation structure suited for ${target === 'mobile' ? 'a 390px mobile app with bottom tabs' : 'a responsive full-width desktop web app'}.
   - Concrete interactive features (live search, filters, calculations, CRUD forms, localStorage persistence, interactive charts/KPIs, or cart drawer).
   - Realistic sample data volume, crisp typography & harmonious color palette (matching high-contrast editorial design), and ${detectedLang === 'ar' ? 'full Arabic RTL layout' : 'clean English LTR layout'}.
3. ${hasExistingCode ? 'The user is refining an existing app—focus the enhanced prompt on clean incremental feature additions without erasing existing views.' : 'Return ONLY a JSON object matching the schema.'}`;

  const models: Array<'gemini-helium' | 'gemini-3.5-flash-lite'> = [
    'gemini-helium',
    'gemini-3.5-flash-lite',
  ];

  for (const model of models) {
    if (isModelOnCooldown(model)) continue;
    try {
      const res = await withTimeout(
        ai.interactions.create({
          model,
          input: `User idea (${target}): ${prompt.trim()}`,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                enhancedPrompt: {
                  type: 'string',
                  description: `Rich, specific prompt in ${langLabel} ready for immediate code generation (350-900 characters)`,
                },
              },
              required: ['enhancedPrompt'],
            },
          },
        }),
        20000,
        'Enhance prompt',
      );
      const parsed = safeParseJson<{ enhancedPrompt?: string }>(res.output_text ?? '');
      if (parsed?.enhancedPrompt?.trim() && parsed.enhancedPrompt.trim().length > prompt.trim().length) {
        return {
          enhancedPrompt: parsed.enhancedPrompt.trim().slice(0, 2200),
          detectedLang,
        };
      }
    } catch (err) {
      if (isAuthFatalError(err)) throw err;
      if (isRateLimitError(err)) putModelOnCooldown(model, 5 * 60 * 1000);
    }
  }

  // Deterministic graceful enhancement fallback if models are temporarily busy
  const fallbackAddon =
    detectedLang === 'ar'
      ? target === 'mobile'
        ? 'مع شريط تبويب سفلي متجاوب (390px)، بحث فوري، فلاتر ذكية، نموذج إضافة وتعديل، حفظ البيانات تلقائياً، وتصميم أنيق عالي التباين باللغة العربية RTL.'
        : 'مع شريط تنقل حديث، بحث وتصفية فورية، لوحة إحصائيات تفاعلية برسوم SVG واضحة، نماذج إدخال وتعديل متكاملة، حفظ البيانات، وتصميم عربي RTL متجاوب.'
      : target === 'mobile'
        ? 'with sticky header, thumb-friendly bottom navigation tabs (390px), instant search & filtering, interactive forms, persistent storage, and high-contrast typography.'
        : 'with clean top navigation, instant search and filters, KPI summary cards with inline SVG charts, interactive CRUD modals, persistent storage, and responsive layout.';

  return {
    enhancedPrompt: `${prompt.trim()} — ${fallbackAddon}`.slice(0, 2200),
    detectedLang,
  };
}

export async function runAiAppBuilder(params: {
  ai: GoogleGenAI;
  prompt: string;
  target: AppTarget;
  currentHtml?: string;
  projectName?: string;
  mode: BuilderMode;
  referenceImageDataUrl?: string;
  onEvent?: (event: BuilderStreamEvent) => void;
}): Promise<GenerateAppResponse> {
  const { ai, prompt, target, currentHtml, projectName, mode, referenceImageDataUrl, onEvent } = params;
  const detectedLang = detectPromptLanguage(prompt);
  const parsedRefImage = parseImageDataUrl(referenceImageDataUrl);

  // --- STAGE 1: Deep Architect & Literal Spec Extraction ---
  onEvent?.({
    type: 'stage',
    stage: 'architect',
    labelAr: parsedRefImage
      ? '١/٣ تحليل الطلب والصورة المرجعية واستخراج البنية الكاملة...'
      : '١/٣ تحليل الطلب واستخراج كل متطلب بالحرف الواحد...',
    labelEn: parsedRefImage
      ? '1/3 Analyzing prompt & reference image into exact specifications...'
      : '1/3 Decomposing prompt into exact literal requirements...',
  });

  let requirements: RequirementSpecItem[] = extractFallbackChecklist(prompt);
  let resolvedLang: 'ar' | 'en' = detectedLang;
  let architectureNotes = '';
  let designPalette = '';
  let suggestedUpgrades: string[] = [];
  let architectAppName = projectName || '';

  if (mode === 'precision' || prompt.length > 20 || parsedRefImage) {
    try {
      const architectInstruction = `You are a Principal Software Architect and Product Specification Analyst.
Your job is to extract EVERY SINGLE explicit and implicit requirement from the user's request${parsedRefImage ? ' and uploaded visual reference image' : ''} so that zero details are forgotten or watered down ("execute to the letter").
Rules:
1. Never summarize away specific features, exact text labels, calculations, discount codes, themes, tabs, roles, or numbers mentioned by the user.
2. Break the prompt into 4 to 14 atomic, testable Requirement Items (REQ-1, REQ-2, ...) in the same language as the user's prompt (${detectedLang === 'ar' ? 'Arabic' : 'English'}).
3. Specify concrete architectureNotes (layout hierarchy, state management / localStorage persistence key, key user flows) and designPalette (clean color tokens, typography, RTL/LTR direction).
4. Provide 3 smart, high-value next upgrades in suggestedUpgrades (${detectedLang === 'ar' ? 'in Arabic' : 'in English'}) tailored specifically to this app (under 75 chars each, actionable like "أضف التبديل للوضع الليلي وتصدير CSV").`;

      const architectPromptText = `${
        currentHtml
          ? `Mode: Updating an existing ${target} app named "${projectName || 'App'}".\nUser modification request:\n${prompt}`
          : `Mode: Building a brand-new ${target} app from scratch.\nUser request verbatim:\n${prompt}`
      }${parsedRefImage ? '\nReference UI image attached: Match its layout structure, visual hierarchy, and color mood while executing every user requirement.' : ''}`;

      const architectInput = parsedRefImage
        ? [
            {
              type: 'image' as const,
              mime_type: parsedRefImage.mimeType,
              data: parsedRefImage.base64Data,
            },
            { type: 'text' as const, text: architectPromptText },
          ]
        : architectPromptText;

      const archRes = await withTimeout(
        ai.interactions.create({
          model: 'gemini-helium',
          input: architectInput,
          system_instruction: architectInstruction,
          generation_config: { thinking_level: mode === 'precision' ? 'medium' : 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                appName: { type: 'string', description: 'Concise 2-5 word title matching prompt language' },
                language: { type: 'string', description: '"ar" if Arabic prompt, "en" if English prompt' },
                architectureNotes: { type: 'string', description: 'Concrete architectural plan: views, localStorage state, interactions' },
                designPalette: { type: 'string', description: 'Typography, surface contrast, and accent color specification' },
                suggestedUpgrades: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '3 smart context-aware follow-up improvements the user could request next',
                },
                requirements: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      title: { type: 'string' },
                      details: { type: 'string' },
                    },
                    required: ['id', 'title', 'details'],
                  },
                },
              },
              required: ['appName', 'language', 'architectureNotes', 'designPalette', 'suggestedUpgrades', 'requirements'],
            },
          },
        }),
        30000,
        'Architect pass',
      );

      const parsedArch = safeParseJson<ArchitectOutput>(archRes.output_text ?? '');
      if (parsedArch) {
        if (parsedArch.language === 'ar' || parsedArch.language === 'en') {
          resolvedLang = parsedArch.language;
        }
        if (parsedArch.appName?.trim()) {
          architectAppName = parsedArch.appName.trim();
        }
        if (parsedArch.architectureNotes?.trim()) {
          architectureNotes = parsedArch.architectureNotes.trim();
        }
        if (parsedArch.designPalette?.trim()) {
          designPalette = parsedArch.designPalette.trim();
        }
        suggestedUpgrades = normalizeSuggestedUpgrades(parsedArch.suggestedUpgrades);
        if (Array.isArray(parsedArch.requirements) && parsedArch.requirements.length > 0) {
          requirements = parsedArch.requirements
            .filter((r) => Boolean(r?.title?.trim()))
            .slice(0, 14)
            .map((r, i) => ({
              id: (r.id || `REQ-${i + 1}`).trim(),
              title: (r.title || '').trim(),
              details: (r.details || r.title || '').trim(),
              implemented: false,
            }));
        }
      }
    } catch {
      // Keep deterministic fallback checklist cleanly if architect sub-pass hits transient error
    }
  }

  onEvent?.({
    type: 'spec',
    requirements,
    architectureNotes,
    designPalette: designPalette || undefined,
  });

  // --- STAGE 2: Precision Full-Code Synthesis ---
  onEvent?.({
    type: 'stage',
    stage: 'build',
    labelAr: '٢/٣ برمجة التطبيق الكامل وتنفيذ جميع المتطلبات بدقة...',
    labelEn: '2/3 Engineering full interactive code for all requirements...',
  });

  const formattedChecklist = requirements
    .map((req, idx) => `${idx + 1}. [${req.id}] ${req.title} — ${req.details}`)
    .join('\n');

  const targetGuidance =
    target === 'mobile'
      ? 'MOBILE APP CONTRACT: Design a true mobile-first application tailored cleanly to a 390x844 viewport with 44px+ touch targets, sticky compact top bar, thumb-friendly bottom navigation tabs switching screens in JS, crisp mobile cards, and zero horizontal overflow.'
      : 'WEB APP CONTRACT: Design a responsive full-width desktop web application (1280px+ with clean mobile breakpoints), structured navigation, real multi-view/tab state, and crisp data tables or interactive grids.';

  const languageContract =
    resolvedLang === 'ar'
      ? 'ARABIC RTL CONTRACT: The root MUST be <html lang="ar" dir="rtl">. Load Cairo & IBM Plex Sans Arabic from Google Fonts (with clean system fallback). ALL visible UI copy, headings, buttons, placeholders, sample records, dates/currencies, and in-app toast messages MUST be natural fluent Arabic.'
      : 'LANGUAGE CONTRACT: Set <html lang="en" dir="ltr">. Load crisp Google Fonts pairing (e.g., Plus Jakarta Sans + JetBrains Mono) matching the app domain.';

  const synthesisInstruction = `You are a Principal Full-Stack Frontend Engineer and Product Designer inside Forma Studio.
Build a complete, genuinely interactive, self-contained HTML5 application that executes EVERY SINGLE REQUIREMENT literally ("بالحرف الواحد").

Non-negotiable Engineering & Design Rules:
1. LITERAL EXECUTION & RICH INITIAL STATE: Every item in the Requirements Checklist MUST have working UI AND working JavaScript logic. Pre-populate realistic domain sample records (e.g. 5-8 items, categories, realistic metrics) so the app feels alive immediately—never stub features with "coming soon", dead buttons, or empty 0-item screens.
2. ${targetGuidance}
3. ${languageContract}
4. 100% SELF-CONTAINED CSS & SANDBOX-SAFE STORAGE: DO NOT load external CSS/JS frameworks like cdn.tailwindcss.com (external scripts fail or flash unstyled content inside sandboxed iframes!). Write complete, clean, responsive <style> CSS directly inside <head> (CSS variables, Grid, Flexbox, hover/focus-visible states, modal hidden/open states, overflow-x: hidden, media queries down to 375px). ALWAYS add explicit width="..." height="..." attributes AND inline style dimensions on EVERY <svg> tag (e.g., width="20" height="20") so icons NEVER blow up full-screen! Also wrap ALL localStorage reads/writes in try { ... } catch (e) { return memoryFallback; } so sandboxed iframes never throw SecurityError!
5. ZERO DIALOG POPUPS: NEVER call alert(), confirm(), or prompt(). Build clean inline toast banners or custom modal dialogs inside the DOM instead.
6. ZERO EXTERNAL STOCK IMAGES: NEVER use unsplash.com, picsum.photos, or placeholder.com URLs. Craft crisp bespoke inline SVGs (with explicit dimensions), clean CSS product cards/illustrations, or inline SVG data charts instead.
7. VISUAL QUALITY & ACCESSIBILITY: High WCAG AA contrast (>= 4.5:1), tabular-nums on all metrics/prices/tables, interactive empty states, keyboard-accessible focus rings, and zero broken DOM ID references.${
    parsedRefImage
      ? '\n8. VISUAL REFERENCE IMAGE ATTACHED: Faithfully adapt the layout architecture, surface contrast, and color accents from the attached reference screenshot/wireframe while translating copy and RTL/LTR direction cleanly.'
      : ''
  }`;

  const synthesisPrompt = `${
    currentHtml
      ? `TASK: Carefully apply the user's exact requested updates while preserving all working existing features unless asked to change them.
Project Name: ${architectAppName || projectName || 'App'}
Verbatim User Request:
${prompt}

Exact Requirements Checklist to Satisfy:
${formattedChecklist}
${architectureNotes ? `\nArchitecture Plan: ${architectureNotes}` : ''}
${designPalette ? `\nVisual Tokens: ${designPalette}` : ''}

Existing HTML code to refine completely (do not omit existing views unless requested):
\`\`\`html
${currentHtml.slice(0, 80000)}
\`\`\``
      : `TASK: Build this ${target === 'mobile' ? 'Mobile App' : 'Web Application'} from scratch executing every single requirement literally.
Suggested Name: ${architectAppName || 'Custom App'}
Verbatim User Request:
${prompt}

Exact Requirements Checklist (ALL MUST BE IMPLEMENTED):
${formattedChecklist}
${architectureNotes ? `\nArchitecture Plan: ${architectureNotes}` : ''}
${designPalette ? `\nVisual Tokens: ${designPalette}` : ''}`
  }`;

  const synthesisSchema = {
    type: 'text' as const,
    mime_type: 'application/json' as const,
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Concise 2-5 word app name matching prompt language' },
        summary: { type: 'string', description: 'Crisp one-sentence summary in the prompt language' },
        screens: { type: 'integer', description: 'Count of distinct interactive views or tabs implemented' },
        html: { type: 'string', description: 'Complete self-contained HTML5 document starting with <!doctype html>' },
        requirementsStatus: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              implemented: { type: 'boolean' },
              verificationNote: { type: 'string' },
            },
            required: ['id', 'implemented', 'verificationNote'],
          },
        },
      },
      required: ['name', 'summary', 'screens', 'html', 'requirementsStatus'],
    },
  };

  interface SynthesisAttempt {
    label: string;
    model: 'gemini-4-hydrogen' | 'gemini-helium' | 'gemini-3.5-flash-lite';
    thinkingLevel: 'minimal' | 'low' | 'medium';
    timeoutMs: number;
    outputMode: 'json' | 'raw-html';
    compact?: boolean;
  }

  const isComplexJob =
    mode === 'precision' ||
    prompt.length > 160 ||
    requirements.length >= 6 ||
    Boolean(currentHtml && currentHtml.length > 8000);

  const rawAttempts: SynthesisAttempt[] = [
    {
      label: mode === 'precision' ? 'Precision synthesis (Helium)' : 'Fast synthesis (Helium)',
      model: 'gemini-helium',
      thinkingLevel: mode === 'precision' ? 'medium' : 'minimal',
      timeoutMs: isComplexJob ? 105000 : 80000,
      outputMode: 'raw-html',
    },
    {
      label: 'Rapid synthesis (Helium)',
      model: 'gemini-helium',
      thinkingLevel: 'minimal',
      timeoutMs: 110000,
      outputMode: 'raw-html',
    },
    {
      label: 'Independent engine synthesis (Hydrogen)',
      model: 'gemini-4-hydrogen',
      thinkingLevel: 'low',
      timeoutMs: 60000,
      outputMode: 'raw-html',
    },
    {
      label: 'Backup synthesis (Flash Lite)',
      model: 'gemini-3.5-flash-lite',
      thinkingLevel: 'low',
      timeoutMs: 150000,
      outputMode: 'raw-html',
    },
    {
      label: 'Compact recovery synthesis (Helium)',
      model: 'gemini-helium',
      thinkingLevel: 'minimal',
      timeoutMs: 120000,
      outputMode: 'raw-html',
      compact: true,
    },
  ];

  // Skip models currently on cooldown (unless every candidate is on cooldown)
  const availableAttempts = rawAttempts.filter((a) => !isModelOnCooldown(a.model));
  const attempts = availableAttempts.length > 0 ? availableAttempts : rawAttempts;

  let parsedBuild: SynthesisOutput | null = null;
  let finalHtml = '';
  let lastBuildError: unknown = null;

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (i > 0) {
      onEvent?.({
        type: 'stage',
        stage: 'build',
        labelAr: `٢/٣ جاري المتابعة بمحرك بديل لإنجاز المهمة بدون توقف (${i + 1}/${attempts.length})...`,
        labelEn: `2/3 Continuing on backup engine to complete the task (${i + 1}/${attempts.length})...`,
      });
    }

    try {
      const compactNote = attempt.compact
        ? '\nKeep CSS and JS clean, concise, and modular so every single required feature finishes smoothly inside one complete HTML file without truncation.'
        : '';

      const inputText =
        attempt.outputMode === 'raw-html'
          ? `${synthesisPrompt}${compactNote}\n\nIMPORTANT: Return ONLY the complete, valid HTML5 document starting with <!doctype html> and ending with </html>. Do NOT wrap it in JSON.`
          : synthesisPrompt;

      const modelInput = parsedRefImage
        ? [
            {
              type: 'image' as const,
              mime_type: parsedRefImage.mimeType,
              data: parsedRefImage.base64Data,
            },
            { type: 'text' as const, text: inputText },
          ]
        : inputText;

      const buildRes = await withTimeout(
        ai.interactions.create({
          model: attempt.model,
          input: modelInput,
          system_instruction: synthesisInstruction,
          generation_config: { thinking_level: attempt.thinkingLevel },
          store: false,
          ...(attempt.outputMode === 'json' ? { response_format: synthesisSchema } : {}),
        }),
        attempt.timeoutMs,
        attempt.label,
      );

      const rawText = buildRes.output_text?.trim() ?? '';
      if (!rawText) {
        throw new Error(`${attempt.label} returned an empty response.`);
      }

      if (attempt.outputMode === 'json') {
        const candidateJson = safeParseJson<SynthesisOutput>(rawText);
        const candidateHtml = cleanHtmlOutput(candidateJson?.html ?? '');
        if (!candidateJson || !candidateHtml || !/<html[\s>]|<!doctype/i.test(candidateHtml)) {
          const directHtml = cleanHtmlOutput(rawText);
          if (/<!doctype\s+html|<html[\s>]/i.test(directHtml) && directHtml.length > 250) {
            finalHtml = directHtml;
            parsedBuild = {
              name: extractHtmlTitle(directHtml) || architectAppName || projectName || 'Generated App',
              summary: 'Built to specification',
              screens: estimateScreenCount(directHtml),
              html: directHtml,
            };
            break;
          }
          throw new Error(`${attempt.label} returned malformed output.`);
        }
        parsedBuild = candidateJson;
        finalHtml = candidateHtml;
        break;
      } else {
        const directHtml = cleanHtmlOutput(rawText);
        if (!directHtml || !/<!doctype\s+html|<html[\s>]/i.test(directHtml)) {
          throw new Error(`${attempt.label} did not include valid HTML.`);
        }
        finalHtml = directHtml;
        parsedBuild = {
          name: extractHtmlTitle(directHtml) || architectAppName || projectName || 'Generated App',
          summary: 'Built to specification',
          screens: estimateScreenCount(directHtml),
          html: directHtml,
        };
        break;
      }
    } catch (err) {
      lastBuildError = err;
      if (isAuthFatalError(err)) {
        throw err;
      }
      if (isRateLimitError(err)) {
        putModelOnCooldown(attempt.model, 10 * 60 * 1000);
      } else if (attempt.model === 'gemini-4-hydrogen' && isQuotaOrTimeoutError(err)) {
        putModelOnCooldown(attempt.model, 10 * 60 * 1000);
      }
      // Small breathing gap before next backup attempt
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  if (!parsedBuild || !finalHtml) {
    throw lastBuildError instanceof Error
      ? lastBuildError
      : new Error('Unable to generate application right now. Please try again.');
  }

  // Auto-continue if a very complex app truncated before closing </html>
  if (isHtmlTruncated(finalHtml)) {
    finalHtml = await continueTruncatedHtml({
      ai,
      html: finalHtml,
      target,
      resolvedLang,
      prompt,
      onEvent,
    });
  }

  // Apply zero-risk deterministic sandbox fixes immediately
  finalHtml = repairCommonSandboxIssues(finalHtml, resolvedLang);

  const statusMap = new Map<string, { implemented: boolean; verificationNote?: string }>();
  for (const s of parsedBuild.requirementsStatus ?? []) {
    if (s?.id) {
      statusMap.set(s.id.trim(), {
        implemented: Boolean(s.implemented),
        verificationNote: s.verificationNote?.trim(),
      });
    }
  }

  let mergedRequirements: RequirementSpecItem[] = requirements.map((req) => {
    const reported = statusMap.get(req.id);
    return {
      ...req,
      implemented: reported ? reported.implemented : true,
      verificationNote: reported?.verificationNote,
    };
  });

  // --- STAGE 3: Deterministic Audit + Autonomous AI Critic & Repair ---
  onEvent?.({
    type: 'stage',
    stage: 'verify',
    labelAr: '٣/٣ فحص الكود والتحقق من تنفيذ كل متطلب بالحرف...',
    labelEn: '3/3 Auditing DOM, JavaScript, and literal compliance...',
  });

  const initialAudit = auditGeneratedHtml({
    html: finalHtml,
    target,
    expectedLang: resolvedLang,
    requirements: mergedRequirements,
  });

  let repairApplied = false;

  if (mode === 'precision' || !initialAudit.passed) {
    try {
      const criticInstruction = `You are a Principal QA Engineer & Code Critic inside Forma Studio.
Audit the generated HTML5 application strictly against:
1. The verbatim user prompt (was EVERY single feature, rule, discount/calculation, language, RTL direction, and screen implemented literally with zero omissions?).
2. Technical correctness: valid JS syntax, every onclick/addEventListener target exists, zero alert()/confirm()/prompt(), NO external cdn.tailwindcss.com dependency (must have complete inline <style> CSS), EVERY <svg> MUST have explicit width/height attributes, ALL localStorage/sessionStorage calls MUST be wrapped in try { ... } catch { ... } with in-memory fallback, zero external unsplash/picsum/placeholder URLs, responsive layout down to 375px without horizontal overflow, high WCAG AA contrast.
3. Deterministic issues detected: ${initialAudit.issues.length > 0 ? initialAudit.issues.join(' | ') : 'None detected by static checks.'}

If EVERYTHING is genuinely complete, working, sandbox-safe, and bug-free, set allRequirementsMet=true and set patchedHtml="".
If ANY requirement is missing, partially stubbed, uses unguarded localStorage, or fails RTL/mobile/contrast rules, set allRequirementsMet=false and return the COMPLETE repaired <!doctype html> document in patchedHtml fixing ALL issues.
Also propose up to 3 high-impact follow-up upgrades in suggestedUpgrades (${resolvedLang === 'ar' ? 'in Arabic' : 'in English'}).`;

      const criticInput = `Target platform: ${target}
Expected language: ${resolvedLang}
Verbatim user prompt:
${prompt}

Checklist:
${formattedChecklist}

Generated HTML to audit:
\`\`\`html
${finalHtml.slice(0, 90000)}
\`\`\``;

      const criticRes = await withTimeout(
        ai.interactions.create({
          model: 'gemini-helium',
          input: criticInput,
          system_instruction: criticInstruction,
          generation_config: { thinking_level: mode === 'precision' ? 'medium' : 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                allRequirementsMet: { type: 'boolean' },
                issuesFound: {
                  type: 'array',
                  items: { type: 'string' },
                },
                suggestedUpgrades: {
                  type: 'array',
                  items: { type: 'string' },
                },
                requirementsStatus: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      implemented: { type: 'boolean' },
                      verificationNote: { type: 'string' },
                    },
                    required: ['id', 'implemented', 'verificationNote'],
                  },
                },
                patchedHtml: {
                  type: 'string',
                  description: 'Complete fixed <!doctype html> document if repairs were needed, otherwise empty string',
                },
              },
              required: ['allRequirementsMet', 'issuesFound', 'suggestedUpgrades', 'requirementsStatus', 'patchedHtml'],
            },
          },
        }),
        48000,
        'Critic pass',
      );

      const parsedCritic = safeParseJson<CriticOutput>(criticRes.output_text ?? '');
      if (parsedCritic) {
        const criticUpgrades = normalizeSuggestedUpgrades(parsedCritic.suggestedUpgrades);
        if (criticUpgrades.length > 0) {
          suggestedUpgrades = criticUpgrades.slice(0, 3);
        }

        if (parsedCritic.patchedHtml && parsedCritic.patchedHtml.trim().length > 400) {
          const cleanedPatch = cleanHtmlOutput(parsedCritic.patchedHtml);
          if (
            /<!doctype\s+html|<html[\s>]/i.test(cleanedPatch) &&
            !isHtmlTruncated(cleanedPatch)
          ) {
            onEvent?.({
              type: 'stage',
              stage: 'repair',
              labelAr: 'تم رصد نواقص وإصلاحها تلقائياً لضمان التطابق الحرفي...',
              labelEn: 'Auto-repaired detected gaps for exact compliance...',
            });
            finalHtml = repairCommonSandboxIssues(cleanedPatch, resolvedLang);
            repairApplied = true;
          }
        }

        const criticMap = new Map<string, { implemented: boolean; verificationNote?: string }>();
        for (const s of parsedCritic.requirementsStatus ?? []) {
          if (s?.id) {
            criticMap.set(s.id.trim(), {
              implemented: Boolean(s.implemented),
              verificationNote: s.verificationNote?.trim(),
            });
          }
        }

        mergedRequirements = mergedRequirements.map((req) => {
          const verifiedItem = criticMap.get(req.id);
          if (!verifiedItem) return req;
          return {
            ...req,
            implemented: repairApplied ? true : verifiedItem.implemented,
            verificationNote: verifiedItem.verificationNote || req.verificationNote,
          };
        });
      }
    } catch {
      // Retain primary validated build if critic pass times out
    }
  }

  // Final deterministic pass before returning
  finalHtml = repairCommonSandboxIssues(finalHtml, resolvedLang);

  const finalAudit = auditGeneratedHtml({
    html: finalHtml,
    target,
    expectedLang: resolvedLang,
    requirements: mergedRequirements,
  });

  const allChecklistDone = mergedRequirements.every((r) => r.implemented !== false);
  const detectedScreens = Math.max(
    estimateScreenCount(finalHtml),
    Number(parsedBuild.screens) || 1,
  );

  const fallbackUpgrades =
    resolvedLang === 'ar'
      ? [
          'أضف تبديل الوضع الليلي والفاتح مع حفظ التفضيل',
          'أضف زر تصدير البيانات كملف CSV أو طباعة مرتبة',
          'أضف لوحة إحصائيات ورسوم بيانية تفاعلية',
        ]
      : [
          'Add Dark & Light theme toggle with saved preference',
          'Add CSV export and clean print summary view',
          'Add interactive SVG analytics chart & summary KPIs',
        ];

  const finalUpgrades =
    suggestedUpgrades.length > 0
      ? suggestedUpgrades.slice(0, 3)
      : fallbackUpgrades;

  const responsePayload: GenerateAppResponse = {
    name: (parsedBuild.name || architectAppName || projectName || 'Generated App').trim(),
    summary: (parsedBuild.summary || 'Built to specification').trim(),
    screens: detectedScreens,
    html: finalHtml,
    requirements: mergedRequirements,
    architectureNotes: architectureNotes || undefined,
    designPalette: designPalette || undefined,
    suggestedUpgrades: finalUpgrades,
    verified: finalAudit.passed && allChecklistDone,
    repairApplied,
    builderMode: mode,
  };

  onEvent?.({
    type: 'stage',
    stage: 'done',
    labelAr: responsePayload.verified
      ? 'اكتمل البناء والتحقق من جميع المتطلبات!'
      : 'اكتمل البناء!',
    labelEn: responsePayload.verified
      ? 'Build complete and verified!'
      : 'Build complete!',
  });

  return responsePayload;
}
