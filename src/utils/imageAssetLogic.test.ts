import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyViewsSeries,
  escapeAttributeValue,
  injectLogoIntoHtml,
  isSafeImageDataUrl,
  validateImageFileMeta,
} from './imageAssetLogic.ts';

test('validateImageFileMeta accepts valid PNG/JPEG/WebP under 2MB', () => {
  assert.deepEqual(validateImageFileMeta({ type: 'image/png', size: 12000 }), {
    valid: true,
  });
  assert.deepEqual(validateImageFileMeta({ type: 'image/jpeg', size: 500000 }), {
    valid: true,
  });
  assert.deepEqual(validateImageFileMeta({ type: 'image/webp', size: 1999999 }), {
    valid: true,
  });
});

test('validateImageFileMeta rejects invalid MIME types and oversized files', () => {
  const svgCheck = validateImageFileMeta({ type: 'image/svg+xml', size: 1000 });
  assert.equal(svgCheck.valid, false);
  const sizeCheck = validateImageFileMeta({ type: 'image/png', size: 3 * 1024 * 1024 });
  assert.equal(sizeCheck.valid, false);
  const emptyCheck = validateImageFileMeta({ type: 'image/png', size: 0 });
  assert.equal(emptyCheck.valid, false);
});

test('isSafeImageDataUrl allows only base64 png/jpeg/webp', () => {
  assert.equal(isSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeImageDataUrl('data:image/jpeg;base64,/9j/4AAQ='), true);
  assert.equal(isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageDataUrl('javascript:alert(1)'), false);
});

test('escapeAttributeValue escapes quotes and angle brackets', () => {
  assert.equal(
    escapeAttributeValue('A "Brand" <logo> & co'),
    'A &quot;Brand&quot; &lt;logo&gt; &amp; co',
  );
});

test('injectLogoIntoHtml inserts inside header and replaces existing logo', () => {
  const sample = '<!doctype html><html><body><header><h1>Site</h1></header></body></html>';
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const first = injectLogoIntoHtml(sample, png, 'My "Logo"');
  assert.match(first, /data-forma-logo="true"/);
  assert.match(first, /alt="My &quot;Logo&quot;"/);

  const second = injectLogoIntoHtml(first, 'data:image/jpeg;base64,/9j/4AAQ=', 'Updated');
  const matches = second.match(/data-forma-logo="true"/g) ?? [];
  assert.equal(matches.length, 1);
  assert.match(second, /data:image\/jpeg;base64,\/9j\/4AAQ=/);
});

test('injectLogoIntoHtml ignores unsafe data URLs', () => {
  const sample = '<html><body><header></header></body></html>';
  assert.equal(injectLogoIntoHtml(sample, 'data:image/svg+xml;base64,abc', 'bad'), sample);
});

test('buildDailyViewsSeries generates contiguous 7-day buckets', () => {
  const now = Date.UTC(2026, 11, 18, 12, 0, 0);
  const series = buildDailyViewsSeries(
    {
      '2026-12-18': 12,
      '2026-12-16': 4,
    },
    7,
    now,
  );
  assert.equal(series.length, 7);
  assert.equal(series[6].date, '2026-12-18');
  assert.equal(series[6].views, 12);
  assert.equal(series[4].date, '2026-12-16');
  assert.equal(series[4].views, 4);
  assert.equal(series[0].date, '2026-12-12');
  assert.equal(series[0].views, 0);
});
