import type {
  AppTarget,
  BuilderStreamEvent,
  RequirementSpecItem,
} from '../types/studio';

export interface HtmlAuditResult {
  passed: boolean;
  score: number;
  hasDoctype: boolean;
  hasInteractiveScript: boolean;
  hasResponsiveViewport: boolean;
  matchesExpectedDirection: boolean;
  noNativeAlert: boolean;
  noBrokenExternalImages: boolean;
  noPlaceholderStubs: boolean;
  noUnsafeStorage: boolean;
  noExternalCdn: boolean;
  noUnsizedSvg: boolean;
  issues: string[];
}

export function detectPromptLanguage(prompt: string): 'ar' | 'en' {
  const arabicMatches = prompt.match(/[\u0600-\u06FF]/g) ?? [];
  const latinMatches = prompt.match(/[A-Za-z]/g) ?? [];
  if (arabicMatches.length >= 2 && arabicMatches.length >= latinMatches.length * 0.25) {
    return 'ar';
  }
  return arabicMatches.length >= 4 ? 'ar' : 'en';
}

export function extractFallbackChecklist(prompt: string): RequirementSpecItem[] {
  const normalized = prompt
    .replace(/\r\n/g, '\n')
    .split(/\n|؛|;|،|,|\s+(?:مع|و(?:لكن|أيضاً|كذلك)?|بحيث|يشمل|يتضمن|and|with|plus|including)\s+/i)
    .map((part) => part.replace(/^[\d\-•*.)\s]+/, '').trim())
    .filter((part) => part.length >= 4);

  const unique: string[] = [];
  for (const item of normalized) {
    if (!unique.some((existing) => existing.toLowerCase() === item.toLowerCase())) {
      unique.push(item);
    }
  }

  const sliced = unique.slice(0, 10);
  if (sliced.length === 0 && prompt.trim()) {
    sliced.push(prompt.trim().slice(0, 140));
  }

  return sliced.map((text, idx) => ({
    id: `REQ-${idx + 1}`,
    title: text.slice(0, 80),
    details: text,
    implemented: true,
  }));
}

