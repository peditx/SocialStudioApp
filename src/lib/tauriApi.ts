import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import type {
  VideoMetadata,
  SubtitleSegment,
  AIProvider,
  AudioAnalysis,
  CustomFont,
  LogoAsset,
  WatermarkConfig,
  VideoSizeConfig,
  SubtitleStyle,
  ProjectData,
  ExportStatusResponse,
  DirectorPatchPayload,
  DirectorChatMessage,
  DirectorChatResult,
  StateSnapshot,
  DeviceInfo,
  PermissionStatus,
  Settings,
} from '../types';

// ──────────────────────────────────────────────
// Type Definitions for Requests
// ──────────────────────────────────────────────

interface CreateProjectRequest {
  video_path: string;
  original_filename: string;
}

interface AnalyzeRequest {
  project_id: string;
  source_hint?: string;
  translation_tone?: string;
  provider_id?: string;
}

interface DirectorChatRequest {
  message: string;
  history: DirectorChatMessage[];
  provider_id?: string;
  state_snapshot: StateSnapshot;
}

interface ExportRequest {
  project_id: string;
  format: string;
  segments: SubtitleSegment[];
  style: SubtitleStyle;
  video_size: VideoSizeConfig;
  watermark: WatermarkConfig;
  trim_start: number;
  trim_end: number;
}

interface SubtitleExportRequest {
  project_id: string;
  format: string;
  segments: SubtitleSegment[];
  style: SubtitleStyle;
  video_size: VideoSizeConfig;
  trim_start: number;
  trim_end: number;
}

interface AddProviderRequest {
  name: string;
  kind: string;
  base_url?: string;
  model?: string;
  whisper_model?: string;
  available_models?: string[];
  api_key: string;
}

interface UpdateProviderRequest {
  model?: string;
  enabled?: boolean;
  base_url?: string;
  api_key?: string;
}

interface UploadFontRequest {
  name?: string;
  data: number[];
  filename: string;
}

interface UploadLogoRequest {
  data: number[];
  filename: string;
}

// ──────────────────────────────────────────────
// Core API Functions
// ──────────────────────────────────────────────

// Device & Permissions
export async function getDeviceInfo(): Promise<DeviceInfo> {
  return invoke('get_device_info');
}

export async function checkPermission(permission: string): Promise<PermissionStatus> {
  return invoke('check_permission', { permission });
}

export async function requestPermission(permission: string): Promise<PermissionStatus> {
  return invoke('request_permission', { permission });
}

export async function hapticFeedback(style: string): Promise<void> {
  return invoke('haptic_feedback', { style });
}

export async function authenticateBiometric(reason: string): Promise<boolean> {
  return invoke('authenticate_biometric', { reason });
}

// Project Management
export async function createProject(videoPath: string, originalFilename: string): Promise<ProjectData> {
  return invoke('create_project', { video_path: videoPath, original_filename: originalFilename });
}

export async function listProjects(): Promise<ProjectData[]> {
  return invoke('list_projects');
}

export async function getProject(projectId: string): Promise<ProjectData | null> {
  return invoke('get_project', { project_id: projectId });
}

export async function deleteProject(projectId: string): Promise<void> {
  return invoke('delete_project', { project_id: projectId });
}

export async function getProjectVideoUrl(projectId: string): Promise<string> {
  return invoke('get_project_video_url', { project_id: projectId });
}

export async function getProjectAudioUrl(projectId: string): Promise<string | null> {
  return invoke('get_project_audio_url', { project_id: projectId });
}

export async function getProjectWaveform(projectId: string): Promise<number[]> {
  return invoke('get_project_waveform', { project_id: projectId });
}

// Video Processing
export async function probeVideo(path: string): Promise<VideoMetadata> {
  return invoke('probe_video', { path });
}

export async function extractAudioAndWaveform(
  sourcePath: string,
  projectDir: string,
  hasAudio: boolean
): Promise<[string | null, string | null, number[]]> {
  return invoke('extract_audio_and_waveform', {
    source_path: sourcePath,
    project_dir: projectDir,
    has_audio: hasAudio,
  });
}

// AI Providers
export async function listProviders(): Promise<AIProvider[]> {
  return invoke('list_providers');
}

export async function addProvider(request: AddProviderRequest): Promise<AIProvider> {
  return invoke('add_provider', { request });
}

export async function updateProvider(id: string, request: UpdateProviderRequest): Promise<AIProvider> {
  return invoke('update_provider', { id, request });
}

