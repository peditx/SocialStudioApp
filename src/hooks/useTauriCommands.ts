import { useCallback, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import type {
  ProjectData,
  SubtitleSegment,
  AudioAnalysis,
  AIProvider,
  CustomFont,
  LogoAsset,
  ExportStatusResponse,
  DirectorChatMessage,
  DirectorChatResult,
  StateSnapshot,
  VideoSizeConfig,
  SubtitleStyle,
  WatermarkConfig,
} from '../types';

// ──────────────────────────────────────────────
// Project Commands
// ──────────────────────────────────────────────

export function useCreateProject() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = useCallback(async (videoPath: string, originalFilename: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await invoke<ProjectData>('create_project', {
        video_path: videoPath,
        original_filename: originalFilename,
      });
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to create project';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  return { create, loading, error };
}

export function useListProjects() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      return await invoke<ProjectData[]>('list_projects');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to list projects';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  return { list, loading, error };
}

export function useDeleteProject() {
  const [loading, setLoading] = useState(false);

  const deleteProject = useCallback(async (projectId: string) => {
    setLoading(true);
    try {
      await invoke('delete_project', { project_id: projectId });
    } finally {
      setLoading(false);
    }
  }, []);

  return { deleteProject, loading };
}

export function useProjectVideoUrl() {
  const getUrl = useCallback(async (projectId: string) => {
    return invoke<string>('get_project_video_url', { project_id: projectId });
  }, []);

  return { getUrl };
}

export function useProjectAudioUrl() {
  const getUrl = useCallback(async (projectId: string) => {
    return invoke<string | null>('get_project_audio_url', { project_id: projectId });
  }, []);

  return { getUrl };
}

export function useProjectWaveform() {
  const getWaveform = useCallback(async (projectId: string) => {
    return invoke<number[]>('get_project_waveform', { project_id: projectId });
  }, []);

  return { getWaveform };
}

// ──────────────────────────────────────────────
// AI Provider Commands
// ──────────────────────────────────────────────

export function useProviders() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      return await invoke<AIProvider[]>('list_providers');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to list providers';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  const add = useCallback(async (request: {
    name: string;
    kind: string;
    base_url?: string;
    model?: string;
    whisper_model?: string;
    available_models?: string[];
    api_key: string;
  }) => {
    setError(null);
    try {
      return await invoke<AIProvider>('add_provider', { request });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to add provider';
      setError(msg);
      throw e;
    }
  }, []);

  const update = useCallback(async (id: string, request: {
    model?: string;
    enabled?: boolean;
    base_url?: string;
    api_key?: string;
  }) => {
    setError(null);
    try {
      return await invoke<AIProvider>('update_provider', { id, request });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to update provider';
      setError(msg);
      throw e;
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    setError(null);
    try {
      return await invoke<AIProvider[]>('delete_provider', { id });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to delete provider';
      setError(msg);
      throw e;
    }
  }, []);

  const move = useCallback(async (id: string, direction: 'up' | 'down') => {
    try {
      return await invoke<AIProvider[]>('move_provider', { id, direction });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to move provider';
      setError(msg);
      throw e;
    }
  }, []);

  const test = useCallback(async (id: string) => {
    try {
      return await invoke<{ ok: boolean; message: string }>('test_provider', { id });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to test provider';
      setError(msg);
      throw e;
    }
  }, []);

  const fetchModels = useCallback(async (kind: string, baseUrl: string, apiKey: string) => {
    try {
      return await invoke<string[]>('fetch_provider_models', { kind, base_url: baseUrl, api_key: apiKey });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to fetch models';
      setError(msg);
      throw e;
    }
  }, []);

  const refreshModels = useCallback(async (id: string) => {
    try {
      return await invoke<AIProvider>('refresh_provider_models', { id });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to refresh models';
      setError(msg);
      throw e;
    }
  }, []);

  return { list, add, update, remove, move, test, fetchModels, refreshModels, loading, error };
}

// ──────────────────────────────────────────────
// Audio Analysis
// ──────────────────────────────────────────────

