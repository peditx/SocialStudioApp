import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import type { GoogleAccountProfile } from '../lib/googleAuth';
import type { AIProvider, AudioAnalysis, ProjectData, ProviderKind, UILanguage } from '../types';

interface AudioAnalysisPanelProps {
  project: ProjectData | null;
  analysis: AudioAnalysis | null;
  isAnalyzing: boolean;
  analyzeError: string | null;
  sourceHint: string;
  onSourceHintChange: (val: string) => void;
  translationTone: 'natural' | 'formal' | 'concise';
  onTranslationToneChange: (tone: 'natural' | 'formal' | 'concise') => void;
  onAnalyze: () => void;
  providers: AIProvider[];
  selectedProviderId: string;
  onSelectProviderId: (id: string) => void;
  onAddProvider: (input: {
    name: string;
    kind: Exclude<ProviderKind, 'builtin_gemini'>;
    baseUrl: string;
    model: string;
    whisperModel?: string;
    availableModels?: string[];
    apiKey: string;
  }) => Promise<void>;
  onToggleProvider: (id: string, enabled: boolean) => Promise<void>;
  onMoveProvider: (id: string, direction: 'up' | 'down') => Promise<void>;
  onDeleteProvider: (id: string) => Promise<void>;
  onTestProvider: (id: string) => Promise<{ ok: boolean; message: string }>;
  onChangeProviderModel: (id: string, model: string) => Promise<void>;
  onRefreshProviderModels: (id: string) => Promise<{ models: string[]; error?: string }>;
  googleUser: GoogleAccountProfile | null;
  hasGoogleToken: boolean;
  isSigningInGoogle: boolean;
  googleAuthError: string | null;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  uiLang: UILanguage;
  t: TranslationStrings;
}

const PROVIDER_PRESETS: Array<{
  label: string;
  name: string;
  kind: Exclude<ProviderKind, 'builtin_gemini'>;
  baseUrl: string;
  model: string;
  whisperModel?: string;
}> = [
  {
    label: 'Google Gemini API',
    name: 'Google Gemini (Custom Key / OAuth)',
    kind: 'gemini_custom',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-4-hydrogen',
  },
  {
    label: 'OpenAI (Whisper + GPT)',
    name: 'OpenAI Whisper + GPT-4o mini',
    kind: 'openai_whisper_chat',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    whisperModel: 'whisper-1',
  },
  {
    label: 'Anthropic Claude (Native)',
    name: 'Anthropic Claude (Native)',
    kind: 'anthropic_native',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-3-7-sonnet-latest',
  },
  {
    label: '9router (OpenAI)',
    name: '9router OpenAI Gateway',
    kind: 'openai_chat_native',
    baseUrl: 'http://localhost:20128/v1',
    model: 'gpt-4o',
  },
  {
    label: '9router (Claude)',
    name: '9router Anthropic Gateway',
    kind: 'anthropic_native',
    baseUrl: 'http://localhost:20128',
    model: 'claude-3-7-sonnet-latest',
  },
  {
    label: 'Bynara (OpenAI)',
    name: 'Bynara OpenAI Gateway',
    kind: 'openai_chat_native',
    baseUrl: 'https://api.bynara.ai/v1',
    model: 'gpt-4o',
  },
  {
    label: 'Bynara (Claude)',
    name: 'Bynara Anthropic Gateway',
    kind: 'anthropic_native',
    baseUrl: 'https://api.bynara.ai',
    model: 'claude-3-7-sonnet-latest',
  },
  {
    label: 'Groq (Whisper + Llama)',
    name: 'Groq Whisper + Llama 3.3',
    kind: 'openai_whisper_chat',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    whisperModel: 'whisper-large-v3-turbo',
  },
  {
    label: 'OpenRouter Audio',
    name: 'OpenRouter Audio Chat',
    kind: 'openai_audio_chat',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'google/gemini-2.5-flash',
  },
];

