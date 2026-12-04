import fs from 'node:fs';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { AudioAnalysisResult } from './gemini.ts';
import type { SubtitleSegment, SubtitleStyle, VideoSizeConfig, WatermarkConfig } from './media.ts';
import {
  getCustomProviderById,
  listPublicProviders,
  readCustomProviders,
  updateCustomProvider,
  type ProviderKind,
  type PublicAIProvider,
  type StoredAIProvider,
} from './providers.ts';

export interface RoutedAnalysisResponse extends AudioAnalysisResult {
  usedProviderId: string;
  usedProviderName: string;
  attempts: Array<{ providerName: string; status: 'success' | 'failed'; error?: string }>;
}

export interface DirectorPatchPayload {
  watermark?: Partial<WatermarkConfig>;
  videoSize?: Partial<VideoSizeConfig>;
  style?: Partial<SubtitleStyle>;
  trim?: { trimStart?: number; trimEnd?: number };
  shiftAllSeconds?: number;
  segmentEdits?: Array<{
    index: number;
    persianText?: string;
    originalText?: string;
    startTime?: number;
    endTime?: number;
  }>;
}

export interface DirectorChatResult {
  reply: string;
  patches: DirectorPatchPayload;
  usedProviderId: string;
  usedProviderName: string;
}

function buildToneInstruction(tone: 'natural' | 'formal' | 'concise'): string {
  if (tone === 'formal') {
    return 'Use polite, standard formal Persian (فارسی رسمی و کتابی) suitable for documentaries and educational talks.';
  }
  if (tone === 'concise') {
    return 'Keep Persian subtitles extra concise and punchy (max 2 short lines per cue) for fast-paced clips.';
  }
  return 'Use natural, fluent, contemporary Persian (فارسی روان و محاوره‌ای طبیعی) that sounds authentic to Persian viewers.';
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Provider returned invalid JSON.');
  }
}

function normalizeSegments(
  rawSegments: Array<{
    startTime: number;
    endTime: number;
    speaker?: string;
    originalText?: string;
    persianText?: string;
  }>,
  duration: number
): SubtitleSegment[] {
  return (rawSegments || [])
    .map((seg, index) => {
      const start = Math.max(0, Math.min(duration > 0 ? duration - 0.1 : 99999, Number(seg.startTime) || 0));
      const end = Math.max(start + 0.3, Math.min(duration > 0 ? duration : 99999, Number(seg.endTime) || start + 2));
      return {
        id: `seg-${index + 1}-${Math.round(start * 100)}`,
        startTime: Math.round(start * 100) / 100,
        endTime: Math.round(end * 100) / 100,
        speaker: seg.speaker || 'Speaker 1',
        originalText: (seg.originalText || '').trim(),
        persianText: (seg.persianText || '').trim(),
      };
    })
    .filter((s) => s.persianText.length > 0 || s.originalText.length > 0)
    .sort((a, b) => a.startTime - b.startTime);
}

function normalizeAnthropicMessagesUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/v1/messages') || clean.endsWith('/messages')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/messages`;
  return `${clean}/v1/messages`;
}

function normalizeAnthropicModelsUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/v1')) return `${clean}/models`;
  return `${clean}/v1/models`;
}

function normalizeOpenAIUrl(baseUrl: string, suffix: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/v1')) return `${clean}${suffix}`;
  // Many routers like 9router / Bynara use /v1
  if (/\/v\d+$/.test(clean)) return `${clean}${suffix}`;
  return `${clean}/v1${suffix}`;
}

