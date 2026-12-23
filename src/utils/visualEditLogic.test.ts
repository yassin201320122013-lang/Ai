import test from 'node:test';
import assert from 'node:assert/strict';
import {
  injectVisualEditorOverlay,
  normalizeCustomDomain,
  stripVisualEditorArtifacts,
  validateCustomDomain,
} from './visualEditLogic';

test('normalizeCustomDomain strips scheme, path, port, and trailing dot', () => {
  assert.equal(normalizeCustomDomain('https://Shop.Example.com:8080/home/'), 'shop.example.com');
  assert.equal(normalizeCustomDomain('mybrand.io.'), 'mybrand.io');
});

test('validateCustomDomain blocks localhost and invalid hosts, allows valid domains', () => {
  assert.equal(validateCustomDomain('localhost').valid, false);
  assert.equal(validateCustomDomain('127.0.0.1').valid, false);
  assert.equal(validateCustomDomain('bad host').valid, false);
  assert.deepEqual(validateCustomDomain('https://app.formastudio.com'), {
    valid: true,
    domain: 'app.formastudio.com',
  });
});

test('injectVisualEditorOverlay and stripVisualEditorArtifacts round-trip cleanly', () => {
  const source = '<!doctype html><html><body><h1>Hello</h1></body></html>';
  const withOverlay = injectVisualEditorOverlay(source);
  assert.ok(withOverlay.includes('data-forma-visual-editor="1"'));
  const stripped = stripVisualEditorArtifacts(
    withOverlay.replace('<h1>', '<h1 data-forma-edit-id="fe_0" data-forma-selected="1">'),
  );
  assert.equal(stripped, source);
});
