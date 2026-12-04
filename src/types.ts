export type UILanguage = 'en' | 'fa';
export type StudioTab = 'media' | 'frame' | 'audio' | 'subtitles' | 'chat' | 'export';

export interface VideoMetadata {
  filename: string;
  duration: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec: string | null;
  hasAudio: boolean;
  fileSize: number;
}

export interface SubtitleSegment {
  id: string;
  startTime: number;
  endTime: number;
  speaker?: string;
  originalText: string;
  persianText: string;
}

export type ProviderKind =
  | 'builtin_gemini'
  | 'gemini_custom'
  | 'openai_whisper_chat'
  | 'openai_audio_chat'
  | 'openai_chat_native'
  | 'anthropic_native';

export interface AIProvider {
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

export interface AudioAnalysis {
  detectedLanguage: string;
  speakerCount: number;
  audioMood: string;
  summaryEn: string;
  summaryFa: string;
  usedProviderId?: string;
  usedProviderName?: string;
}

export interface CustomFont {
  id: string;
  name: string;
  family: string;
  originalFormat: string;
  isCustom: boolean;
  fileUrl: string;
}

export interface SubtitleStyle {
  fontId: string;
  fontSize: number;
  primaryColor: string;
  outlineColor: string;
  outlineWidth: number;
  backgroundStyle: 'none' | 'shadow' | 'box';
  backgroundOpacity: number;
  position: 'bottom' | 'middle' | 'top';
  marginV: number;
  bold: boolean;
}

export interface VideoSizeConfig {
  aspectRatio: 'original' | '9:16' | '16:9' | '1:1' | '4:5' | 'custom';
  fitMode: 'contain' | 'cover' | 'stretch';
  resolution: 'source' | '1080' | '720' | '480';
  customWidth: number;
  customHeight: number;
  rotation: 0 | 90 | 180 | 270;
}

export interface LogoAsset {
  id: string;
  name: string;
  width: number;
  height: number;
  fileUrl: string;
}

export type WatermarkCorner =
  | 'top-left'
  | 'top'
  | 'top-right'
  | 'left'
  | 'right'
  | 'bottom-left'
  | 'bottom'
  | 'bottom-right';
export type WatermarkPlatform =
  | 'standard'
  | 'instagram_reels'
  | 'tiktok'
  | 'youtube_shorts'
  | 'instagram_feed'
  | 'youtube_landscape';

export interface WatermarkConfig {
  enabled: boolean;
  logoId: string | null;
  corner: WatermarkCorner | 'custom';
  platform?: WatermarkPlatform;
  showSafeGuide?: boolean;
  sizePct: number;
  opacity: number;
  xRatio: number;
  yRatio: number;
}

export interface ProjectData {
  projectId: string;
  metadata: VideoMetadata;
  videoUrl: string;
  audioUrl: string | null;
  waveform: number[];
}

export interface ExportStatusResponse {
  jobId: string;
  status: 'processing' | 'done' | 'error';
  progress: number;
  error?: string;
  filename?: string;
  downloadUrl?: string;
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

export interface DirectorChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  providerName?: string;
  appliedSummary?: string[];
}

export interface UpdateCheckResult {
  status: 'up_to_date' | 'update_available' | 'repo_not_published';
  currentVersion: string;
  latestVersion: string | null;
  localCommit: string | null;
  remoteCommit: string | null;
  releaseTitle?: string;
  releaseNotes?: string;
  releaseUrl: string;
  publishedAt?: string;
  canAutoApplyGit: boolean;
  checkedAt: string;
  autoCheckEnabled: boolean;
}
