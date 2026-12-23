export interface UploadedAsset {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  sizeBytes: number;
  createdAt: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_RAW_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

export function validateImageFileMeta(file: { type: string; size: number }): {
  valid: boolean;
  error?: string;
} {
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    return {
      valid: false,
      error: 'يُسمح فقط بصور PNG أو JPG أو WebP.',
    };
  }
  if (file.size <= 0 || file.size > MAX_RAW_UPLOAD_BYTES) {
    return {
      valid: false,
      error: 'حجم الصورة يجب أن لا يتجاوز 2 ميجابايت.',
    };
  }
  return { valid: true };
}

export function isSafeImageDataUrl(value: string): boolean {
  return /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

export function escapeAttributeValue(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function injectLogoIntoHtml(
  html: string,
  dataUrl: string,
  altText: string,
): string {
  if (!isSafeImageDataUrl(dataUrl) || !html.trim()) return html;
  const safeAlt = escapeAttributeValue(altText.trim().slice(0, 60) || 'Brand logo');
  const imgTag = `<img src="${dataUrl}" alt="${safeAlt}" data-forma-logo="true" style="height:36px;width:auto;max-width:140px;object-fit:contain;border-radius:8px;vertical-align:middle;" />`;

  // Replace existing Forma-inserted logo if present
  if (/data-forma-logo="true"/i.test(html)) {
    return html.replace(/<img\b[^>]*data-forma-logo="true"[^>]*\/?>/i, imgTag);
  }

  // Insert right inside opening <header> if available, otherwise top of <body>
  if (/<header\b[^>]*>/i.test(html)) {
    return html.replace(/(<header\b[^>]*>)/i, `$1\n${imgTag}`);
  }
  if (/<body\b[^>]*>/i.test(html)) {
    return html.replace(
      /(<body\b[^>]*>)/i,
      `$1\n<div style="padding:12px 16px;display:flex;align-items:center;">${imgTag}</div>`,
    );
  }
  return `${imgTag}\n${html}`;
}

export function buildDailyViewsSeries(
  dailyViews: Record<string, number> | undefined,
  days = 7,
  nowMs = Date.now(),
): Array<{ date: string; label: string; views: number }> {
  const result: Array<{ date: string; label: string; views: number }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(nowMs - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const label = `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
    const views = Math.max(0, Number(dailyViews?.[iso]) || 0);
    result.push({ date: iso, label, views });
  }
  return result;
}
