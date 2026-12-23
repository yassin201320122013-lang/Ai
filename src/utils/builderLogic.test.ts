import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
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
  parseSseEventChunk,
  repairCommonSandboxIssues,
} from './builderLogic.ts';

describe('detectPromptLanguage', () => {
  it('detects Arabic prompts reliably even with English tech words', () => {
    assert.equal(
      detectPromptLanguage('اصنع تطبيق إدارة مهام SaaS مع لوحة إحصائيات ووضع داكن'),
      'ar',
    );
  });

  it('detects English prompts cleanly', () => {
    assert.equal(
      detectPromptLanguage('Build an e-commerce store for coffee beans with cart drawer'),
      'en',
    );
  });
});

describe('extractFallbackChecklist', () => {
  it('splits compound Arabic requirements into distinct checklist items', () => {
    const items = extractFallbackChecklist(
      'تطبيق متجر إلكتروني مع سلة مشتريات؛ وبحث فوري، وحاسبة خصم',
    );
    assert.equal(items.length, 4);
    assert.equal(items[0].id, 'REQ-1');
    assert.match(items[1].title, /سلة مشتريات/);
    assert.match(items[2].title, /بحث فوري/);
    assert.match(items[3].title, /حاسبة خصم/);
  });

  it('falls back to single prompt requirement for short prompts', () => {
    const items = extractFallbackChecklist('Pomodoro timer app');
    assert.equal(items.length, 1);
    assert.equal(items[0].details, 'Pomodoro timer app');
  });
});

describe('extractJsonObjectFromText', () => {
  it('strips markdown json fences and extracts JSON object', () => {
    const raw = '```json\n{"name":"Demo","screens":2}\n```';
    assert.equal(extractJsonObjectFromText(raw), '{"name":"Demo","screens":2}');
  });
});

describe('auditGeneratedHtml', () => {
  const validArabicHtml = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>متجر النخبة</title>
</head>
<body>
  <button id="add-btn">أضف للسلة</button>
  <div id="count">0</div>
  <script>
    document.getElementById('add-btn').addEventListener('click', () => {
      document.getElementById('count').textContent = '1';
    });
  </script>
</body>
</html>`;

  it('passes a clean RTL Arabic interactive HTML document', () => {
    const result = auditGeneratedHtml({
      html: validArabicHtml,
      target: 'web',
      expectedLang: 'ar',
    });
    assert.equal(result.passed, true);
    assert.equal(result.score, 100);
    assert.deepEqual(result.issues, []);
  });

  it('flags missing RTL, blocking alert(), unguarded localStorage, external CDN, unsized SVGs, and unsplash URLs', () => {
    const brokenHtml = `<!doctype html>
<html lang="en">
<head><title>Bad</title><script src="https://cdn.tailwindcss.com"></script></head>
<body>
  <svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>
  <img src="https://images.unsplash.com/photo-123" />
  <button onclick="alert('hi')">Click</button>
  <script>const items = JSON.parse(localStorage.getItem('k') || '[]');</script>
</body>
</html>`;

    const result = auditGeneratedHtml({
      html: brokenHtml,
      target: 'web',
      expectedLang: 'ar',
    });
    assert.equal(result.passed, false);
    assert.equal(result.noNativeAlert, false);
    assert.equal(result.noUnsafeStorage, false);
    assert.equal(result.noExternalCdn, false);
    assert.equal(result.noUnsizedSvg, false);
    assert.equal(result.noBrokenExternalImages, false);
    assert.equal(result.matchesExpectedDirection, false);
    assert.ok(result.issues.length >= 7);
  });
});

describe('parseSseEventChunk', () => {
  it('parses complete SSE events and preserves incomplete trailing buffer', () => {
    const chunk =
      'data: {"type":"stage","stage":"architect","labelAr":"تحليل"}\n\n' +
      'data: {"type":"stage","stage":"build"';
    const { events, rest } = parseSseEventChunk(chunk);
    assert.equal(events.length, 1);
    assert.equal(events[0].type, 'stage');
    assert.equal(rest, 'data: {"type":"stage","stage":"build"');
  });
});

describe('HTML continuation and sandbox auto-repair helpers', () => {
  it('detects truncated HTML and cleanly merges overlapping continuations', () => {
    const truncated = `<!doctype html><html lang="ar" dir="rtl"><head><title>تطبيق</title></head><body><div id="app">مرحباً بك في التطبيق المتكامل</div><script>const app = {`;
    assert.equal(isHtmlTruncated(truncated), true);

    const cont = '```html\n<script>const app = { init() {} };</script></body></html>\n```';
    const merged = mergeHtmlContinuation(truncated, cont);
    assert.equal(isHtmlTruncated(merged), false);
    assert.equal(merged.match(/const app = \{/g)?.length, 1);
    assert.ok(merged.endsWith('</html>'));
  });

  it('estimates screen count accurately from data attributes and sections', () => {
    const html = '<div data-tab="home"></div><div data-tab="orders"></div><div data-tab="settings"></div>';
    assert.equal(estimateScreenCount(html), 3);
  });

  it('deterministically repairs missing doctype, viewport, RTL attr, and unsized SVGs', () => {
    const rough = '<html lang="en"><head><title>متجر</title></head><body><svg viewBox="0 0 24 24"></svg></body></html>';
    const fixed = repairCommonSandboxIssues(rough, 'ar');
    assert.ok(/^<!doctype html>/i.test(fixed));
    assert.ok(/name="viewport"/i.test(fixed));
    assert.ok(/lang="ar" dir="rtl"/i.test(fixed));
    assert.ok(/<svg width="20" height="20"/i.test(fixed));
  });
});

describe('Multimodal image & suggested upgrade helpers', () => {
  it('parses valid base64 image data URLs and normalizes image/jpg to image/jpeg', () => {
    const sampleBase64 = 'A'.repeat(40);
    const pngParsed = parseImageDataUrl(`data:image/png;base64,${sampleBase64}`);
    assert.deepEqual(pngParsed, { mimeType: 'image/png', base64Data: sampleBase64 });

    const jpgParsed = parseImageDataUrl(`data:image/jpg;base64,${sampleBase64}`);
    assert.deepEqual(jpgParsed, { mimeType: 'image/jpeg', base64Data: sampleBase64 });

    assert.equal(parseImageDataUrl(`data:image/svg+xml;base64,${sampleBase64}`), null);
    assert.equal(parseImageDataUrl('not-a-data-url'), null);
  });

  it('normalizes, deduplicates, and caps suggested AI upgrades to 4 items', () => {
    const normalized = normalizeSuggestedUpgrades([
      'أضف الوضع الليلي',
      'أضف الوضع الليلي',
      'ok',
      'أضف تصدير الفواتير إلى CSV',
      'أضف تصفية حسب السعر والتقييم',
      'أضف بحث صوتي أو اختصارات لوحة المفاتيح',
      'خيار خامس يجب أن يتجاهل',
    ]);
    assert.equal(normalized.length, 4);
    assert.equal(normalized[0], 'أضف الوضع الليلي');
  });
});