export async function deleteProvider(id: string): Promise<AIProvider[]> {
  return invoke('delete_provider', { id });
}

export async function moveProvider(id: string, direction: 'up' | 'down'): Promise<AIProvider[]> {
  return invoke('move_provider', { id, direction });
}

export async function testProvider(id: string): Promise<{ ok: boolean; message: string }> {
  return invoke('test_provider', { id });
}

export async function fetchProviderModels(
  kind: string,
  baseUrl: string,
  apiKey: string
): Promise<string[]> {
  return invoke('fetch_provider_models', { kind, base_url: baseUrl, api_key: apiKey });
}

export async function refreshProviderModels(id: string): Promise<AIProvider> {
  return invoke('refresh_provider_models', { id });
}

// AI Analysis
export async function analyzeAudio(request: AnalyzeRequest): Promise<AudioAnalysis> {
  return invoke('analyze_audio', { request });
}

export async function runDirectorChat(request: DirectorChatRequest): Promise<DirectorChatResult> {
  return invoke('run_director_chat', { request });
}

// Fonts
export async function listFonts(): Promise<CustomFont[]> {
  return invoke('list_fonts');
}

export async function uploadFont(request: UploadFontRequest): Promise<CustomFont> {
  return invoke('upload_font', { request });
}

export async function deleteFont(id: string): Promise<void> {
  return invoke('delete_font', { id });
}

export async function getFontFile(id: string): Promise<Response> {
  return invoke('get_font_file', { id });
}

// Logos
export async function listLogos(): Promise<LogoAsset[]> {
  return invoke('list_logos');
}

export async function uploadLogo(request: UploadLogoRequest): Promise<LogoAsset> {
  return invoke('upload_logo', { request });
}

export async function deleteLogo(id: string): Promise<void> {
  return invoke('delete_logo', { id });
}

export async function getLogoFile(id: string): Promise<Response> {
  return invoke('get_logo_file', { id });
}

// Export
export async function startExport(request: ExportRequest): Promise<ExportStatusResponse> {
  return invoke('start_export', { request });
}

export async function getExportStatus(jobId: string): Promise<ExportStatusResponse> {
  return invoke('get_export_status', { job_id: jobId });
}

export async function downloadExport(jobId: string): Promise<Response> {
  return invoke('download_export', { job_id: jobId });
}

// Subtitle Export
export async function exportSubtitleFile(request: SubtitleExportRequest): Promise<Response> {
  return invoke('export_subtitle_file', { request });
}

// Settings
export async function getSettings(): Promise<Settings> {
  return invoke('get_settings');
}

export async function saveSettings(settings: Settings): Promise<void> {
  return invoke('save_settings', { settings });
}

export async function getDefaultStyle(): Promise<SubtitleStyle> {
  return invoke('get_default_style');
}

export async function saveDefaultStyle(style: SubtitleStyle): Promise<void> {
  return invoke('save_default_style', { style });
}

export async function getDefaultVideoSize(): Promise<VideoSizeConfig> {
  return invoke('get_default_video_size');
}

export async function saveDefaultVideoSize(videoSize: VideoSizeConfig): Promise<void> {
  return invoke('save_default_video_size', { video_size: videoSize });
}

export async function getDefaultWatermark(): Promise<WatermarkConfig> {
  return invoke('get_default_watermark');
}

export async function saveDefaultWatermark(watermark: WatermarkConfig): Promise<void> {
  return invoke('save_default_watermark', { watermark });
}

export async function getAutoCheckUpdates(): Promise<boolean> {
  return invoke('get_auto_check_updates');
}

export async function saveAutoCheckUpdates(enabled: boolean): Promise<void> {
  return invoke('save_auto_check_updates', { enabled });
}

// ──────────────────────────────────────────────
// Event Listeners (for real-time updates)
// ──────────────────────────────────────────────

export async function listenExportProgress(
  callback: (progress: number) => void
): Promise<UnlistenFn> {
  return listen<number>('export-progress', (event) => callback(event.payload));
}

export async function listenChatChunk(
  callback: (chunk: string) => void
): Promise<UnlistenFn> {
  return listen<string>('chat-chunk', (event) => callback(event.payload));
}

// ──────────────────────────────────────────────
// Helper: Convert File to ArrayBuffer
// ──────────────────────────────────────────────

export async function fileToArrayBuffer(file: File): Promise<number[]> {
  const buffer = await file.arrayBuffer();
  return Array.from(new Uint8Array(buffer));
}