export function extractJsonObjectFromText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*\n([\s\S]*?)\n```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function auditGeneratedHtml(params: {
  html: string;
  target: AppTarget;
  expectedLang: 'ar' | 'en';
  requirements?: RequirementSpecItem[];
}): HtmlAuditResult {
  const html = params.html || '';
  const lower = html.toLowerCase();
  const issues: string[] = [];

  const hasDoctype = /<!doctype\s+html/i.test(html) && /<html[\s>]/i.test(html);
  if (!hasDoctype) {
    issues.push('Missing <!doctype html> or <html> root structure.');
  }

  const hasResponsiveViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
  if (!hasResponsiveViewport) {
    issues.push('Missing responsive viewport meta tag.');
  }

  const hasScriptTag = /<script[\s>][\s\S]*?<\/script>/i.test(html);
  const hasDomBindings =
    /addEventListener|onclick\s*=|onsubmit\s*=|onchange\s*=|oninput\s*=|document\.getElementById|document\.querySelector/i.test(
      html,
    );
  const hasInteractiveScript = hasScriptTag && hasDomBindings;
  if (!hasInteractiveScript) {
    issues.push('Missing interactive JavaScript logic or DOM event handlers.');
  }

  const scriptMatches = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/gi) ?? [];
  const scriptsCombined = scriptMatches.join('\n');
  const hasNativeDialog = /\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/i.test(scriptsCombined) ||
    /\bonclick\s*=\s*["'][^"']*\b(?:alert|confirm|prompt)\s*\(/i.test(html);
  const noNativeAlert = !hasNativeDialog;
  if (!noNativeAlert) {
    issues.push('Uses blocking browser alert()/confirm()/prompt() instead of custom in-app UI.');
  }

  const usesStorage = /\b(?:localStorage|sessionStorage)\b/.test(scriptsCombined);
  const hasTryCatchStorage =
    /try\s*\{[\s\S]{0,600}?(?:localStorage|sessionStorage)/.test(scriptsCombined);
  const noUnsafeStorage = !usesStorage || hasTryCatchStorage;
  if (!noUnsafeStorage) {
    issues.push(
      'Accesses localStorage/sessionStorage without try/catch memory fallback (breaks in sandboxed iframe preview).',
    );
  }

  const noExternalCdn = !/cdn\.tailwindcss\.com/i.test(html);
  if (!noExternalCdn) {
    issues.push('Relies on external cdn.tailwindcss.com script instead of self-contained inline <style> CSS.');
  }

  const svgTags = html.match(/<svg\b[^>]*>/gi) ?? [];
  const hasUnsizedSvg = svgTags.some(
    (tag) => !/\bwidth\s*=|\bstyle\s*=/.test(tag),
  );
  const noUnsizedSvg = !hasUnsizedSvg;
  if (!noUnsizedSvg) {
    issues.push('Contains <svg> without explicit width/height or inline style dimensions (can expand full-screen).');
  }

  const noBrokenExternalImages =
    !/(?:images\.unsplash\.com|picsum\.photos|via\.placeholder\.com|placeholder\.com\/)/i.test(
      lower,
    );
  if (!noBrokenExternalImages) {
    issues.push('Contains fragile external stock/placeholder image URLs.');
  }

  const noPlaceholderStubs =
    !/lorem ipsum|todo:\s*implement|coming soon stub|placeholder text here/i.test(lower);
  if (!noPlaceholderStubs) {
    issues.push('Contains unimplemented placeholder or lorem ipsum stub text.');
  }

  let matchesExpectedDirection = true;
  if (params.expectedLang === 'ar') {
    const hasRtlAttr = /dir\s*=\s*["']rtl["']/i.test(html);
    const hasArabicText = /[\u0600-\u06FF]{3,}/.test(html);
    matchesExpectedDirection = hasRtlAttr && hasArabicText;
    if (!hasRtlAttr) {
      issues.push('Arabic prompt requires dir="rtl" layout direction.');
    }
    if (!hasArabicText) {
      issues.push('Arabic prompt requires full Arabic interface copy.');
    }
  }

  if (params.target === 'mobile' && /min-width\s*:\s*(?:9\d\d|1\d\d\d)px/i.test(lower)) {
    issues.push('Mobile app CSS forces a wide desktop min-width.');
  }

  const checks = [
    hasDoctype,
    hasResponsiveViewport,
    hasInteractiveScript,
    noNativeAlert,
    noUnsafeStorage,
    noExternalCdn,
    noUnsizedSvg,
    noBrokenExternalImages,
    noPlaceholderStubs,
    matchesExpectedDirection,
  ];
  const passedCount = checks.filter(Boolean).length;
  const score = Math.round((passedCount / checks.length) * 100);

  return {
    passed: issues.length === 0,
    score,
    hasDoctype,
    hasInteractiveScript,
    hasResponsiveViewport,
    matchesExpectedDirection,
    noNativeAlert,
    noBrokenExternalImages,
    noPlaceholderStubs,
    noUnsafeStorage,
    noExternalCdn,
    noUnsizedSvg,
    issues,
  };
}

export function parseSseEventChunk(buffer: string): {
  events: BuilderStreamEvent[];
  rest: string;
} {
  const events: BuilderStreamEvent[] = [];
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const rest = blocks.pop() ?? '';

  for (const block of blocks) {
    const dataLines = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim());
    if (dataLines.length === 0) continue;
    const jsonStr = dataLines.join('\n');
    try {
      const parsed = JSON.parse(jsonStr) as BuilderStreamEvent;
      if (parsed && typeof parsed.type === 'string') {
        events.push(parsed);
      }
    } catch {
      // Ignore malformed/partial SSE frames cleanly
    }
  }

  return { events, rest };
}

export function isHtmlTruncated(html: string): boolean {
  const trimmed = (html || '').trim();
  if (!trimmed) return true;
  if (trimmed.length < 150) return true;

  const hasOpenHtml = /<html[\s>]/i.test(trimmed) || /<!doctype\s+html/i.test(trimmed);
  if (!hasOpenHtml) return false;

  if (!/<\/html>\s*$/i.test(trimmed)) {
    return true;
  }

  const openScripts = (trimmed.match(/<script\b[^>]*>/gi) ?? []).length;
  const closeScripts = (trimmed.match(/<\/script>/gi) ?? []).length;
  if (openScripts > closeScripts) return true;

  const openStyles = (trimmed.match(/<style\b[^>]*>/gi) ?? []).length;
  const closeStyles = (trimmed.match(/<\/style>/gi) ?? []).length;
  if (openStyles > closeStyles) return true;

  return false;
}

export function mergeHtmlContinuation(existing: string, continuation: string): string {
  const base = existing.trimEnd();
  let next = continuation
    .trim()
    .replace(/^```(?:html|xml)?\s*\n?/i, '')
    .replace(/\n?```$/i, '');

  if (!next) return base;

  // Detect and remove overlapping suffix/prefix (up to 400 chars)
  const maxOverlap = Math.min(400, base.length, next.length);
  let overlapLen = 0;
  for (let len = maxOverlap; len >= 16; len--) {
    const tail = base.slice(base.length - len);
    if (next.startsWith(tail)) {
      overlapLen = len;
      break;
    }
  }

  if (overlapLen > 0) {
    next = next.slice(overlapLen);
  }
  return `${base}${next}`;
}

export function estimateScreenCount(html: string): number {
  const viewAttrs = new Set<string>();
  const matches = html.matchAll(/(?:data-tab|data-view|data-screen|data-page)\s*=\s*["']([^"']+)["']/gi);
  for (const m of matches) {
    if (m[1]) viewAttrs.add(m[1].toLowerCase().trim());
  }
  if (viewAttrs.size >= 2) return Math.min(12, viewAttrs.size);

  const tabPanels = (html.match(/role\s*=\s*["']tabpanel["']/gi) ?? []).length;
  if (tabPanels >= 2) return Math.min(12, tabPanels);

  const sections = (html.match(/<section\b/gi) ?? []).length;
  if (sections >= 2) return Math.min(8, sections);

  return 1;
}

export function repairCommonSandboxIssues(html: string, expectedLang: 'ar' | 'en'): string {
  let out = (html || '').trim();
  if (!out) return out;

  // Ensure <!doctype html>
  if (!/^<!doctype\s+html/i.test(out) && /<html[\s>]/i.test(out)) {
    out = `<!doctype html>\n${out}`;
  }

  // Ensure responsive viewport meta
  if (!/<meta[^>]+name=["']viewport["']/i.test(out) && /<head[^>]*>/i.test(out)) {
    out = out.replace(
      /<head([^>]*)>/i,
      '<head$1>\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    );
  }

  // Ensure RTL direction for Arabic prompts
  if (expectedLang === 'ar' && /<html\b[^>]*>/i.test(out) && !/dir\s*=\s*["']rtl["']/i.test(out)) {
    out = out.replace(/<html\b([^>]*)>/i, (_match, attrs: string) => {
      const cleanedAttrs = attrs
        .replace(/\s*dir\s*=\s*["'][^"']*["']/gi, '')
        .replace(/\s*lang\s*=\s*["'][^"']*["']/gi, '');
      return `<html lang="ar" dir="rtl"${cleanedAttrs}>`;
    });
  }

  // Ensure every <svg> has explicit width/height so icons never expand full-screen
  out = out.replace(/<svg\b([^>]*)>/gi, (full, attrs: string) => {
    if (/\bwidth\s*=|\bstyle\s*=/i.test(attrs)) {
      return full;
    }
    return `<svg width="20" height="20"${attrs}>`;
  });

  return out;
}

export interface ParsedImageDataUrl {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  base64Data: string;
}

export function parseImageDataUrl(raw: unknown): ParsedImageDataUrl | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2_900_000) return null;

  const match = trimmed.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match?.[1] || !match[2]) return null;

  const rawMime = match[1].toLowerCase();
  const mimeType: ParsedImageDataUrl['mimeType'] =
    rawMime === 'image/png'
      ? 'image/png'
      : rawMime === 'image/webp'
        ? 'image/webp'
        : 'image/jpeg';

  const base64Data = match[2].replace(/\s+/g, '');
  if (base64Data.length < 24) return null;

  return { mimeType, base64Data };
}

export function normalizeSuggestedUpgrades(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const results: string[] = [];
  for (const entry of input) {
    if (typeof entry !== 'string') continue;
    const cleaned = entry.replace(/\s+/g, ' ').trim();
    if (cleaned.length < 6 || cleaned.length > 140) continue;
    if (results.some((existing) => existing.toLowerCase() === cleaned.toLowerCase())) {
      continue;
    }
    results.push(cleaned);
    if (results.length >= 4) break;
  }
  return results;
}
