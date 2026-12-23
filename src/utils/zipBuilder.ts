import type { AppTarget, StudioProject } from '../types/studio';

export interface ZipEntryInput {
  name: string;
  content: string | Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildZipBytes(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.name.replace(/^\/+/, '') || 'file.txt';
    const nameBytes = encoder.encode(cleanName);
    const dataBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // store (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

export function buildProjectExportFiles(project: Pick<StudioProject, 'name' | 'target' | 'description' | 'html'>): ZipEntryInput[] {
  const safeName = (project.name || 'forma-app').trim() || 'forma-app';
  const slug = safeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'forma-app';

  const manifest = JSON.stringify(
    {
      name: safeName,
      short_name: safeName.slice(0, 12),
      description: project.description || `${safeName} built with Forma Studio`,
      start_url: '/',
      display: project.target === 'mobile' ? 'standalone' : 'browser',
      background_color: '#ffffff',
      theme_color: '#2563eb',
    },
    null,
    2,
  );

  const pkg = JSON.stringify(
    {
      name: slug,
      version: '1.0.0',
      private: true,
      description: project.description || `${safeName} exported from Forma Studio`,
      scripts: {
        start: 'npx serve .',
      },
    },
    null,
    2,
  );

  const targetLabel: Record<AppTarget, string> = {
    web: 'Web Application',
    mobile: 'Mobile Web App (PWA-ready)',
  };

  const readme = [
    `# ${safeName}`,
    '',
    project.description || 'Generated and exported with Forma Studio.',
    '',
    `- **Type**: ${targetLabel[project.target]}`,
    '- **Run locally**: `npx serve .`',
    '- **Deploy**: Upload this folder to Vercel, Netlify, Cloudflare Pages, or any static host.',
    '',
  ].join('\n');

  const robots = 'User-agent: *\nAllow: /\n';

  return [
    { name: 'index.html', content: project.html || '<!doctype html><html><body></body></html>' },
    { name: 'manifest.webmanifest', content: manifest },
    { name: 'package.json', content: pkg },
    { name: 'README.md', content: readme },
    { name: 'robots.txt', content: robots },
  ];
}

export function createProjectZipBlob(project: Pick<StudioProject, 'name' | 'target' | 'description' | 'html'>): Blob {
  const bytes = buildZipBytes(buildProjectExportFiles(project));
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: 'application/zip' });
}