async function runGeminiWithOAuthBearer(params: {
  oauthToken: string;
  model: string;
  audioPath: string;
  duration: number;
  sourceHint?: string;
  translationTone: 'natural' | 'formal' | 'concise';
}): Promise<AudioAnalysisResult> {
  const { oauthToken, model, audioPath, duration, sourceHint, translationTone } = params;
  const toneInstructions = buildToneInstruction(translationTone);
  const prompt = `Analyze the attached audio track (total duration: ${duration.toFixed(2)} seconds).
${sourceHint ? `Source language hint from user: ${sourceHint}.` : 'Auto-detect the spoken language(s).'}

Tasks:
1. Identify the primary spoken language, approximate speaker count, and audio tone/mood.
2. Provide a 1-2 sentence summary in English (summaryEn) and in Persian (summaryFa).
3. Transcribe every spoken phrase with accurate startTime and endTime in seconds (decimals like 1.25), and translate each phrase into Persian (persianText).
4. ${toneInstructions}
5. Keep subtitle cues well-timed to speech pauses (typically 1.2s to 5.0s each) with proper Persian characters (ی / ک, half-spaces).`;

  const base64Audio = fs.readFileSync(audioPath).toString('base64');
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${oauthToken}`,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { inlineData: { mimeType: 'audio/mp3', data: base64Audio } },
              { text: prompt },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              detectedLanguage: { type: 'STRING' },
              speakerCount: { type: 'INTEGER' },
              audioMood: { type: 'STRING' },
              summaryEn: { type: 'STRING' },
              summaryFa: { type: 'STRING' },
              segments: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    startTime: { type: 'NUMBER' },
                    endTime: { type: 'NUMBER' },
                    speaker: { type: 'STRING' },
                    originalText: { type: 'STRING' },
                    persianText: { type: 'STRING' },
                  },
                  required: ['startTime', 'endTime', 'originalText', 'persianText'],
                },
              },
            },
            required: ['detectedLanguage', 'speakerCount', 'audioMood', 'summaryEn', 'summaryFa', 'segments'],
          },
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google AI OAuth HTTP ${res.status}: ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = extractJsonObject(rawText) as Omit<AudioAnalysisResult, 'segments'> & {
    segments?: SubtitleSegment[];
  };

  return {
    detectedLanguage: parsed.detectedLanguage || 'Unknown',
    speakerCount: Math.max(1, Number(parsed.speakerCount) || 1),
    audioMood: parsed.audioMood || 'Spoken audio',
    summaryEn: parsed.summaryEn || '',
    summaryFa: parsed.summaryFa || '',
    segments: normalizeSegments(parsed.segments || [], duration),
  };
}

async function runGeminiProvider(params: {
  apiKey: string;
  baseUrl?: string;
  model: string;
  audioPath: string;
  duration: number;
  sourceHint?: string;
  translationTone: 'natural' | 'formal' | 'concise';
}): Promise<AudioAnalysisResult> {
  const { apiKey, baseUrl, model, audioPath, duration, sourceHint, translationTone } = params;
  const isOAuthBearer = apiKey.startsWith('ya29.') || apiKey.startsWith('Bearer ');
  const rawToken = apiKey.replace(/^Bearer\s+/i, '').trim();

  const client = new GoogleGenAI({
    apiKey: isOAuthBearer ? 'oauth-token' : rawToken,
    httpOptions: {
      ...(baseUrl && !baseUrl.includes('generativelanguage.googleapis.com') ? { baseUrl } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
        ...(isOAuthBearer ? { Authorization: `Bearer ${rawToken}` } : {}),
      },
    },
  });

  const stat = fs.statSync(audioPath);
  const useFilesApi = stat.size > 15 * 1024 * 1024;
  const toneInstructions = buildToneInstruction(translationTone);

  const prompt = `Analyze the attached audio track (total duration: ${duration.toFixed(2)} seconds).
${sourceHint ? `Source language hint from user: ${sourceHint}.` : 'Auto-detect the spoken language(s).'}

Tasks:
1. Identify the primary spoken language, approximate speaker count, and audio tone/mood.
2. Provide a 1-2 sentence summary in English (summaryEn) and in Persian (summaryFa).
3. Transcribe every spoken phrase with accurate startTime and endTime in seconds (decimals like 1.25), and translate each phrase into Persian (persianText).
4. ${toneInstructions}
5. Keep subtitle cues well-timed to speech pauses (typically 1.2s to 5.0s each) with proper Persian characters (ی / ک, half-spaces).`;

  let uploadedFileName: string | undefined;

  try {
    let mediaPart:
      | { inlineData: { mimeType: string; data: string } }
      | { fileData: { fileUri: string; mimeType: string } };

    if (useFilesApi) {
      const uploaded = await client.files.upload({
        file: audioPath,
        config: { mimeType: 'audio/mp3' },
      });
      uploadedFileName = uploaded.name;
      if (!uploaded.uri) {
        throw new Error('Failed to upload large audio file to Gemini Files API.');
      }
      mediaPart = {
        fileData: {
          fileUri: uploaded.uri,
          mimeType: uploaded.mimeType || 'audio/mp3',
        },
      };
    } else {
      const base64Audio = fs.readFileSync(audioPath).toString('base64');
      mediaPart = {
        inlineData: {
          mimeType: 'audio/mp3',
          data: base64Audio,
        },
      };
    }

    const isGemini3Or4 = model.includes('gemini-3') || model.includes('gemini-4');
    const response = await client.models.generateContent({
      model,
      contents: { parts: [mediaPart, { text: prompt }] },
      config: {
        ...(isGemini3Or4 ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedLanguage: { type: Type.STRING },
            speakerCount: { type: Type.INTEGER },
            audioMood: { type: Type.STRING },
            summaryEn: { type: Type.STRING },
            summaryFa: { type: Type.STRING },
            segments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  startTime: { type: Type.NUMBER },
                  endTime: { type: Type.NUMBER },
                  speaker: { type: Type.STRING },
                  originalText: { type: Type.STRING },
                  persianText: { type: Type.STRING },
                },
                required: ['startTime', 'endTime', 'originalText', 'persianText'],
              },
            },
          },
          required: ['detectedLanguage', 'speakerCount', 'audioMood', 'summaryEn', 'summaryFa', 'segments'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Omit<AudioAnalysisResult, 'segments'> & {
      segments?: SubtitleSegment[];
    };

    return {
      detectedLanguage: parsed.detectedLanguage || 'Unknown',
      speakerCount: Math.max(1, Number(parsed.speakerCount) || 1),
      audioMood: parsed.audioMood || 'Spoken audio',
      summaryEn: parsed.summaryEn || '',
      summaryFa: parsed.summaryFa || '',
      segments: normalizeSegments(parsed.segments || [], duration),
    };
  } finally {
    if (uploadedFileName) {
      try {
        await client.files.delete({ name: uploadedFileName });
      } catch {
        // Ignore cleanup
      }
    }
  }
}

async function runOpenAIWhisperPlusChat(params: {
  provider: StoredAIProvider;
  audioPath: string;
  duration: number;
  sourceHint?: string;
  translationTone: 'natural' | 'formal' | 'concise';
}): Promise<AudioAnalysisResult> {
  const { provider, audioPath, duration, sourceHint, translationTone } = params;
  const whisperModel = provider.whisperModel || 'whisper-1';

  const audioBuffer = fs.readFileSync(audioPath);
  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: 'audio/mpeg' }), 'audio.mp3');
  form.append('model', whisperModel);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'segment');
  if (sourceHint && sourceHint.trim().length <= 3) {
    form.append('language', sourceHint.trim().toLowerCase());
  }

  const sttRes = await fetch(normalizeOpenAIUrl(provider.baseUrl, '/audio/transcriptions'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: form,
  });

  if (!sttRes.ok) {
    const errBody = await sttRes.text();
    throw new Error(`Transcription API error (${sttRes.status}): ${errBody.slice(0, 220)}`);
  }

  const sttData = (await sttRes.json()) as {
    language?: string;
    text?: string;
    segments?: Array<{ start: number; end: number; text: string }>;
  };

  const rawSegments =
    sttData.segments && sttData.segments.length > 0
      ? sttData.segments.map((s) => ({
          startTime: s.start,
          endTime: s.end,
          originalText: (s.text || '').trim(),
        }))
      : sttData.text
        ? [{ startTime: 0, endTime: Math.max(2, duration), originalText: sttData.text.trim() }]
        : [];

  if (rawSegments.length === 0) {
    return {
      detectedLanguage: sttData.language || 'Unknown',
      speakerCount: 1,
      audioMood: 'No speech detected',
      summaryEn: 'No spoken dialogue was detected in the audio.',
      summaryFa: 'گفتاری در فایل صوتی تشخیص داده نشد.',
      segments: [],
    };
  }

  const toneInstructions = buildToneInstruction(translationTone);
  const chatRes = await fetch(normalizeOpenAIUrl(provider.baseUrl, '/chat/completions'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You are an expert Persian (Farsi) audiovisual subtitle translator. ${toneInstructions} Return strictly valid JSON with keys: detectedLanguage, speakerCount, audioMood, summaryEn, summaryFa, segments (array of {startTime, endTime, speaker, originalText, persianText}).`,
        },
        {
          role: 'user',
          content: `Detected language hint: ${sttData.language || sourceHint || 'auto'}. Translate every segment accurately into fluent Persian subtitles preserving startTime and endTime:\n${JSON.stringify(rawSegments)}`,
        },
      ],
    }),
  });

  if (!chatRes.ok) {
    const errBody = await chatRes.text();
    throw new Error(`Translation LLM error (${chatRes.status}): ${errBody.slice(0, 220)}`);
  }

  const chatJson = (await chatRes.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = chatJson.choices?.[0]?.message?.content || '{}';
  const parsed = extractJsonObject(content) as Omit<AudioAnalysisResult, 'segments'> & {
    segments?: SubtitleSegment[];
  };

  return {
    detectedLanguage: parsed.detectedLanguage || sttData.language || 'Unknown',
    speakerCount: Math.max(1, Number(parsed.speakerCount) || 1),
    audioMood: parsed.audioMood || 'Spoken dialogue',
    summaryEn: parsed.summaryEn || '',
    summaryFa: parsed.summaryFa || '',
    segments: normalizeSegments(parsed.segments || [], duration),
  };
}