export function useAnalyzeAudio() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analyze = useCallback(async (request: {
    project_id: string;
    source_hint?: string;
    translation_tone?: string;
    provider_id?: string;
  }) => {
    setLoading(true);
    setError(null);
    try {
      return await invoke<AudioAnalysis>('analyze_audio', { request });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to analyze audio';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  return { analyze, loading, error };
}

// ──────────────────────────────────────────────
// Director Chat
// ──────────────────────────────────────────────

export function useDirectorChat() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chat = useCallback(async (request: {
    message: string;
    history: DirectorChatMessage[];
    provider_id?: string;
    state_snapshot: StateSnapshot;
  }) => {
    setLoading(true);
    setError(null);
    try {
      return await invoke<DirectorChatResult>('run_director_chat', { request });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to run director chat';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  return { chat, loading, error };
}

// ──────────────────────────────────────────────
// Font Commands
// ──────────────────────────────────────────────

export function useFonts() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      return await invoke<CustomFont[]>('list_fonts');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to list fonts';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  const upload = useCallback(async (file: File, name?: string) => {
    setError(null);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const data = Array.from(new Uint8Array(arrayBuffer));
      return await invoke<CustomFont>('upload_font', {
        request: { name, data, filename: file.name },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to upload font';
      setError(msg);
      throw e;
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    setError(null);
    try {
      await invoke('delete_font', { id });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to delete font';
      setError(msg);
      throw e;
    }
  }, []);

  return { list, upload, remove, loading, error };
}

// ──────────────────────────────────────────────
// Logo Commands
// ──────────────────────────────────────────────

export function useLogos() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      return await invoke<LogoAsset[]>('list_logos');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to list logos';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  const upload = useCallback(async (file: File) => {
    setError(null);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const data = Array.from(new Uint8Array(arrayBuffer));
      return await invoke<LogoAsset>('upload_logo', {
        request: { data, filename: file.name },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to upload logo';
      setError(msg);
      throw e;
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    setError(null);
    try {
      await invoke('delete_logo', { id });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to delete logo';
      setError(msg);
      throw e;
    }
  }, []);

  return { list, upload, remove, loading, error };
}

// ──────────────────────────────────────────────
// Export Commands
// ──────────────────────────────────────────────

export function useExport() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async (request: {
    project_id: string;
    format: string;
    segments: SubtitleSegment[];
    style: SubtitleStyle;
    video_size: VideoSizeConfig;
    watermark: WatermarkConfig;
    trim_start: number;
    trim_end: number;
  }) => {
    setLoading(true);
    setError(null);
    try {
      return await invoke<ExportStatusResponse>('start_export', { request });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to start export';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  const getStatus = useCallback(async (jobId: string) => {
    try {
      return await invoke<ExportStatusResponse>('get_export_status', { job_id: jobId });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to get export status';
      setError(msg);
      throw e;
    }
  }, []);

  const download = useCallback(async (jobId: string) => {
    try {
      return await invoke<Response>('download_export', { job_id: jobId });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to download export';
      setError(msg);
      throw e;
    }
  }, []);

  return { start, getStatus, download, loading, error };
}

export function useSubtitleExport() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exportFile = useCallback(async (request: {
    project_id: string;
    format: string;
    segments: SubtitleSegment[];
    style: SubtitleStyle;
    video_size: VideoSizeConfig;
    trim_start: number;
    trim_end: number;
  }) => {
    setLoading(true);
    setError(null);
    try {
      return await invoke<Response>('export_subtitle_file', { request });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to export subtitle';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  return { exportFile, loading, error };
}

// ──────────────────────────────────────────────
// Settings Commands
// ──────────────────────────────────────────────

export function useSettings() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const get = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      return await invoke<{
        providers: AIProvider[];
        fonts: CustomFont[];
        logos: LogoAsset[];
        default_style: SubtitleStyle;
        default_video_size: VideoSizeConfig;
        default_watermark: WatermarkConfig;
        auto_check_updates: boolean;
      }>('get_settings');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to get settings';
      setError(msg);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(async (settings: any) => {
    setError(null);
    try {
      await invoke('save_settings', { settings });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to save settings';
      setError(msg);
      throw e;
    }
  }, []);

  return { get, save, loading, error };
}

export function useDefaultStyle() {
  const [loading, setLoading] = useState(false);

  const get = useCallback(async () => {
    setLoading(true);
    try {
      return await invoke<SubtitleStyle>('get_default_style');
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(async (style: SubtitleStyle) => {
    await invoke('save_default_style', { style });
  }, []);

  return { get, save, loading };
}

export function useDefaultVideoSize() {
  const [loading, setLoading] = useState(false);

  const get = useCallback(async () => {
    setLoading(true);
    try {
      return await invoke<VideoSizeConfig>('get_default_video_size');
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(async (videoSize: VideoSizeConfig) => {
    await invoke('save_default_video_size', { video_size: videoSize });
  }, []);

  return { get, save, loading };
}

export function useDefaultWatermark() {
  const [loading, setLoading] = useState(false);

  const get = useCallback(async () => {
    setLoading(true);
    try {
      return await invoke<WatermarkConfig>('get_default_watermark');
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(async (watermark: WatermarkConfig) => {
    await invoke('save_default_watermark', { watermark });
  }, []);

  return { get, save, loading };
}

export function useAutoCheckUpdates() {
  const [loading, setLoading] = useState(false);

  const get = useCallback(async () => {
    setLoading(true);
    try {
      return await invoke<boolean>('get_auto_check_updates');
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(async (enabled: boolean) => {
    await invoke('save_auto_check_updates', { enabled });
  }, []);

  return { get, save, loading };
}

// ──────────────────────────────────────────────
// Event Listeners
// ──────────────────────────────────────────────

export function useExportProgress() {
  const [progress, setProgress] = useState(0);
  const [unlisten, setUnlisten] = useState<UnlistenFn | null>(null);

  const startListening = useCallback(async () => {
    const fn = await listen<number>('export-progress', (event) => {
      setProgress(event.payload);
    });
    setUnlisten(fn);
  }, []);

  const stopListening = useCallback(() => {
    if (unlisten) {
      unlisten();
      setUnlisten(null);
    }
  }, [unlisten]);

  return { progress, startListening, stopListening };
}

export function useChatChunks() {
  const [chunks, setChunks] = useState<string[]>([]);
  const [unlisten, setUnlisten] = useState<UnlistenFn | null>(null);

  const startListening = useCallback(async () => {
    const fn = await listen<string>('chat-chunk', (event) => {
      setChunks(prev => [...prev, event.payload]);
    });
    setUnlisten(fn);
  }, []);

  const stopListening = useCallback(() => {
    if (unlisten) {
      unlisten();
      setUnlisten(null);
    }
  }, [unlisten]);

  const clear = useCallback(() => setChunks([]), []);

  return { chunks, startListening, stopListening, clear };
}