export const AudioAnalysisPanel: React.FC<AudioAnalysisPanelProps> = ({
  project,
  analysis,
  isAnalyzing,
  analyzeError,
  sourceHint,
  onSourceHintChange,
  translationTone,
  onTranslationToneChange,
  onAnalyze,
  providers,
  selectedProviderId,
  onSelectProviderId,
  onAddProvider,
  onToggleProvider,
  onMoveProvider,
  onDeleteProvider,
  onTestProvider,
  onChangeProviderModel,
  onRefreshProviderModels,
  googleUser,
  hasGoogleToken,
  isSigningInGoogle,
  googleAuthError,
  onGoogleSignIn,
  onGoogleSignOut,
  uiLang,
  t,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('Google Gemini (Custom Key)');
  const [kind, setKind] = useState<Exclude<ProviderKind, 'builtin_gemini'>>('gemini_custom');
  const [baseUrl, setBaseUrl] = useState('https://generativelanguage.googleapis.com');
  const [model, setModel] = useState('gemini-4-hydrogen');
  const [whisperModel, setWhisperModel] = useState('whisper-1');
  const [apiKey, setApiKey] = useState('');
  const [savingProvider, setSavingProvider] = useState(false);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [modelFilter, setModelFilter] = useState('');
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [refreshingProviderId, setRefreshingProviderId] = useState<string | null>(null);
  const [providerRefreshErrors, setProviderRefreshErrors] = useState<Record<string, string>>({});
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string } | 'loading'>>({});

  const applyPreset = (preset: (typeof PROVIDER_PRESETS)[number]) => {
    setName(preset.name);
    setKind(preset.kind);
    setBaseUrl(preset.baseUrl);
    setModel(preset.model);
    setWhisperModel(preset.whisperModel || 'whisper-1');
    setFetchedModels([]);
    setModelFilter('');
    setProviderError(null);
  };

  const handleFetchModels = async () => {
    setProviderError(null);
    if (!baseUrl.trim() || !apiKey.trim()) {
      setProviderError('Enter Base URL and API Key first to fetch models.');
      return;
    }
    setIsFetchingModels(true);
    try {
      const res = await fetch('/api/providers/fetch-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, baseUrl: baseUrl.trim(), apiKey: apiKey.trim() }),
      });
      const data = (await res.json()) as { models?: string[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not fetch model list.');
      const list = data.models || [];
      setFetchedModels(list);
      if (list.length > 0 && !list.includes(model)) {
        setModel(list[0]);
      }
    } catch (err) {
      setProviderError(err instanceof Error ? err.message : 'Failed to fetch models.');
    } finally {
      setIsFetchingModels(false);
    }
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setProviderError(null);
    if (!apiKey.trim()) {
      setProviderError('API key is required.');
      return;
    }
    setSavingProvider(true);
    try {
      await onAddProvider({
        name,
        kind,
        baseUrl,
        model,
        whisperModel: kind === 'openai_whisper_chat' ? whisperModel : undefined,
        availableModels: fetchedModels.length > 0 ? fetchedModels : undefined,
        apiKey,
      });
      setApiKey('');
      setFetchedModels([]);
      setModelFilter('');
      setShowAddForm(false);
    } catch (err) {
      setProviderError(err instanceof Error ? err.message : 'Failed to save provider.');
    } finally {
      setSavingProvider(false);
    }
  };

  const handleTest = async (id: string) => {
    setTestResults((prev) => ({ ...prev, [id]: 'loading' }));
    const res = await onTestProvider(id);
    setTestResults((prev) => ({ ...prev, [id]: res }));
  };

  const handleRefreshSavedModels = async (id: string) => {
    setRefreshingProviderId(id);
    setProviderRefreshErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    const res = await onRefreshProviderModels(id);
    if (res.error) {
      setProviderRefreshErrors((prev) => ({ ...prev, [id]: res.error! }));
    }
    setRefreshingProviderId(null);
  };

  const customProviders = providers.filter((p) => !p.isBuiltin);
  const selectedCustomProvider = customProviders.find((p) => p.id === selectedProviderId);
  const filteredFetchedModels = fetchedModels.filter((m) =>
    modelFilter.trim() ? m.toLowerCase().includes(modelFilter.trim().toLowerCase()) : true
  );

  return (
    <div className="flex flex-col gap-5">
      {project && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <AudioLines className="w-4 h-4 text-zinc-900 dark:text-zinc-100 shrink-0" />
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{t.separatedAudioTitle}</h3>
            </div>
            {project.audioUrl && (
              <a
                href={`${project.audioUrl}?download=1`}
                download
                className="min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                {t.downloadMp3}
              </a>
            )}
          </div>

          {project.audioUrl ? (
            <div className="flex flex-col gap-2">
              <audio controls src={project.audioUrl} className="w-full h-10" />
              <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-2 font-mono-tabular">
                <span>{project.metadata.audioCodec?.toUpperCase() || 'MP3'}</span>
                <span aria-hidden="true">·</span>
                <span>{project.metadata.duration.toFixed(1)}s</span>
                <span aria-hidden="true">·</span>
                <span>128 kbps</span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">{t.noAudioTrack}</p>
          )}
        </div>
      )}

      {/* Native Google AI Sign-In Card */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{t.googleSignInTitle}</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">{t.googleSignInHint}</p>
          </div>
        </div>

        {googleUser && hasGoogleToken ? (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] p-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {googleUser.photoURL ? (
                <img
                  src={googleUser.photoURL}
                  alt={googleUser.displayName || 'Google'}
                  className="w-8 h-8 rounded-full border border-zinc-300 dark:border-zinc-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 flex items-center justify-center text-xs font-bold shrink-0">
                  {(googleUser.displayName || googleUser.email || 'G')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-950 dark:text-white truncate">
                  {googleUser.displayName || 'Google Account'}
                </div>
                <div className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400 truncate">
                  {googleUser.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoogleSignOut}
              className="min-h-[36px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition shrink-0"
            >
              {t.signOutBtn}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {googleUser && !hasGoogleToken && (
              <div className="text-[11px] text-zinc-600 dark:text-zinc-400">{t.googleReauthHint}</div>
            )}
            <button
              type="button"
              disabled={isSigningInGoogle}
              onClick={onGoogleSignIn}
              className="w-full min-h-[44px] px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#131314] text-zinc-900 dark:text-[#E3E3E3] hover:bg-zinc-50 dark:hover:bg-[#1f1f22] disabled:opacity-50 transition flex items-center justify-center gap-3 text-xs sm:text-sm font-medium"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{isSigningInGoogle ? '...' : t.signInWithGoogleBtn}</span>
            </button>
          </div>
        )}

        {googleAuthError && (
          <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {googleAuthError}
          </div>
        )}
      </div>

      {/* Speech Analysis & Routing Controls */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-4">
        <div>
          <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            {t.providerRoutingLabel}
          </label>
          <select
            value={selectedProviderId}
            onChange={(e) => onSelectProviderId(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-sm text-zinc-950 dark:text-white focus:outline-none focus:ring-1 focus:ring-zinc-400"
          >
            <option value="auto">{t.autoFallbackOption}</option>
            {hasGoogleToken && <option value="google-oauth">{t.googleAccountOption} (gemini-4-hydrogen)</option>}
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.model})
              </option>
            ))}
          </select>

          {selectedCustomProvider && (
            <div className="mt-2.5 flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  {t.activeModelLabel}
                </span>
                {selectedCustomProvider.availableModels && selectedCustomProvider.availableModels.length > 0 ? (
                  <select
                    value={selectedCustomProvider.model}
                    onChange={(e) => void onChangeProviderModel(selectedCustomProvider.id, e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-xs font-mono-tabular text-zinc-950 dark:text-white"
                  >
                    {!selectedCustomProvider.availableModels.includes(selectedCustomProvider.model) && (
                      <option value={selectedCustomProvider.model}>{selectedCustomProvider.model}</option>
                    )}
                    {selectedCustomProvider.availableModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-xs font-mono-tabular text-zinc-700 dark:text-zinc-300 px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] truncate">
                    {selectedCustomProvider.model}
                  </div>
                )}
              </div>
              <button
                type="button"
                disabled={refreshingProviderId === selectedCustomProvider.id}
                onClick={() => void handleRefreshSavedModels(selectedCustomProvider.id)}
                className="self-end min-h-[38px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-[11px] font-medium text-zinc-800 dark:text-zinc-200 hover:border-zinc-500 flex items-center gap-1 shrink-0 transition"
              >
                <RefreshCw
                  className={`w-3 h-3 ${refreshingProviderId === selectedCustomProvider.id ? 'animate-spin' : ''}`}
                />
                {t.refreshModelsBtn}
              </button>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            {t.sourceLanguageHint}
          </label>
          <input
            type="text"
            value={sourceHint}
            onChange={(e) => onSourceHintChange(e.target.value)}
            placeholder={t.sourceHintPlaceholder}
            className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-sm text-zinc-950 dark:text-white focus:outline-none focus:ring-1 focus:ring-zinc-400"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            {t.translationTone}
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#09090B] border border-zinc-200 dark:border-zinc-800">
            {(['natural', 'formal', 'concise'] as const).map((tone) => (
              <button
                key={tone}
                type="button"
                onClick={() => onTranslationToneChange(tone)}
                className={`min-h-[40px] px-2 rounded-md text-xs font-medium transition whitespace-nowrap ${
                  translationTone === tone
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                {tone === 'natural' ? t.toneNatural : tone === 'formal' ? t.toneFormal : t.toneConcise}
              </button>
            ))}
          </div>
        </div>

        {project && (
          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing || !project.metadata.hasAudio}
            className="w-full min-h-[48px] px-4 py-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-sm font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.99] transition flex items-center justify-center gap-2"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{t.analyzingBtn}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{t.analyzeBtn}</span>
              </>
            )}
          </button>
        )}

        {analyzeError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            {analyzeError}
          </div>
        )}
      </div>

      {/* Analysis Summary Output */}
      {analysis && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-3">
          {analysis.usedProviderName && (
            <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
              <span>{t.usedProviderLabel}:</span>
              <span className="font-medium text-zinc-900 dark:text-zinc-100">{analysis.usedProviderName}</span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.detectedLang}</div>
              <div className="text-sm font-semibold text-zinc-950 dark:text-white mt-0.5 truncate">
                {analysis.detectedLanguage}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.speakers}</div>
              <div className="text-sm font-semibold text-zinc-950 dark:text-white mt-0.5 font-mono-tabular">
                {analysis.speakerCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.mood}</div>
              <div className="text-sm font-semibold text-zinc-950 dark:text-white mt-0.5 truncate" title={analysis.audioMood}>
                {analysis.audioMood}
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">{t.summaryLabel}</div>
            <p
              dir={uiLang === 'fa' ? 'rtl' : 'ltr'}
              className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed"
            >
              {uiLang === 'fa' ? analysis.summaryFa || analysis.summaryEn : analysis.summaryEn || analysis.summaryFa}
            </p>
            {analysis.summaryFa && uiLang === 'en' && (
              <p dir="rtl" className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed mt-2 font-fa">
                {analysis.summaryFa}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Unlimited Custom AI Providers Manager */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-zinc-900 dark:text-zinc-100 shrink-0" />
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
              {t.aiProvidersTitle} ({providers.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="min-h-[40px] px-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.addProviderBtn}
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleSaveProvider}
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] p-3.5 flex flex-col gap-3"
          >
            <div>
              <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                {t.providerPresetLabel}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PROVIDER_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="min-h-[34px] px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs text-zinc-800 dark:text-zinc-200 hover:border-zinc-500 transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  {t.providerNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs text-zinc-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  {t.providerKindLabel}
                </label>
                <select
                  value={kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as Exclude<ProviderKind, 'builtin_gemini'>;
                      setKind(nextKind);
                      setFetchedModels([]);
                      if (nextKind === 'gemini_custom') {
                        setBaseUrl('https://generativelanguage.googleapis.com');
                        setModel('gemini-4-hydrogen');
                      } else if (nextKind === 'anthropic_native') {
                        setBaseUrl('https://api.anthropic.com');
                        setModel('claude-3-7-sonnet-latest');
                      } else if (
                        baseUrl.includes('generativelanguage.googleapis.com') ||
                        baseUrl.includes('api.anthropic.com')
                      ) {
                        setBaseUrl('https://api.openai.com/v1');
                        setModel('gpt-4o-mini');
                      }
                    }}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs text-zinc-950 dark:text-white"
                  >
                    <option value="gemini_custom">{t.kindGeminiCustom}</option>
                    <option value="openai_whisper_chat">{t.kindOpenAIWhisper}</option>
                    <option value="openai_audio_chat">{t.kindOpenAIAudio}</option>
                    <option value="openai_chat_native">{t.kindOpenAIChatNative}</option>
                    <option value="anthropic_native">{t.kindAnthropicNative}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  {t.providerBaseUrlLabel}
                </label>
                <input
                  type="url"
                  required
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-mono-tabular text-zinc-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      {t.providerModelLabel}
                    </label>
                    <button
                      type="button"
                      disabled={isFetchingModels}
                      onClick={() => void handleFetchModels()}
                      className="text-[11px] font-medium text-zinc-900 dark:text-zinc-100 underline underline-offset-2 hover:opacity-75 disabled:opacity-40"
                    >
                      {isFetchingModels ? t.fetchingModels : t.fetchModelsBtn}
                    </button>
                  </div>
                  {fetchedModels.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      {fetchedModels.length > 8 && (
                        <input
                          type="text"
                          value={modelFilter}
                          onChange={(e) => setModelFilter(e.target.value)}
                          placeholder={`${t.filterModelsPlaceholder} (${fetchedModels.length})`}
                          className="w-full min-h-[34px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-[11px] font-mono-tabular text-zinc-950 dark:text-white"
                        />
                      )}
                      <select
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-mono-tabular text-zinc-950 dark:text-white"
                      >
                        {!filteredFetchedModels.includes(model) && model && (
                          <option value={model}>{model}</option>
                        )}
                        {filteredFetchedModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <input
                      type="text"
                      required
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-mono-tabular text-zinc-950 dark:text-white"
                    />
                  )}
                </div>

                {kind === 'openai_whisper_chat' && (
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      {t.providerWhisperModelLabel}
                    </label>
                    <input
                      type="text"
                      value={whisperModel}
                      onChange={(e) => setWhisperModel(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-mono-tabular text-zinc-950 dark:text-white"
                    />
                  </div>
                )}
              </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                {t.providerKeyLabel}
              </label>
              <input
                type="password"
                required
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-... / AIza..."
                className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-mono-tabular text-zinc-950 dark:text-white"
              />
            </div>

            {providerError && <div className="text-xs text-red-600 dark:text-red-400">{providerError}</div>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={savingProvider}
                className="min-h-[40px] px-4 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {savingProvider ? '...' : t.saveProviderBtn}
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-col gap-2">
          {providers.map((p) => {
            const customIdx = customProviders.findIndex((c) => c.id === p.id);
            const testState = testResults[p.id];

            return (
              <div
                key={p.id}
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] p-3 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-zinc-950 dark:text-white truncate">{p.name}</span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="font-mono-tabular text-zinc-500 dark:text-zinc-400 truncate">
                        {p.model}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono-tabular truncate mt-0.5">
                      {p.baseUrl} · {p.maskedKey}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTest(p.id)}
                      className="min-h-[34px] px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition"
                    >
                      {testState === 'loading' ? '...' : t.testProviderBtn}
                    </button>

                    {!p.isBuiltin && (
                      <>
                        <button
                          type="button"
                          disabled={customIdx <= 0}
                          onClick={() => void onMoveProvider(p.id, 'up')}
                          className="min-h-[34px] min-w-[34px] rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center"
                          aria-label="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={customIdx === customProviders.length - 1}
                          onClick={() => void onMoveProvider(p.id, 'down')}
                          className="min-h-[34px] min-w-[34px] rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center"
                          aria-label="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          onChange={(e) => void onToggleProvider(p.id, e.target.checked)}
                          className="w-4 h-4 accent-zinc-950 dark:accent-white ml-1 cursor-pointer"
                          aria-label="Enable provider"
                        />
                        <button
                          type="button"
                          onClick={() => void onDeleteProvider(p.id)}
                          className="min-h-[34px] min-w-[34px] rounded-md text-zinc-400 hover:text-red-500 flex items-center justify-center"
                          aria-label="Remove provider"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {!p.isBuiltin && (
                  <div className="flex items-center gap-2 pt-1 border-t border-zinc-200/80 dark:border-zinc-800/80">
                    {p.availableModels && p.availableModels.length > 0 ? (
                      <select
                        value={p.model}
                        onChange={(e) => void onChangeProviderModel(p.id, e.target.value)}
                        className="flex-1 min-w-0 min-h-[34px] px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-[11px] font-mono-tabular text-zinc-900 dark:text-zinc-100"
                        aria-label={t.providerModelLabel}
                      >
                        {!p.availableModels.includes(p.model) && <option value={p.model}>{p.model}</option>}
                        {p.availableModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="flex-1 min-w-0 text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400 truncate">
                        {p.model}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={refreshingProviderId === p.id}
                      onClick={() => void handleRefreshSavedModels(p.id)}
                      className="min-h-[32px] px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-zinc-500 flex items-center gap-1 shrink-0 transition"
                    >
                      <RefreshCw className={`w-3 h-3 ${refreshingProviderId === p.id ? 'animate-spin' : ''}`} />
                      <span>
                        {t.refreshModelsBtn}
                        {p.availableModels && p.availableModels.length > 0 ? ` (${p.availableModels.length})` : ''}
                      </span>
                    </button>
                  </div>
                )}

                {providerRefreshErrors[p.id] && (
                  <div className="text-[11px] text-red-600 dark:text-red-400">{providerRefreshErrors[p.id]}</div>
                )}

                {testState && testState !== 'loading' && (
                  <div
                    className={`text-[11px] ${
                      testState.ok ? 'text-zinc-900 dark:text-zinc-100 font-medium' : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {testState.message}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
