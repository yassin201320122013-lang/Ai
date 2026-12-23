import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProjectExportFiles, buildZipBytes, crc32 } from './zipBuilder';

test('crc32 matches standard IEEE 802.3 vector for "123456789"', () => {
  const input = new TextEncoder().encode('123456789');
  assert.equal(crc32(input), 0xcbf43926);
});

test('buildZipBytes writes valid ZIP local header and EOCD signatures', () => {
  const bytes = buildZipBytes([
    { name: 'index.html', content: '<h1>Hello</h1>' },
    { name: 'README.md', content: '# Demo' },
  ]);
  const view = new DataView(bytes.buffer);
  // PK\x03\x04 local header signature
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // EOCD signature at bytes.length - 22
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
  // Entry count = 2
  assert.equal(view.getUint16(bytes.length - 12, true), 2);
});

test('buildProjectExportFiles outputs 5 deployment-ready files', () => {
  const files = buildProjectExportFiles({
    name: 'Luxury Perfumes',
    target: 'web',
    description: 'Storefront',
    html: '<!doctype html><html><body>Hi</body></html>',
  });
  assert.deepEqual(
    files.map((f) => f.name),
    ['index.html', 'manifest.webmanifest', 'package.json', 'README.md', 'robots.txt'],
  );
  const pkg = JSON.parse(String(files[2].content)) as { name: string };
  assert.equal(pkg.name, 'luxury-perfumes');
});
