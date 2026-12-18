import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendProjectVersion,
  computeCodeStats,
  createBlankProject,
  createProjectFromTemplate,
  defaultViewportForTarget,
  extractHtmlFromResponse,
  filterTemplates,
  formatRelativeTime,
  getViewportSpec,
  sanitizeProjectName,
  validatePrompt,
} from './studioLogic';
import type { StarterTemplate } from '../types/studio';

test('validatePrompt rejects empty or overly short prompts', () => {
  assert.equal(validatePrompt('').valid, false);
  assert.equal(validatePrompt('   ').valid, false);
  assert.equal(validatePrompt('hi').valid, false);
  assert.equal(validatePrompt('Build a habit tracker mobile app').valid, true);
});

test('sanitizeProjectName trims whitespace and falls back cleanly', () => {
  assert.equal(sanitizeProjectName('   '), 'Untitled App');
  assert.equal(sanitizeProjectName('  Pulse   Dashboard  '), 'Pulse Dashboard');
  assert.equal(sanitizeProjectName('A'.repeat(100)).length, 60);
});

test('extractHtmlFromResponse strips markdown fences and wraps fragments', () => {
  const fenced = '```html\n<!doctype html><html><body><h1>Hi</h1></body></html>\n```';
  assert.equal(
    extractHtmlFromResponse(fenced),
    '<!doctype html><html><body><h1>Hi</h1></body></html>',
  );

  const fragment = '<main><h1>Hello</h1></main>';
  const wrapped = extractHtmlFromResponse(fragment);
  assert.match(wrapped, /^<!doctype html>/i);
  assert.match(wrapped, /<main><h1>Hello<\/h1><\/main>/);
});

test('getViewportSpec and defaultViewportForTarget return accurate sizes', () => {
  assert.equal(defaultViewportForTarget('mobile'), 'mobile');
  assert.equal(defaultViewportForTarget('web'), 'desktop');

  assert.equal(getViewportSpec('mobile').widthPx, 390);
  assert.equal(getViewportSpec('mobile').heightPx, 844);
  assert.equal(getViewportSpec('tablet').widthPx, 768);
  assert.equal(getViewportSpec('desktop').widthPx, null);
});

test('computeCodeStats counts lines, bytes, and script interactivity', () => {
  const sample = '<!doctype html>\n<html>\n<script>console.log(1)</script>\n</html>';
  const stats = computeCodeStats(sample);
  assert.equal(stats.lines, 4);
  assert.equal(stats.hasInteractivity, true);
  assert.match(stats.kilobytes, /KB$/);

  assert.equal(computeCodeStats('').lines, 0);
});

test('filterTemplates filters by target and query text', () => {
  const templates: StarterTemplate[] = [
    {
      id: 't1',
      name: 'Pulse SaaS',
      target: 'web',
      category: 'Analytics',
      summary: 'Revenue dashboard',
      prompt: 'Build revenue dashboard',
      screens: 3,
      html: '<html></html>',
    },
    {
      id: 't2',
      name: 'Aura Habit',
      target: 'mobile',
      category: 'Wellness',
      summary: 'Daily routine tracker',
      prompt: 'Build habit app',
      screens: 4,
      html: '<html></html>',
    },
  ];

  assert.equal(filterTemplates(templates, 'all', '').length, 2);
  assert.equal(filterTemplates(templates, 'mobile', '').length, 1);
  assert.equal(filterTemplates(templates, 'all', 'revenue').length, 1);
  assert.equal(filterTemplates(templates, 'web', 'habit').length, 0);
});

test('createProjectFromTemplate and appendProjectVersion manage version history', () => {
  const tpl: StarterTemplate = {
    id: 't1',
    name: 'Pulse SaaS',
    target: 'web',
    category: 'Analytics',
    summary: 'Revenue dashboard',
    prompt: 'Build revenue dashboard',
    screens: 3,
    html: '<html><body>v1</body></html>',
  };

  const proj = createProjectFromTemplate(tpl);
  assert.equal(proj.versions.length, 1);
  assert.equal(proj.html, '<html><body>v1</body></html>');

  const updated = appendProjectVersion(proj, {
    prompt: 'Add dark chart toggle',
    summary: 'Added interactive chart range selector',
    html: '<html><body>v2</body></html>',
    screens: 4,
  });

  assert.equal(updated.versions.length, 2);
  assert.equal(updated.versions[0].summary, 'Added interactive chart range selector');
  assert.equal(updated.screens, 4);
  assert.equal(updated.html, '<html><body>v2</body></html>');

  const blank = createBlankProject('mobile');
  assert.equal(blank.target, 'mobile');
  assert.equal(blank.versions.length, 0);
});

test('formatRelativeTime formats elapsed durations', () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  assert.equal(formatRelativeTime(new Date(now - 10_000).toISOString(), now), 'just now');
  assert.equal(formatRelativeTime(new Date(now - 5 * 60_000).toISOString(), now), '5m ago');
  assert.equal(formatRelativeTime(new Date(now - 3 * 3600_000).toISOString(), now), '3h ago');
});
