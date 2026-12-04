import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type ProviderKind =
  | 'builtin_gemini'
  | 'gemini_custom'
  | 'openai_whisper_chat'
  | 'openai_audio_chat'
  | 'openai_chat_native'
  | 'anthropic_native';

export interface StoredAIProvider {
  id: string;
  name: string;
  kind: Exclude<ProviderKind, 'builtin_gemini'>;
  baseUrl: string;
  model: string;
  whisperModel?: string;
  availableModels?: string[];
  apiKey: string;
  enabled: boolean;
  priority: number;
  createdAt: string;
}

export interface PublicAIProvider {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  whisperModel?: string;
  availableModels?: string[];
  maskedKey: string;
  enabled: boolean;
  isBuiltin: boolean;
  priority: number;
}

const WORKSPACE_DIR = path.resolve(process.cwd(), '.tmp_workspace');
const PROVIDERS_PATH = path.join(WORKSPACE_DIR, 'ai_providers.json');

function ensureDir() {
  fs.mkdirSync(WORKSPACE_DIR, { recursive: true });
}

function maskSecret(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function readCustomProviders(): StoredAIProvider[] {
  ensureDir();
  if (!fs.existsSync(PROVIDERS_PATH)) return [];
  try {
    const raw = fs.readFileSync(PROVIDERS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredAIProvider[];
    return Array.isArray(parsed) ? parsed.sort((a, b) => a.priority - b.priority) : [];
  } catch {
    return [];
  }
}

function writeCustomProviders(list: StoredAIProvider[]) {
  ensureDir();
  fs.writeFileSync(PROVIDERS_PATH, JSON.stringify(list, null, 2), 'utf8');
}

export function listPublicProviders(): PublicAIProvider[] {
  const custom = readCustomProviders().map((p) => ({
    id: p.id,
    name: p.name,
    kind: p.kind as ProviderKind,
    baseUrl: p.baseUrl,
    model: p.model,
    whisperModel: p.whisperModel,
    availableModels: p.availableModels,
    maskedKey: maskSecret(p.apiKey),
    enabled: p.enabled,
    isBuiltin: false,
    priority: p.priority,
  }));

  const builtin: PublicAIProvider = {
    id: 'builtin-gemini',
    name: 'Google Gemini (Built-in)',
    kind: 'builtin_gemini',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-4-hydrogen',
    availableModels: ['gemini-4-hydrogen', 'gemini-3-flash', 'gemini-2.5-pro', 'gemini-2.5-flash'],
    maskedKey: 'Managed',
    enabled: true,
    isBuiltin: true,
    priority: 9999,
  };

  return [...custom, builtin];
}

export function addCustomProvider(input: {
  name: string;
  kind: Exclude<ProviderKind, 'builtin_gemini'>;
  baseUrl: string;
  model: string;
  whisperModel?: string;
  availableModels?: string[];
  apiKey: string;
}): PublicAIProvider {
  const list = readCustomProviders();
  const maxPriority = list.reduce((m, item) => Math.max(m, item.priority), 0);
  const cleanUrl = input.baseUrl.trim().replace(/\/+$/, '');
  const cleanModels = Array.isArray(input.availableModels)
    ? Array.from(new Set(input.availableModels.map((m) => m.trim()).filter(Boolean)))
    : undefined;
  const item: StoredAIProvider = {
    id: `prov-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim() || 'Custom AI Provider',
    kind: input.kind,
    baseUrl: cleanUrl,
    model: input.model.trim(),
    whisperModel: input.whisperModel?.trim() || undefined,
    availableModels: cleanModels && cleanModels.length > 0 ? cleanModels : undefined,
    apiKey: input.apiKey.trim(),
    enabled: true,
    priority: maxPriority + 1,
    createdAt: new Date().toISOString(),
  };

  list.push(item);
  writeCustomProviders(list);

  return {
    id: item.id,
    name: item.name,
    kind: item.kind,
    baseUrl: item.baseUrl,
    model: item.model,
    whisperModel: item.whisperModel,
    availableModels: item.availableModels,
    maskedKey: maskSecret(item.apiKey),
    enabled: item.enabled,
    isBuiltin: false,
    priority: item.priority,
  };
}

export function updateCustomProvider(
  id: string,
  patch: Partial<
    Pick<
      StoredAIProvider,
      'name' | 'enabled' | 'baseUrl' | 'model' | 'whisperModel' | 'availableModels' | 'apiKey' | 'priority'
    >
  >
): PublicAIProvider | null {
  const list = readCustomProviders();
  const idx = list.findIndex((p) => p.id === id);
  if (idx === -1) return null;

  const current = list[idx];
  const cleanModels =
    patch.availableModels !== undefined
      ? Array.from(new Set((patch.availableModels || []).map((m) => m.trim()).filter(Boolean)))
      : current.availableModels;

  const updated: StoredAIProvider = {
    ...current,
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
    ...(patch.baseUrl !== undefined ? { baseUrl: patch.baseUrl.trim().replace(/\/+$/, '') } : {}),
    ...(patch.model !== undefined ? { model: patch.model.trim() } : {}),
    ...(patch.whisperModel !== undefined ? { whisperModel: patch.whisperModel.trim() || undefined } : {}),
    ...(patch.availableModels !== undefined ? { availableModels: cleanModels } : {}),
    ...(patch.apiKey !== undefined && patch.apiKey.trim() ? { apiKey: patch.apiKey.trim() } : {}),
    ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
  };

  list[idx] = updated;
  list.sort((a, b) => a.priority - b.priority);
  writeCustomProviders(list);

  return {
    id: updated.id,
    name: updated.name,
    kind: updated.kind,
    baseUrl: updated.baseUrl,
    model: updated.model,
    whisperModel: updated.whisperModel,
    availableModels: updated.availableModels,
    maskedKey: maskSecret(updated.apiKey),
    enabled: updated.enabled,
    isBuiltin: false,
    priority: updated.priority,
  };
}

export function moveCustomProvider(id: string, direction: 'up' | 'down'): PublicAIProvider[] {
  const list = readCustomProviders();
  const idx = list.findIndex((p) => p.id === id);
  if (idx === -1) return listPublicProviders();

  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx >= 0 && swapIdx < list.length) {
    const tmp = list[idx];
    list[idx] = list[swapIdx];
    list[swapIdx] = tmp;
    list.forEach((item, i) => {
      item.priority = i + 1;
    });
    writeCustomProviders(list);
  }

  return listPublicProviders();
}

export function deleteCustomProvider(id: string): boolean {
  const list = readCustomProviders();
  const next = list.filter((p) => p.id !== id);
  if (next.length === list.length) return false;
  next.forEach((item, i) => {
    item.priority = i + 1;
  });
  writeCustomProviders(next);
  return true;
}

export function getCustomProviderById(id: string): StoredAIProvider | undefined {
  return readCustomProviders().find((p) => p.id === id);
}
