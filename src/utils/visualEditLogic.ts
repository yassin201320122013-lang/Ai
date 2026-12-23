export function normalizeCustomDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
}

export function validateCustomDomain(raw: string): {
  valid: boolean;
  domain?: string;
  error?: string;
} {
  const domain = normalizeCustomDomain(raw);
  if (!domain) {
    return { valid: false, error: 'Enter a domain name such as app.yourdomain.com.' };
  }
  if (
    domain === 'localhost' ||
    domain.endsWith('.local') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(domain)
  ) {
    return { valid: false, error: 'Enter a public domain name (not localhost or an IP address).' };
  }
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain)) {
    return { valid: false, error: 'Invalid domain format (example: shop.mybrand.com).' };
  }
  return { valid: true, domain };
}

export interface VisualElementSelection {
  editId: string;
  tagName: string;
  text: string;
  color: string;
  backgroundColor: string;
}

const VISUAL_EDITOR_SCRIPT = `
<script data-forma-visual-editor="1">
(function() {
  var ALLOWED_TAGS = new Set(['H1','H2','H3','H4','H5','H6','P','A','BUTTON','SPAN','LI','LABEL']);
  var selectedEl = null;
  var styleEl = document.createElement('style');
  styleEl.setAttribute('data-forma-visual-editor', '1');
  styleEl.textContent = '[data-forma-hover="1"]{outline:2px dashed #2563eb !important;outline-offset:2px !important;cursor:pointer !important;} [data-forma-selected="1"]{outline:2px solid #16a34a !important;outline-offset:2px !important;}';
  document.head.appendChild(styleEl);

  var index = 0;
  document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,a,button,span,li,label').forEach(function(el) {
    if (!ALLOWED_TAGS.has(el.tagName)) return;
    if (el.children.length > 0) return;
    var txt = (el.textContent || '').trim();
    if (!txt) return;
    el.setAttribute('data-forma-edit-id', 'fe_' + (index++));
  });

  document.addEventListener('mouseover', function(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-forma-edit-id]') : null;
    document.querySelectorAll('[data-forma-hover="1"]').forEach(function(n) { n.removeAttribute('data-forma-hover'); });
    if (t && t !== selectedEl) t.setAttribute('data-forma-hover', '1');
  }, true);

  document.addEventListener('click', function(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-forma-edit-id]') : null;
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    document.querySelectorAll('[data-forma-selected="1"]').forEach(function(n) { n.removeAttribute('data-forma-selected'); });
    selectedEl = t;
    t.setAttribute('data-forma-selected', '1');
    var cs = window.getComputedStyle(t);
    window.parent.postMessage({
      source: 'forma-visual-editor',
      type: 'select',
      editId: t.getAttribute('data-forma-edit-id'),
      tagName: t.tagName,
      text: (t.textContent || '').trim(),
      color: cs.color,
      backgroundColor: cs.backgroundColor
    }, '*');
  }, true);

  window.addEventListener('message', function(e) {
    if (!e.data || e.data.source !== 'forma-studio-host') return;
    if (e.data.type === 'apply' && e.data.editId) {
      var target = document.querySelector('[data-forma-edit-id="' + e.data.editId + '"]');
      if (!target) return;
      if (typeof e.data.text === 'string') target.textContent = e.data.text;
      if (typeof e.data.color === 'string' && e.data.color) target.style.color = e.data.color;
      if (typeof e.data.backgroundColor === 'string' && e.data.backgroundColor) target.style.backgroundColor = e.data.backgroundColor;

      var clone = document.documentElement.cloneNode(true);
      clone.querySelectorAll('[data-forma-visual-editor="1"]').forEach(function(n) { n.remove(); });
      clone.querySelectorAll('[data-forma-edit-id]').forEach(function(n) { n.removeAttribute('data-forma-edit-id'); });
      clone.querySelectorAll('[data-forma-hover]').forEach(function(n) { n.removeAttribute('data-forma-hover'); });
      clone.querySelectorAll('[data-forma-selected]').forEach(function(n) { n.removeAttribute('data-forma-selected'); });
      window.parent.postMessage({
        source: 'forma-visual-editor',
        type: 'html-sync',
        html: '<!doctype html>\\n' + clone.outerHTML
      }, '*');
    }
  });
})();
</script>`;

export function injectVisualEditorOverlay(html: string): string {
  if (!html.trim()) return html;
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${VISUAL_EDITOR_SCRIPT}</body>`);
  }
  return `${html}\n${VISUAL_EDITOR_SCRIPT}`;
}

export function stripVisualEditorArtifacts(html: string): string {
  return html
    .replace(/\r?\n?<script[^>]*data-forma-visual-editor="1"[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\r?\n?<style[^>]*data-forma-visual-editor="1"[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/\sdata-forma-(?:edit-id|hover|selected)="[^"]*"/gi, '');
}