async function runOpenAIAudioChat(params: {
  provider: StoredAIProvider;
  audioPath: string;
  duration: number;
  sourceHint?: string;
  translationTone: 'natural' | 'formal' | 'concise';
}): Promise<AudioAnalysisResult> {
  const { provider, audioPath, duration, sourceHint, translationTone } = params;
  const base64Audio = fs.readFileSync(audioPath).toString('base64');
  const toneInstructions = buildToneInstruction(translationTone);

  const res = await fetch(normalizeOpenAIUrl(provider.baseUrl, '/chat/completions'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You transcribe audio, analyze tone, and translate into Persian subtitles. ${toneInstructions} Return strictly valid JSON: { "detectedLanguage": string, "speakerCount": number, "audioMood": string, "summaryEn": string, "summaryFa": string, "segments": [{ "startTime": number, "endTime": number, "speaker": string, "originalText": string, "persianText": string }] }.`,
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Analyze this ${duration.toFixed(1)}s audio track${sourceHint ? ` (hint: ${sourceHint})` : ''}, transcribe with timestamps, and translate to Persian subtitles.`,
            },
            {
              type: 'input_audio',
              input_audio: {
                data: base64Audio,
                format: 'mp3',
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`OpenAI Audio API error (${res.status}): ${errBody.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content || '{}';
  const parsed = extractJsonObject(content) as Omit<AudioAnalysisResult, 'segments'> & {
    segments?: SubtitleSegment[];
  };

  return {
    detectedLanguage: parsed.detectedLanguage || 'Unknown',
    speakerCount: Math.max(1, Number(parsed.speakerCount) || 1),
    audioMood: parsed.audioMood || 'Spoken dialogue',
    summaryEn: parsed.summaryEn || '',
    summaryFa: parsed.summaryFa || '',
    segments: normalizeSegments(parsed.segments || [], duration),
  };
}

export async function analyzeWithProviderRouting(params: {
  audioPath: string;
  duration: number;
  sourceHint?: string;
  translationTone: 'natural' | 'formal' | 'concise';
  providerId: string;
  googleOAuthToken?: string;
}): Promise<RoutedAnalysisResponse> {
  const { audioPath, duration, sourceHint, translationTone, providerId, googleOAuthToken } = params;
  const attempts: RoutedAnalysisResponse['attempts'] = [];

  type Candidate =
    | { id: string; name: string; mode: 'builtin' }
    | { id: string; name: string; mode: 'google_oauth' }
    | { id: string; name: string; mode: 'custom'; provider: StoredAIProvider };

  const candidates: Candidate[] = [];

  if (providerId === 'auto') {
    if (googleOAuthToken) {
      candidates.push({ id: 'google-oauth', name: 'Google Account (Native Sign-In)', mode: 'google_oauth' });
    }
    const enabledCustom = readCustomProviders().filter(
      (p) => p.enabled && p.kind !== 'anthropic_native' && p.kind !== 'openai_chat_native'
    );
    for (const p of enabledCustom) {
      candidates.push({ id: p.id, name: p.name, mode: 'custom', provider: p });
    }
    if (process.env.GEMINI_API_KEY) {
      candidates.push({ id: 'builtin-gemini', name: 'Google Gemini (Built-in)', mode: 'builtin' });
    }
  } else if (providerId === 'google-oauth') {
    if (!googleOAuthToken) {
      throw new Error('Please sign in with your Google Account first.');
    }
    candidates.push({ id: 'google-oauth', name: 'Google Account (Native Sign-In)', mode: 'google_oauth' });
  } else if (providerId === 'builtin-gemini') {
    candidates.push({ id: 'builtin-gemini', name: 'Google Gemini (Built-in)', mode: 'builtin' });
  } else {
    const found = getCustomProviderById(providerId);
    if (!found) {
      throw new Error('Selected AI provider was not found.');
    }
    if (found.kind === 'anthropic_native' || found.kind === 'openai_chat_native') {
      throw new Error(
        `${found.name} is a text/chat provider (great for AI Director Chat & Subtitle Editing). Select a Gemini or Whisper+Chat provider for raw audio transcription.`
      );
    }
    candidates.push({ id: found.id, name: found.name, mode: 'custom', provider: found });
  }

  if (candidates.length === 0) {
    throw new Error('No audio-capable AI provider is available. Sign in with Google, add a provider, or configure Gemini.');
  }

  for (const candidate of candidates) {
    try {
      let result: AudioAnalysisResult;

      if (candidate.mode === 'google_oauth') {
        result = await runGeminiWithOAuthBearer({
          oauthToken: googleOAuthToken!,
          model: 'gemini-4-hydrogen',
          audioPath,
          duration,
          sourceHint,
          translationTone,
        });
      } else if (candidate.mode === 'builtin') {
        if (!process.env.GEMINI_API_KEY) {
          throw new Error('Built-in GEMINI_API_KEY is not configured in Settings > Secrets.');
        }
        result = await runGeminiProvider({
          apiKey: process.env.GEMINI_API_KEY,
          model: 'gemini-4-hydrogen',
          audioPath,
          duration,
          sourceHint,
          translationTone,
        });
      } else {
        const p = candidate.provider;
        if (p.kind === 'gemini_custom') {
          result = await runGeminiProvider({
            apiKey: p.apiKey,
            baseUrl: p.baseUrl,
            model: p.model || 'gemini-4-hydrogen',
            audioPath,
            duration,
            sourceHint,
            translationTone,
          });
        } else if (p.kind === 'openai_whisper_chat') {
          result = await runOpenAIWhisperPlusChat({
            provider: p,
            audioPath,
            duration,
            sourceHint,
            translationTone,
          });
        } else {
          result = await runOpenAIAudioChat({
            provider: p,
            audioPath,
            duration,
            sourceHint,
            translationTone,
          });
        }
      }

      attempts.push({ providerName: candidate.name, status: 'success' });
      return {
        ...result,
        usedProviderId: candidate.id,
        usedProviderName: candidate.name,
        attempts,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown provider error';
      attempts.push({ providerName: candidate.name, status: 'failed', error: msg });
      if (providerId !== 'auto') {
        throw new Error(`${candidate.name}: ${msg}`);
      }
    }
  }

  const summary = attempts.map((a) => `${a.providerName}: ${a.error}`).join(' | ');
  throw new Error(`All configured AI providers failed. ${summary}`);
}

export async function testCustomProviderConnection(id: string): Promise<{ ok: boolean; message: string }> {
  const provider = getCustomProviderById(id);
  if (!provider) {
    if (id === 'builtin-gemini') {
      if (!process.env.GEMINI_API_KEY) {
        return { ok: false, message: 'Built-in GEMINI_API_KEY is not set in Settings > Secrets.' };
      }
      const client = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const r = await client.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'Reply with OK.',
        config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
      });
      return { ok: Boolean(r.text), message: 'Built-in Google Gemini connected.' };
    }
    return { ok: false, message: 'Provider not found.' };
  }

  if (provider.kind === 'gemini_custom') {
    const isOAuthBearer = provider.apiKey.startsWith('ya29.') || provider.apiKey.startsWith('Bearer ');
    const rawToken = provider.apiKey.replace(/^Bearer\s+/i, '').trim();
    const client = new GoogleGenAI({
      apiKey: isOAuthBearer ? 'oauth-token' : rawToken,
      httpOptions: {
        ...(provider.baseUrl && !provider.baseUrl.includes('generativelanguage.googleapis.com')
          ? { baseUrl: provider.baseUrl }
          : {}),
        headers: {
          'User-Agent': 'aistudio-build',
          ...(isOAuthBearer ? { Authorization: `Bearer ${rawToken}` } : {}),
        },
      },
    });
    const r = await client.models.generateContent({
      model: provider.model || 'gemini-4-hydrogen',
      contents: 'Reply with OK.',
    });
    return { ok: Boolean(r.text), message: `Connected to ${provider.model || 'Gemini'}.` };
  }

  if (provider.kind === 'anthropic_native') {
    const res = await fetch(normalizeAnthropicMessagesUrl(provider.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': provider.apiKey,
        Authorization: `Bearer ${provider.apiKey}`,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: provider.model || 'claude-3-7-sonnet-latest',
        max_tokens: 16,
        messages: [{ role: 'user', content: 'Say OK' }],
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, message: `Anthropic HTTP ${res.status}: ${text.slice(0, 140)}` };
    }
    return { ok: true, message: `Connected to Anthropic (${provider.model}).` };
  }

  // OpenAI-compatible check (supports 9router, Bynara, OpenAI, Groq, OpenRouter)
  const res = await fetch(normalizeOpenAIUrl(provider.baseUrl, '/chat/completions'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      max_tokens: 8,
      messages: [{ role: 'user', content: 'Say OK' }],
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    return { ok: false, message: `HTTP ${res.status}: ${text.slice(0, 140)}` };
  }
  return { ok: true, message: `Connected to ${provider.model}.` };
}

function extractModelIdsFromPayload(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as {
    data?: Array<{ id?: string; name?: string } | string>;
    models?: Array<{ id?: string; name?: string } | string>;
  };
  const rawList = Array.isArray(payload)
    ? (payload as Array<{ id?: string; name?: string } | string>)
    : Array.isArray(obj.data)
      ? obj.data
      : Array.isArray(obj.models)
        ? obj.models
        : [];

  const ids = rawList
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      return entry?.id || entry?.name || '';
    })
    .map((id) => id.replace(/^models\//, '').trim())
    .filter(Boolean);

  return Array.from(new Set(ids)).slice(0, 300);
}

export async function fetchRemoteModels(params: {
  kind: Exclude<ProviderKind, 'builtin_gemini'>;
  baseUrl: string;
  apiKey: string;
}): Promise<string[]> {
  const { kind, baseUrl, apiKey } = params;
  const cleanUrl = baseUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl || !apiKey.trim()) {
    throw new Error('Base URL and API Key are required to fetch models.');
  }

  if (kind === 'gemini_custom') {
    const target = `${cleanUrl}/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`;
    const res = await fetch(target);
    if (!res.ok) {
      throw new Error(`Gemini models HTTP ${res.status}`);
    }
    const data = await res.json();
    return extractModelIdsFromPayload(data);
  }

  if (kind === 'anthropic_native') {
    const res = await fetch(normalizeAnthropicModelsUrl(cleanUrl), {
      headers: {
        'x-api-key': apiKey.trim(),
        Authorization: `Bearer ${apiKey.trim()}`,
        'anthropic-version': '2023-06-01',
      },
    });
    if (res.ok) {
      const data = await res.json();
      const ids = extractModelIdsFromPayload(data);
      if (ids.length > 0) return ids;
    }
    // Fallback for gateways like 9router/Bynara exposing unified /v1/models
    const fallbackRes = await fetch(normalizeOpenAIUrl(cleanUrl, '/models'), {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
    });
    if (!fallbackRes.ok) {
      throw new Error(`Anthropic models HTTP ${res.status}`);
    }
    return extractModelIdsFromPayload(await fallbackRes.json());
  }

  const res = await fetch(normalizeOpenAIUrl(cleanUrl, '/models'), {
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Models HTTP ${res.status}`);
  }
  const data = await res.json();
  return extractModelIdsFromPayload(data);
}

export async function fetchModelsForSavedProvider(id: string): Promise<{
  models: string[];
  providers: PublicAIProvider[];
}> {
  const saved = getCustomProviderById(id);
  if (!saved) {
    throw new Error('Saved AI provider not found.');
  }
  const models = await fetchRemoteModels({
    kind: saved.kind,
    baseUrl: saved.baseUrl,
    apiKey: saved.apiKey,
  });
  if (models.length > 0) {
    updateCustomProvider(id, { availableModels: models });
  }
  return {
    models,
    providers: listPublicProviders(),
  };
}

// --- AI Video & Logo Director Chat (Supports Google OAuth, Gemini, OpenAI, Anthropic, 9router, Bynara) ---
export async function runDirectorChatWithRouting(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  providerId: string;
  googleOAuthToken?: string;
  stateSnapshot: {
    hasProject: boolean;
    duration: number;
    hasLogo: boolean;
    activeLogoName?: string;
    watermark: WatermarkConfig;
    videoSize: VideoSizeConfig;
    style: SubtitleStyle;
    trimStart: number;
    trimEnd: number;
    segments: Array<{ index: number; startTime: number; endTime: number; persianText: string; originalText: string }>;
  };
}): Promise<DirectorChatResult> {
  const { message, history, providerId, googleOAuthToken, stateSnapshot } = params;

  const systemPrompt = `You are the Social Studio AI Video Director & Layout Assistant.
The user gives instructions in Persian (Farsi) or English to modify their video layout, PNG logo watermark placement/size/opacity, subtitle styling/timing, or video trim cut.
You MUST reply with strictly valid JSON containing exactly two top-level keys:
{
  "reply": "Short helpful confirmation in the same language as the user's message (Persian if they wrote Persian, English if English).",
  "patches": {
    "watermark": {
      "enabled": boolean (optional),
      "platform": "standard" | "instagram_reels" | "tiktok" | "youtube_shorts" | "instagram_feed" | "youtube_landscape" (optional — set when user mentions Instagram Reels, TikTok, YouTube Shorts, etc.),
      "corner": "top-left" | "top" | "top-right" | "left" | "right" | "bottom-left" | "bottom" | "bottom-right" | "custom" (optional — ONLY set when the user explicitly requests one of the 8 directions; omit xRatio/yRatio unless custom fine offset is requested so the app locks exact safe coordinates for that user-selected direction through the end of the video),
      "xRatio": number 0..1 (optional, only specify if overriding corner with custom coordinates),
      "yRatio": number 0..1 (optional, only specify if overriding corner with custom coordinates),
      "sizePct": number 5..45 (optional, width percentage of video frame),
      "opacity": number 0.1..1.0 (optional)
    },
    "videoSize": {
      "aspectRatio": "original" | "9:16" | "16:9" | "1:1" | "4:5" | "custom" (optional),
      "fitMode": "contain" | "cover" | "stretch" (optional),
      "resolution": "source" | "1080" | "720" | "480" (optional),
      "customWidth": number (optional),
      "customHeight": number (optional),
      "rotation": 0 | 90 | 180 | 270 (optional)
    },
    "style": {
      "fontSize": number 18..72 (optional),
      "primaryColor": "#HEX" (optional),
      "outlineColor": "#HEX" (optional),
      "outlineWidth": number 0..6 (optional),
      "backgroundStyle": "none" | "shadow" | "box" (optional),
      "backgroundOpacity": number 0.1..1 (optional),
      "position": "bottom" | "middle" | "top" (optional),
      "marginV": number 10..180 (optional),
      "bold": boolean (optional)
    },
    "trim": { "trimStart": number, "trimEnd": number },
    "shiftAllSeconds": number (optional, shift all subtitle timestamps),
    "segmentEdits": [{ "index": 0, "persianText": string, "startTime": number, "endTime": number }]
  }
}
Only include keys inside "patches" that the user actually asked to change.
Current Studio State:
${JSON.stringify(stateSnapshot)}`;

  const conversationMessages = [
    ...history.slice(-8).map((h) => ({ role: h.role, content: h.text })),
    { role: 'user' as const, content: message },
  ];

  type Candidate =
    | { id: string; name: string; mode: 'builtin' }
    | { id: string; name: string; mode: 'google_oauth' }
    | { id: string; name: string; mode: 'custom'; provider: StoredAIProvider };

  const candidates: Candidate[] = [];
  if (providerId === 'auto') {
    if (googleOAuthToken) {
      candidates.push({ id: 'google-oauth', name: 'Google Account (Native Sign-In)', mode: 'google_oauth' });
    }
    for (const p of readCustomProviders().filter((x) => x.enabled)) {
      candidates.push({ id: p.id, name: p.name, mode: 'custom', provider: p });
    }
    if (process.env.GEMINI_API_KEY) {
      candidates.push({ id: 'builtin-gemini', name: 'Google Gemini (Built-in)', mode: 'builtin' });
    }
  } else if (providerId === 'google-oauth') {
    if (!googleOAuthToken) throw new Error('Please sign in with your Google Account first.');
    candidates.push({ id: 'google-oauth', name: 'Google Account (Native Sign-In)', mode: 'google_oauth' });
  } else if (providerId === 'builtin-gemini') {
    candidates.push({ id: 'builtin-gemini', name: 'Google Gemini (Built-in)', mode: 'builtin' });
  } else {
    const found = getCustomProviderById(providerId);
    if (!found) throw new Error('Selected AI provider not found.');
    candidates.push({ id: found.id, name: found.name, mode: 'custom', provider: found });
  }

  if (candidates.length === 0) {
    throw new Error('No AI provider is configured.');
  }

  const errors: string[] = [];

  for (const candidate of candidates) {
    try {
      let rawText = '';

      if (candidate.mode === 'google_oauth') {
        const transcriptText = conversationMessages
          .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
          .join('\n');

        const oauthRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent('gemini-4-hydrogen')}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${googleOAuthToken!}`,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ parts: [{ text: transcriptText }] }],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          }
        );
        if (!oauthRes.ok) {
          throw new Error(`Google AI OAuth HTTP ${oauthRes.status}: ${(await oauthRes.text()).slice(0, 160)}`);
        }
        const oauthJson = (await oauthRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        rawText = oauthJson.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      } else if (candidate.mode === 'builtin' || (candidate.mode === 'custom' && candidate.provider.kind === 'gemini_custom')) {
        const apiKey = candidate.mode === 'builtin' ? process.env.GEMINI_API_KEY || '' : candidate.provider.apiKey;
        const baseUrl = candidate.mode === 'builtin' ? undefined : candidate.provider.baseUrl;
        const model = candidate.mode === 'builtin' ? 'gemini-4-hydrogen' : candidate.provider.model || 'gemini-4-hydrogen';
        if (!apiKey) throw new Error('Gemini API key missing.');

        const isOAuthBearer = apiKey.startsWith('ya29.') || apiKey.startsWith('Bearer ');
        const rawToken = apiKey.replace(/^Bearer\s+/i, '').trim();

        const client = new GoogleGenAI({
          apiKey: isOAuthBearer ? 'oauth-token' : rawToken,
          httpOptions: {
            ...(baseUrl && !baseUrl.includes('generativelanguage.googleapis.com') ? { baseUrl } : {}),
            headers: {
              'User-Agent': 'aistudio-build',
              ...(isOAuthBearer ? { Authorization: `Bearer ${rawToken}` } : {}),
            },
          },
        });

        const transcriptText = conversationMessages
          .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
          .join('\n');

        const isGemini3Or4 = model.includes('gemini-3') || model.includes('gemini-4');
        const response = await client.models.generateContent({
          model,
          contents: transcriptText,
          config: {
            systemInstruction: systemPrompt,
            ...(isGemini3Or4 ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
          },
        });
        rawText = response.text || '{}';
      } else if (candidate.provider.kind === 'anthropic_native') {
        const p = candidate.provider;
        const res = await fetch(normalizeAnthropicMessagesUrl(p.baseUrl), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': p.apiKey,
            Authorization: `Bearer ${p.apiKey}`,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: p.model || 'claude-3-7-sonnet-latest',
            max_tokens: 1200,
            system: systemPrompt,
            messages: conversationMessages,
          }),
        });
        if (!res.ok) {
          throw new Error(`Anthropic HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
        }
        const json = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
        rawText = json.content?.find((c) => c.type === 'text')?.text || '{}';
      } else {
        const p = candidate.provider;
        const res = await fetch(normalizeOpenAIUrl(p.baseUrl, '/chat/completions'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${p.apiKey}`,
          },
          body: JSON.stringify({
            model: p.model || 'gpt-4o-mini',
            response_format: { type: 'json_object' },
            messages: [{ role: 'system', content: systemPrompt }, ...conversationMessages],
          }),
        });
        if (!res.ok) {
          throw new Error(`OpenAI HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
        }
        const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        rawText = json.choices?.[0]?.message?.content || '{}';
      }

      const parsed = extractJsonObject(rawText);
      const reply =
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : 'Changes applied to your studio timeline.';
      const patches = (parsed.patches && typeof parsed.patches === 'object' ? parsed.patches : {}) as DirectorPatchPayload;

      return {
        reply,
        patches,
        usedProviderId: candidate.id,
        usedProviderName: candidate.name,
      };
    } catch (err) {
      errors.push(`${candidate.name}: ${err instanceof Error ? err.message : 'Failed'}`);
      if (providerId !== 'auto') throw new Error(errors[0]);
    }
  }

  throw new Error(errors.join(' | '));
}
