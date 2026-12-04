import fs from 'node:fs';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { SubtitleSegment } from './media.ts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export interface AudioAnalysisResult {
  detectedLanguage: string;
  speakerCount: number;
  audioMood: string;
  summaryEn: string;
  summaryFa: string;
  segments: SubtitleSegment[];
}

export async function analyzeAndTranslateAudio(params: {
  audioPath: string;
  duration: number;
  sourceHint?: string;
  translationTone?: 'natural' | 'formal' | 'concise';
}): Promise<AudioAnalysisResult> {
  const { audioPath, duration, sourceHint, translationTone = 'natural' } = params;

  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured. Please verify your API key in Settings > Secrets.');
  }

  const stat = fs.statSync(audioPath);
  const useFilesApi = stat.size > 15 * 1024 * 1024;

  const toneInstructions =
    translationTone === 'formal'
      ? 'Use polite, standard formal Persian (فارسی رسمی و کتابی) suitable for documentaries and educational talks.'
      : translationTone === 'concise'
        ? 'Keep Persian subtitles extra concise and punchy (max 2 short lines per cue) for fast-paced reels and social clips.'
        : 'Use natural, fluent, contemporary Persian (فارسی روان و محاوره‌ای طبیعی) that sounds authentic to Iranian viewers while remaining easy to read.';

  const prompt = `Analyze the attached audio track (total duration: ${duration.toFixed(2)} seconds).
${sourceHint ? `Source language hint from user: ${sourceHint}.` : 'Auto-detect the spoken language(s).'}

Tasks:
1. Identify the primary spoken language, approximate speaker count, and audio tone/mood.
2. Provide a 1-2 sentence summary in English (summaryEn) and in Persian (summaryFa).
3. Transcribe every spoken phrase with accurate startTime and endTime in seconds (decimals like 1.25), and translate each phrase into Persian (persianText).
4. ${toneInstructions}
5. Keep subtitle cues well-timed to speech pauses (typically 1.2s to 5.0s each) so they read comfortably on mobile screens. Use proper Persian characters (ی / ک, half-spaces / نیم‌فاصله where appropriate). If there is no speech in the audio, return an empty segments array and note that in the summary.`;

  let uploadedFileName: string | undefined;

  try {
    let mediaPart:
      | { inlineData: { mimeType: string; data: string } }
      | { fileData: { fileUri: string; mimeType: string } };

    if (useFilesApi) {
      const uploaded = await ai.files.upload({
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

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [mediaPart, { text: prompt }],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedLanguage: {
              type: Type.STRING,
              description: 'Primary spoken language detected in the audio.',
            },
            speakerCount: {
              type: Type.INTEGER,
              description: 'Estimated number of distinct speakers.',
            },
            audioMood: {
              type: Type.STRING,
              description: 'Brief description of pacing, clarity, and vocal tone.',
            },
            summaryEn: {
              type: Type.STRING,
              description: 'Concise 1-2 sentence summary of the audio in English.',
            },
            summaryFa: {
              type: Type.STRING,
              description: 'Concise 1-2 sentence summary of the audio in Persian.',
            },
            segments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  startTime: {
                    type: Type.NUMBER,
                    description: 'Start timestamp in seconds.',
                  },
                  endTime: {
                    type: Type.NUMBER,
                    description: 'End timestamp in seconds.',
                  },
                  speaker: {
                    type: Type.STRING,
                    description: 'Speaker label such as Speaker 1.',
                  },
                  originalText: {
                    type: Type.STRING,
                    description: 'Original transcribed speech.',
                  },
                  persianText: {
                    type: Type.STRING,
                    description: 'Natural Persian (Farsi) subtitle translation.',
                  },
                },
                required: ['startTime', 'endTime', 'originalText', 'persianText'],
              },
            },
          },
          required: ['detectedLanguage', 'speakerCount', 'audioMood', 'summaryEn', 'summaryFa', 'segments'],
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as Omit<AudioAnalysisResult, 'segments'> & {
      segments?: Array<{
        startTime: number;
        endTime: number;
        speaker?: string;
        originalText: string;
        persianText: string;
      }>;
    };

    const normalizedSegments: SubtitleSegment[] = (parsed.segments || [])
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

    return {
      detectedLanguage: parsed.detectedLanguage || 'Unknown',
      speakerCount: Math.max(1, Number(parsed.speakerCount) || 1),
      audioMood: parsed.audioMood || 'Spoken audio',
      summaryEn: parsed.summaryEn || '',
      summaryFa: parsed.summaryFa || '',
      segments: normalizedSegments,
    };
  } finally {
    if (uploadedFileName) {
      try {
        await ai.files.delete({ name: uploadedFileName });
      } catch {
        // Ignore cleanup failures
      }
    }
  }
}
