import type {
  SupportTicket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../types/studio.ts';

export interface TicketInput {
  customerName: string;
  customerEmail: string;
  category: TicketCategory;
  priority: TicketPriority;
  subject: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

const VALID_CATEGORIES: TicketCategory[] = ['technical', 'billing', 'publishing', 'feature'];
const VALID_PRIORITIES: TicketPriority[] = ['low', 'normal', 'high'];
const VALID_STATUSES: TicketStatus[] = ['open', 'in_progress', 'resolved'];

export function validateTicketInput(input: Partial<TicketInput>): ValidationResult {
  const name = (input.customerName ?? '').trim();
  const email = (input.customerEmail ?? '').trim();
  const subject = (input.subject ?? '').trim();
  const message = (input.message ?? '').trim();

  if (name.length < 2) {
    return { valid: false, error: 'Enter your name (at least 2 characters).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: 'Enter a valid email address so support can reply.' };
  }
  if (subject.length < 4) {
    return { valid: false, error: 'Enter a brief subject (at least 4 characters).' };
  }
  if (message.length < 10) {
    return { valid: false, error: 'Describe your issue or request in at least 10 characters.' };
  }
  if (input.category && !VALID_CATEGORIES.includes(input.category)) {
    return { valid: false, error: 'Select a valid support category.' };
  }
  if (input.priority && !VALID_PRIORITIES.includes(input.priority)) {
    return { valid: false, error: 'Select a valid priority level.' };
  }
  return { valid: true };
}

export function isValidTicketStatus(status: string): status is TicketStatus {
  return VALID_STATUSES.includes(status as TicketStatus);
}

export const RESERVED_SITE_SLUGS = new Set([
  'api',
  'p',
  'app',
  'apps',
  'studio',
  'templates',
  'marketplace',
  'wallet',
  'support',
  'admin',
  'login',
  'logout',
  'health',
  'assets',
  'videos',
  'static',
  'public',
  'src',
  'dist',
  'node_modules',
  'manifest',
  'sw',
  'robots',
  'sitemap',
  'favicon',
  'icons',
  'index',
  'privacy',
  'terms',
  'help',
]);

const ARABIC_WORD_MAP: Array<[RegExp, string]> = [
  [/العطور/g, 'al-otour'],
  [/القهوة/g, 'al-qahwa'],
  [/الملابس/g, 'al-malabis'],
  [/الرياض/g, 'riyadh'],
  [/القاهرة/g, 'cairo'],
  [/العراق/g, 'iraq'],
  [/أكاديمية|اكاديمية/g, 'academy'],
  [/ألعاب|العاب/g, 'games'],
  [/أخبار|اخبار/g, 'news'],
  [/متجر/g, 'matjar'],
  [/موقع/g, 'mawqea'],
  [/تطبيق/g, 'tatbeeq'],
  [/مقهى/g, 'maqha'],
  [/مطعم/g, 'matam'],
  [/عيادة/g, 'iyada'],
  [/شركة/g, 'sharika'],
  [/عطور/g, 'otour'],
  [/قهوة/g, 'qahwa'],
  [/ملابس/g, 'malabis'],
  [/كتب/g, 'kutub'],
  [/رياضة/g, 'riyada'],
  [/سفر/g, 'safar'],
  [/تعليم/g, 'taleem'],
  [/مدونة/g, 'blog'],
  [/بغداد/g, 'baghdad'],
  [/دبي/g, 'dubai'],
];

const ARABIC_CHAR_MAP: Record<string, string> = {
  ا: 'a',
  أ: 'a',
  إ: 'i',
  آ: 'a',
  ء: '',
  ؤ: 'o',
  ئ: 'e',
  ب: 'b',
  ت: 't',
  ة: 'a',
  ث: 'th',
  ج: 'j',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sh',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'z',
  ع: 'a',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ي: 'y',
  ى: 'a',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

function transliterateForSlug(raw: string): string {
  // Strip Arabic diacritics and tatweel
  let text = raw.replace(/[\u064B-\u065F\u0670\u0640]/g, '');

  // Replace common Arabic words first for natural, readable URLs
  for (const [pattern, replacement] of ARABIC_WORD_MAP) {
    text = text.replace(pattern, ` ${replacement} `);
  }

  // Convert leading definite article "ال" nicely (e.g. "البيت" -> "al-bayt")
  text = text.replace(/(^|\s)ال(?=[\u0600-\u06FF])/g, '$1al-');

  let out = '';
  for (const ch of text) {
    out += Object.prototype.hasOwnProperty.call(ARABIC_CHAR_MAP, ch)
      ? ARABIC_CHAR_MAP[ch]
      : ch;
  }
  return out;
}

export function isReservedSiteSlug(slug: string): boolean {
  return RESERVED_SITE_SLUGS.has(slug.toLowerCase().trim());
}

export function sanitizeSlug(raw: string, fallback = 'forma-app'): string {
  const transliterated = transliterateForSlug(raw);
  const cleaned = transliterated
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-+|-+$)/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');

  if (!cleaned) {
    return fallback;
  }
  if (isReservedSiteSlug(cleaned)) {
    return `${cleaned.slice(0, 43)}-site`;
  }
  return cleaned;
}

export function resolveUniqueSiteSlug(
  desiredRaw: string,
  existingApps: Array<{ slug: string; projectId: string }>,
  projectId: string,
  fallback = 'forma-app',
): string {
  const base = sanitizeSlug(desiredRaw, fallback);
  const normalizedProjectId = projectId.trim();

  const existingBySlug = new Map<string, string>();
  for (const item of existingApps) {
    existingBySlug.set(item.slug, item.projectId);
  }

  if (!existingBySlug.has(base)) {
    return base;
  }
  if (normalizedProjectId && existingBySlug.get(base) === normalizedProjectId) {
    return base;
  }

  const trimmedBase = base.slice(0, 43).replace(/-+$/g, '');
  let counter = 2;
  while (counter < 999) {
    const candidate = `${trimmedBase}-${counter}`;
    if (
      !existingBySlug.has(candidate) ||
      (normalizedProjectId && existingBySlug.get(candidate) === normalizedProjectId)
    ) {
      return candidate;
    }
    counter += 1;
  }
  return `${trimmedBase}-${Date.now().toString(36).slice(-4)}`;
}

export function validateSupportMessage(message: string): ValidationResult {
  const trimmed = message.trim();
  if (!trimmed) {
    return { valid: false, error: 'Type a question for customer support.' };
  }
  if (trimmed.length > 2000) {
    return { valid: false, error: 'Support message must be 2,000 characters or fewer.' };
  }
  return { valid: true };
}

export function filterTicketsByStatus(
  tickets: SupportTicket[],
  status: TicketStatus | 'all',
): SupportTicket[] {
  if (status === 'all') {
    return tickets;
  }
  return tickets.filter((ticket) => ticket.status === status);
}
