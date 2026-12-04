import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface LogoRecord {
  id: string;
  name: string;
  filePath: string;
  width: number;
  height: number;
  createdAt: string;
}

const WORKSPACE_DIR = path.resolve(process.cwd(), '.tmp_workspace');
const LOGOS_DIR = path.join(WORKSPACE_DIR, 'logos');
const REGISTRY_PATH = path.join(LOGOS_DIR, 'registry.json');

function ensureLogosDir() {
  fs.mkdirSync(LOGOS_DIR, { recursive: true });
}

function readRegistry(): LogoRecord[] {
  ensureLogosDir();
  if (!fs.existsSync(REGISTRY_PATH)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8')) as LogoRecord[];
    return Array.isArray(raw) ? raw.filter((l) => fs.existsSync(l.filePath)) : [];
  } catch {
    return [];
  }
}

function writeRegistry(records: LogoRecord[]) {
  ensureLogosDir();
  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(records, null, 2), 'utf8');
}

export function listLogos(): LogoRecord[] {
  return readRegistry();
}

export function getLogoById(id: string): LogoRecord | undefined {
  return readRegistry().find((l) => l.id === id);
}

export async function saveUploadedLogo(buffer: Buffer, originalName: string): Promise<LogoRecord> {
  ensureLogosDir();
  const id = `logo-${crypto.randomUUID().slice(0, 8)}`;
  const tmpInput = path.join(LOGOS_DIR, `${id}_raw${path.extname(originalName) || '.png'}`);
  const outPng = path.join(LOGOS_DIR, `${id}.png`);

  fs.writeFileSync(tmpInput, buffer);

  try {
    // Normalize any transparent PNG / WebP / image into clean RGBA PNG preserving alpha channel
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      tmpInput,
      '-frames:v',
      '1',
      '-pix_fmt',
      'rgba',
      outPng,
    ]);

    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_streams',
      outPng,
    ]);

    const parsed = JSON.parse(stdout) as { streams?: Array<{ width?: number; height?: number }> };
    const stream = parsed.streams?.[0];
    const width = stream?.width || 256;
    const height = stream?.height || 256;

    const cleanName = path.basename(originalName, path.extname(originalName)).trim() || 'Watermark Logo';
    const record: LogoRecord = {
      id,
      name: cleanName,
      filePath: outPng,
      width,
      height,
      createdAt: new Date().toISOString(),
    };

    const existing = readRegistry();
    existing.unshift(record);
    writeRegistry(existing);

    return record;
  } finally {
    if (fs.existsSync(tmpInput)) {
      fs.unlinkSync(tmpInput);
    }
  }
}

export function deleteLogo(id: string): boolean {
  const existing = readRegistry();
  const target = existing.find((l) => l.id === id);
  if (!target) return false;
  if (fs.existsSync(target.filePath)) {
    fs.unlinkSync(target.filePath);
  }
  writeRegistry(existing.filter((l) => l.id !== id));
  return true;
}
