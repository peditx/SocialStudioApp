import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { promisify } from 'node:util';
import { Font } from 'fonteditor-core';
import opentype from 'opentype.js';

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const decompressWoff2 = require('wawoff2/decompress') as (buf: Buffer) => Promise<Uint8Array>;

export interface FontRecord {
  id: string;
  name: string;
  family: string;
  originalFormat: string;
  storedExt: string;
  filePath: string;
  isCustom: boolean;
  createdAt: string;
}

const WORKSPACE_DIR = path.resolve(process.cwd(), '.tmp_workspace');
const CUSTOM_FONTS_DIR = path.join(WORKSPACE_DIR, 'fonts');
const REGISTRY_PATH = path.join(CUSTOM_FONTS_DIR, 'registry.json');

const BUILTIN_FONT_CANDIDATES: Array<{
  id: string;
  name: string;
  family: string;
  filePath: string;
}> = [
  {
    id: 'builtin-noto-sans-arabic',
    name: 'Noto Sans Arabic (Modern)',
    family: 'Noto Sans Arabic',
    filePath: '/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf',
  },
  {
    id: 'builtin-noto-naskh-arabic',
    name: 'Noto Naskh Arabic (Classic)',
    family: 'Noto Naskh Arabic',
    filePath: '/usr/share/fonts/truetype/noto/NotoNaskhArabic-Bold.ttf',
  },
  {
    id: 'builtin-noto-kufi-arabic',
    name: 'Noto Kufi Arabic (Geometric)',
    family: 'Noto Kufi Arabic',
    filePath: '/usr/share/fonts/truetype/noto/NotoKufiArabic-Bold.ttf',
  },
  {
    id: 'builtin-noto-nastaliq',
    name: 'Noto Nastaliq (Calligraphic)',
    family: 'Noto Nastaliq Urdu',
    filePath: '/usr/share/fonts/truetype/noto/NotoNastaliqUrdu-Regular.ttf',
  },
];

function ensureFontsDir() {
  fs.mkdirSync(CUSTOM_FONTS_DIR, { recursive: true });
}

function readCustomRegistry(): FontRecord[] {
  ensureFontsDir();
  if (!fs.existsSync(REGISTRY_PATH)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(REGISTRY_PATH, 'utf8');
    const parsed = JSON.parse(raw) as FontRecord[];
    return parsed.filter((f) => fs.existsSync(f.filePath));
  } catch {
    return [];
  }
}

function writeCustomRegistry(records: FontRecord[]) {
  ensureFontsDir();
  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(records, null, 2), 'utf8');
}

export function listAllFonts(): FontRecord[] {
  const builtins: FontRecord[] = BUILTIN_FONT_CANDIDATES.filter((c) => fs.existsSync(c.filePath)).map((c) => ({
    id: c.id,
    name: c.name,
    family: c.family,
    originalFormat: 'ttf',
    storedExt: 'ttf',
    filePath: c.filePath,
    isCustom: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  }));
  const custom = readCustomRegistry();
  return [...custom, ...builtins];
}

export function getFontById(id: string): FontRecord | undefined {
  return listAllFonts().find((f) => f.id === id);
}

async function detectFontFamily(filePath: string, fallbackName: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync('fc-query', ['--format=%{family[0]}\n', filePath]);
    const family = stdout.trim().split('\n')[0]?.trim();
    if (family) return family;
  } catch {
    // Fallback to opentype.js below
  }

  try {
    const buf = fs.readFileSync(filePath);
    const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const parsed = opentype.parse(arrayBuffer);
    const familyMap = parsed.names?.fontFamily as Record<string, string> | undefined;
    const family = familyMap?.en || (familyMap ? Object.values(familyMap)[0] : undefined);
    if (family) return family;
  } catch {
    // Ignore parse errors
  }

  return fallbackName;
}

function detectFontSignature(buffer: Buffer, originalName: string): string {
  const ext = path.extname(originalName).toLowerCase().replace('.', '');
  if (buffer.length >= 4) {
    const sig = buffer.subarray(0, 4).toString('ascii');
    if (sig === 'wOF2') return 'woff2';
    if (sig === 'wOFF') return 'woff';
    if (sig === 'OTTO') return 'otf';
    if (sig === 'ttcf') return 'ttc';
    if (buffer[0] === 0x00 && buffer[1] === 0x01 && buffer[2] === 0x00 && buffer[3] === 0x00) return 'ttf';
  }
  return ext || 'ttf';
}

export async function saveUploadedFont(buffer: Buffer, originalName: string, displayName?: string): Promise<FontRecord> {
  ensureFontsDir();
  const id = `font-${crypto.randomUUID().slice(0, 8)}`;
  const baseName = path.basename(originalName, path.extname(originalName)).trim() || 'Custom Font';
  const cleanDisplayName = (displayName && displayName.trim()) || baseName;
  const detectedFormat = detectFontSignature(buffer, originalName);

  let outputBuffer = buffer;
  let storedExt = 'ttf';

  if (detectedFormat === 'woff2') {
    const decompressed = await decompressWoff2(buffer);
    outputBuffer = Buffer.from(decompressed);
    storedExt = detectFontSignature(outputBuffer, 'out.ttf') === 'otf' ? 'otf' : 'ttf';
  } else if (detectedFormat === 'woff') {
    const fontObj = Font.create(buffer, { type: 'woff' });
    const written = fontObj.write({ type: 'ttf' }) as ArrayBuffer | Buffer;
    outputBuffer = Buffer.isBuffer(written) ? written : Buffer.from(written);
    storedExt = 'ttf';
  } else if (detectedFormat === 'otf') {
    storedExt = 'otf';
  } else if (detectedFormat === 'ttc') {
    storedExt = 'ttc';
  } else if (detectedFormat === 'svg' || detectedFormat === 'eot') {
    const fontObj = Font.create(buffer, { type: detectedFormat as 'svg' | 'eot' });
    const written = fontObj.write({ type: 'ttf' }) as ArrayBuffer | Buffer;
    outputBuffer = Buffer.isBuffer(written) ? written : Buffer.from(written);
    storedExt = 'ttf';
  } else {
    storedExt = 'ttf';
  }

  const destPath = path.join(CUSTOM_FONTS_DIR, `${id}.${storedExt}`);
  fs.writeFileSync(destPath, outputBuffer);

  const family = await detectFontFamily(destPath, cleanDisplayName);

  // Verify the saved font is valid for fontconfig/libass
  if (!family) {
    fs.unlinkSync(destPath);
    throw new Error('Could not parse font metadata. Please upload a valid TTF, OTF, WOFF, WOFF2, or TTC font.');
  }

  const record: FontRecord = {
    id,
    name: cleanDisplayName,
    family,
    originalFormat: detectedFormat,
    storedExt,
    filePath: destPath,
    isCustom: true,
    createdAt: new Date().toISOString(),
  };

  const existing = readCustomRegistry();
  existing.unshift(record);
  writeCustomRegistry(existing);

  return record;
}

export function deleteCustomFont(id: string): boolean {
  const existing = readCustomRegistry();
  const target = existing.find((f) => f.id === id);
  if (!target) return false;

  if (fs.existsSync(target.filePath)) {
    fs.unlinkSync(target.filePath);
  }
  const next = existing.filter((f) => f.id !== id);
  writeCustomRegistry(next);
  return true;
}
