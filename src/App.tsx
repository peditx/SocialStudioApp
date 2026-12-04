import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Download,
  Film,
  FolderOpen,
  Languages,
  Loader2,
  Maximize2,
  MessageSquareText,
  Moon,
  Sliders,
  Subtitles,
  Sun,
  Upload,
} from 'lucide-react';
import { AboutModal } from './components/AboutModal';
import { AIDirectorChatPanel } from './components/AIDirectorChatPanel';
import { AudioAnalysisPanel } from './components/AudioAnalysisPanel';
import { FontAndExportPanel } from './components/FontAndExportPanel';
import { SocialStudioLogo } from './components/SocialStudioLogo';
import { SubtitleEditor } from './components/SubtitleEditor';
import { computeTargetDimensions, VideoFramePanel } from './components/VideoFramePanel';
import { VideoTimeline } from './components/VideoTimeline';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import { usePlatform, usePermissions } from './hooks/usePlatform';
import {
  useCreateProject,
  useListProjects,
  useDeleteProject,
  useProjectVideoUrl,
  useProjectAudioUrl,
  useProjectWaveform,
  useProviders,
  useAnalyzeAudio,
  useDirectorChat,
  useFonts,
  useLogos,
  useExport,
  useSubtitleExport,
  useDefaultStyle,
  useDefaultVideoSize,
  useDefaultWatermark,
  useSettings,
  useAutoCheckUpdates,
} from './hooks/useTauriCommands';
import { translations } from './i18n';
import { getCornerSafeCoords, inferPlatformFromFrame } from './lib/watermarkSafeZones';
import type {
  AIProvider,
  AudioAnalysis,
  CustomFont,
  DirectorChatMessage,
  DirectorPatchPayload,
  ExportStatusResponse,
  LogoAsset,
  ProjectData,
  ProviderKind,
  StudioTab,
  SubtitleSegment,
  SubtitleStyle,
  UILanguage,
  UpdateCheckResult,
  VideoSizeConfig,
  WatermarkConfig,
  WatermarkCorner,
} from './types';

export default function App() {
  const [uiLang, setUiLang] = useState<UILanguage>('en');
  const [isDark, setIsDark] = useState(true);
  const [activeTab, setActiveTab] = useState<StudioTab>('audio');

  const [project, setProject] = useState<ProjectData | null>(null);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [loopTrimRange, setLoopTrimRange] = useState(false);

  const [videoSize, setVideoSize] = useState<VideoSizeConfig>({
    aspectRatio: 'original',
    fitMode: 'contain',
    resolution: 'source',
    customWidth: 1080,
    customHeight: 1920,
    rotation: 0,
  });

  const [segments, setSegments] = useState<SubtitleSegment[]>([]);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<AudioAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [sourceHint, setSourceHint] = useState('');
  const [translationTone, setTranslationTone] = useState<'natural' | 'formal' | 'concise'>('natural');

  const [selectedProviderId, setSelectedProviderId] = useState<string>('auto');

  const [googleUser, setGoogleUser] = useState<any>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);

  const [fontFamilyMap, setFontFamilyMap] = useState<Record<string, string>>({});
  const [watermark, setWatermark] = useState<WatermarkConfig>({
    enabled: true,
    logoId: null,
    corner: 'top-right',
    platform: 'standard',
    showSafeGuide: true,
    sizePct: 16,
    opacity: 0.9,
    xRatio: 0.96,
    yRatio: 0.04,
  });

  const [style, setStyle] = useState<SubtitleStyle>({
    fontId: 'builtin-noto-sans-arabic',
    fontSize: 38,
    primaryColor: '#FFFFFF',
    outlineColor: '#000000',
    outlineWidth: 2,
    backgroundStyle: 'shadow',
    backgroundOpacity: 0.65,
    position: 'bottom',
    marginV: 42,
    bold: true,
  });

  const [exportFormat, setExportFormat] = useState<'mp4' | 'mkv'>('mp4');
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<ExportStatusResponse | null>(null);

  const [chatMessages, setChatMessages] = useState<DirectorChatMessage[]>([]);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [showAboutModal, setShowAboutModal] = useState(false);
  const [currentVersion, setCurrentVersion] = useState('1.0.0');
  const [localCommit, setLocalCommit] = useState<string | null>(null);
  const [autoCheckEnabled, setAutoCheckEnabled] = useState(true);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);

  const [showIosInstallModal, setShowIosInstallModal] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const t = translations[uiLang];

  const { isMobile, isAndroid } = usePlatform();
  const { check: checkPermission, request: requestPermission, ensure: ensurePermission } = usePermissions();

  // Tauri Command Hooks
  const { create: createProject, loading: creatingProject } = useCreateProject();
  const { list: listProjects } = useListProjects();
  const { deleteProject: deleteProjectCmd } = useDeleteProject();
  const { getUrl: getProjectVideoUrl } = useProjectVideoUrl();
  const { getUrl: getProjectAudioUrl } = useProjectAudioUrl();
  const { getWaveform } = useProjectWaveform();
  const { list: listProviders, add: addProvider, update: updateProvider, remove: removeProvider, move: moveProvider, test: testProvider, fetchModels: fetchProviderModels, refreshModels: refreshProviderModels, loading: providersLoading } = useProviders();
  const { analyze: analyzeAudio, loading: analyzingAudio } = useAnalyzeAudio();
  const { chat: runDirectorChat, loading: sendingChat } = useDirectorChat();
  const { list: listFonts, upload: uploadFontCmd, remove: removeFont, loading: fontsLoading } = useFonts();
  const { list: listLogos, upload: uploadLogoCmd, remove: removeLogo, loading: logosLoading } = useLogos();
  const { start: startExportCmd, getStatus: getExportStatus, loading: exporting } = useExport();
  const { exportFile: exportSubtitleFile } = useSubtitleExport();
  const { get: getSettings, save: saveSettings } = useSettings();
  const { get: getDefaultStyle, save: saveDefaultStyle } = useDefaultStyle();
  const { get: getDefaultVideoSize, save: saveDefaultVideoSize } = useDefaultVideoSize();
  const { get: getDefaultWatermark, save: saveDefaultWatermark } = useDefaultWatermark();
  const { get: getAutoCheckUpdates, save: saveAutoCheckUpdates } = useAutoCheckUpdates();

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    const themeMeta = document.getElementById('theme-color-meta');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#09090B' : '#FAFAFA');
    }
  }, [isDark]);

  useEffect(() => {
    document.documentElement.dir = uiLang === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.lang = uiLang;
  }, [uiLang]);

  const loadBrowserFonts = useCallback(async (fontList: CustomFont[]) => {
    const nextMap: Record<string, string> = {};
    await Promise.all(
      fontList.map(async (font) => {
        const alias = `ZirnevisFont_${font.id.replace(/[^a-zA-Z0-9]/g, '_')}`;
        nextMap[font.id] = alias;
        const alreadyLoaded = Array.from(document.fonts).some((f) => f.family === alias);
        if (!alreadyLoaded) {
          try {
            const face = new FontFace(alias, `url(${font.fileUrl})`);
            const loaded = await face.load();
            document.fonts.add(loaded);
          } catch {
            // Fallback to Vazirmatn
          }
        }
      })
    );
    setFontFamilyMap((prev) => ({ ...prev, ...nextMap }));
  }, []);

  const fetchInitialData = useCallback(async () => {
    try {
      const [providersRes, fontsRes, logosRes, settingsRes, autoCheckRes] = await Promise.all([
        listProviders(),
        listFonts(),
        listLogos(),
        getSettings(),
        getAutoCheckUpdates(),
      ]);
      setProviders(providersRes);
      setFonts(fontsRes);
      if (fontsRes.length > 0) {
        setStyle((prev) =>
          fontsRes.some((f) => f.id === prev.fontId) ? prev : { ...prev, fontId: fontsRes[0].id }
        );
        await loadBrowserFonts(fontsRes);
      }
      setLogos(logosRes);
      if (logosRes.length > 0) {
        setWatermark((prev) =>
          prev.logoId && logosRes.some((l) => l.id === prev.logoId)
            ? prev
            : { ...prev, logoId: logosRes[0].id }
        );
      }
      if (settingsRes) {
        if (settingsRes.default_style) setStyle(settingsRes.default_style);
        if (settingsRes.default_video_size) setVideoSize(settingsRes.default_video_size);
        if (settingsRes.default_watermark) setWatermark(settingsRes.default_watermark);
      }
      setAutoCheckEnabled(autoCheckRes);
    } catch {
      // Ignore initial load error
    }
  }, [listProviders, listFonts, listLogos, getSettings, getAutoCheckUpdates, loadBrowserFonts]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  const handleGoogleSignIn = async () => {
    setGoogleAuthError(null);
    setIsSigningInGoogle(true);
    try {
      // For Tauri, we'd use a different auth approach
      // This is a placeholder - implement with tauri-plugin-oauth or WebView
      setGoogleAuthError('Google Sign-In not yet implemented for Tauri. Use custom providers.');
    } catch (err) {
      setGoogleAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setGoogleUser(null);
    setGoogleAccessToken(null);
    if (selectedProviderId === 'google-oauth') {
      setSelectedProviderId('auto');
    }
  };

  const handleVideoSelected = async (file: File) => {
    setUploadError(null);
    setIsUploadingVideo(true);
    setExportStatus(null);
    try {
      // For Tauri, we need to get the file path
      // This is a simplified version - in reality you'd use tauri-plugin-dialog to pick file
      const project = await createProject(URL.createObjectURL(file), file.name);
      setProject(project);
      setCurrentTime(0);
      setTrimStart(0);
      setTrimEnd(project.metadata.duration || 1);
      setVideoSize({
        aspectRatio: 'original',
        fitMode: 'contain',
        resolution: 'source',
        customWidth: project.metadata.width || 1080,
        customHeight: project.metadata.height || 1920,
        rotation: 0,
      });
      setSegments([]);
      setSelectedSegmentId(null);
      setAnalysis(null);
      setAnalyzeError(null);
      setActiveTab('audio');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to create project.');
    } finally {
      setIsUploadingVideo(false);
    }
  };

  const handleSeek = useCallback(
    (time: number) => {
      const clamped = Math.max(0, Math.min(project?.metadata.duration || 99999, time));
      setCurrentTime(clamped);
      if (videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
    },
    [project?.metadata.duration]
  );

  const handlePlayCue = useCallback(
    (startTime: number) => {
      handleSeek(startTime);
      if (videoRef.current) {
        void videoRef.current.play();
      }
    },
    [handleSeek]
  );

  const handleAnalyze = async () => {
    if (!project) return;
    setAnalyzeError(null);
    setIsAnalyzing(true);
    try {
      const data = await analyzeAudio({
        project_id: project.projectId,
        sourceHint: sourceHint.trim() || undefined,
        translationTone,
        providerId: selectedProviderId,
      });

      setAnalysis({
        detectedLanguage: data.detectedLanguage,
        speakerCount: data.speakerCount,
        audioMood: data.audioMood,
        summaryEn: data.summaryEn,
        summaryFa: data.summaryFa,
        usedProviderId: data.usedProviderId,
        usedProviderName: data.usedProviderName,
        segments: data.segments,
      });
      const nextSegs = data.segments || [];
      setSegments(nextSegs);
      if (nextSegs.length > 0) {
        setSelectedSegmentId(nextSegs[0].id);
        setActiveTab('subtitles');
      }
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Failed to analyze audio.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleUpdateSegment = (id: string, patch: Partial<SubtitleSegment>) => {
    setSegments((prev) =>
      prev
        .map((s) => (s.id === id ? { ...s, ...patch } : s))
        .sort((a, b) => a.startTime - b.startTime)
    );
  };

  const handleUpdateSegmentTiming = useCallback((id: string, startTime: number, endTime: number) => {
    setSegments((prev) =>
      prev
        .map((s) => (s.id === id ? { ...s, startTime, endTime } : s))
        .sort((a, b) => a.startTime - b.startTime)
    );
  }, []);

  const handleSyncInToPlayhead = useCallback(() => {
    if (!selectedSegmentId) return;
    setSegments((prev) =>
      prev
        .map((s) => {
          if (s.id !== selectedSegmentId) return s;
          const nextStart = Math.round(currentTime * 100) / 100;
          const nextEnd = Math.max(nextStart + 0.5, s.endTime);
          return { ...s, startTime: nextStart, endTime: nextEnd };
        })
        .sort((a, b) => a.startTime - b.startTime)
    );
  }, [selectedSegmentId, currentTime]);

  const handleSyncOutAndNext = useCallback(() => {
    if (!selectedSegmentId) return;
    let nextIdToSelect: string | null = null;
    setSegments((prev) => {
      const idx = prev.findIndex((s) => s.id === selectedSegmentId);
      if (idx === -1) return prev;
      const updated = prev.map((s) => {
        if (s.id !== selectedSegmentId) return s;
        const nextEnd = Math.max(s.startTime + 0.25, Math.round(currentTime * 100) / 100);
        return { ...s, endTime: nextEnd };
      });
      if (idx + 1 < updated.length) {
        nextIdToSelect = updated[idx + 1].id;
      }
      return updated;
    });
    if (nextIdToSelect) {
      setSelectedSegmentId(nextIdToSelect);
    }
  }, [selectedSegmentId, currentTime]);

  const handleMoveSegmentInTime = (id: string, deltaSec: number) => {
    const dur = project?.metadata.duration || 99999;
    setSegments((prev) =>
      prev
        .map((s) => {
          if (s.id !== id) return s;
          const len = s.endTime - s.startTime;
          const nextStart = Math.max(0, Math.min(dur - len, s.startTime + deltaSec));
          return {
            ...s,
            startTime: Math.round(nextStart * 100) / 100,
            endTime: Math.round((nextStart + len) * 100) / 100,
          };
        })
        .sort((a, b) => a.startTime - b.startTime)
    );
  };

  const handleShiftAllSegments = (deltaSec: number) => {
    const dur = project?.metadata.duration || 99999;
    setSegments((prev) =>
      prev.map((s) => {
        const len = s.endTime - s.startTime;
        const nextStart = Math.max(0, Math.min(dur - len, s.startTime + deltaSec));
        return {
          ...s,
          startTime: Math.round(nextStart * 100) / 100,
          endTime: Math.round((nextStart + len) * 100) / 100,
        };
      })
    );
  };

  const handleSplitSegment = (id: string) => {
    setSegments((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      if (idx === -1) return prev;
      const target = prev[idx];
      const len = target.endTime - target.startTime;
      if (len < 0.5) return prev;

      const splitPoint =
        currentTime > target.startTime + 0.2 && currentTime < target.endTime - 0.2
          ? Math.round(currentTime * 100) / 100
          : Math.round((target.startTime + len / 2) * 100) / 100;

      const wordsFa = target.persianText.trim().split(/\s+/);
      const midFa = Math.ceil(wordsFa.length / 2);
      const firstFa = wordsFa.slice(0, midFa).join(' ');
      const secondFa = wordsFa.slice(midFa).join(' ') || firstFa;

      const wordsOrig = target.originalText.trim().split(/\s+/);
      const midOrig = Math.ceil(wordsOrig.length / 2);

      const partA: SubtitleSegment = {
        ...target,
        endTime: splitPoint,
        persianText: firstFa,
        originalText: wordsOrig.slice(0, midOrig).join(' '),
      };
      const partB: SubtitleSegment = {
        id: `seg-${Date.now()}`,
        startTime: splitPoint,
        endTime: target.endTime,
        speaker: target.speaker,
        persianText: secondFa,
        originalText: wordsOrig.slice(midOrig).join(' '),
      };

      const next = [...prev];
      next.splice(idx, 1, partA, partB);
      return next;
    });
  };

  const handleMergeWithNext = (id: string) => {
    setSegments((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      if (idx === -1 || idx >= prev.length - 1) return prev;
      const curr = prev[idx];
      const nextSeg = prev[idx + 1];
      const merged: SubtitleSegment = {
        ...curr,
        endTime: Math.max(curr.endTime, nextSeg.endTime),
        persianText: `${curr.persianText.trim()} ${nextSeg.persianText.trim()}`.trim(),
        originalText: `${curr.originalText.trim()} ${nextSeg.originalText.trim()}`.trim(),
      };
      const copy = [...prev];
      copy.splice(idx, 2, merged);
      return copy;
    });
  };

  const handleDeleteSegment = (id: string) => {
    setSegments((prev) => prev.filter((s) => s.id !== id));
    if (selectedSegmentId === id) setSelectedSegmentId(null);
  };

  const handleAddCueAtPlayhead = () => {
    const dur = project?.metadata.duration || 60;
    const start = Math.max(0, Math.min(dur - 0.5, Math.round(currentTime * 100) / 100));
    const end = Math.min(dur, Math.round((start + 2.5) * 100) / 100);
    const newSeg: SubtitleSegment = {
      id: `seg-${Date.now()}`,
      startTime: start,
      endTime: end,
      speaker: 'Speaker 1',
      originalText: '',
      persianText: 'زیرنویس جدید فارسی',
    };
    setSegments((prev) => [...prev, newSeg].sort((a, b) => a.startTime - b.startTime));
    setSelectedSegmentId(newSeg.id);
  };

  const handleUploadFont = async (file: File) => {
    setFontError(null);
    setIsUploadingFont(true);
    try {
      const font = await uploadFontCmd(file);
      setFonts((prev) => [font, ...prev]);
      await loadBrowserFonts([font]);
      setStyle((prev) => ({ ...prev, fontId: font.id }));
    } catch (err) {
      setFontError(err instanceof Error ? err.message : 'Failed to install font.');
    } finally {
      setIsUploadingFont(false);
    }
  };

  const handleDeleteFont = async (id: string) => {
    await removeFont(id);
    setFonts((prev) => prev.filter((f) => f.id !== id));
    if (style.fontId === id) {
      const remaining = fonts.filter((f) => f.id !== id);
      if (remaining.length > 0) {
        setStyle((prev) => ({ ...prev, fontId: remaining[0].id }));
      }
    }
  };

  const handleUploadLogo = async (file: File) => {
    setLogoError(null);
    setIsUploadingLogo(true);
    try {
      const logo = await uploadLogoCmd(file);
      setLogos((prev) => [logo, ...prev]);
      setWatermark((prev) => ({ ...prev, enabled: true, logoId: logo.id }));
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Failed to upload PNG logo.');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleDeleteLogo = async (id: string) => {
    await removeLogo(id);
    setLogos((prev) => prev.filter((l) => l.id !== id));
    setWatermark((prev) =>
      prev.logoId === id ? { ...prev, logoId: logos.filter((l) => l.id !== id)[0]?.id ?? null } : prev
    );
  };

  const handleAddProvider = async (input: {
    name: string;
    kind: Exclude<ProviderKind, 'builtin_gemini'>;
    baseUrl: string;
    model: string;
    whisperModel?: string;
    availableModels?: string[];
    apiKey: string;
  }) => {
    const provider = await addProvider({
      name: input.name,
      kind: input.kind,
      base_url: input.baseUrl,
      model: input.model,
      whisper_model: input.whisperModel,
      available_models: input.availableModels,
      api_key: input.apiKey,
    });
    setProviders((prev) => [...prev, provider]);
  };

  const handleChangeProviderModel = async (id: string, model: string) => {
    const updated = await updateProvider(id, { model });
    setProviders((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleRefreshProviderModels = async (id: string): Promise<{ models: string[]; error?: string }> => {
    try {
      const updated = await refreshProviderModels(id);
      setProviders((prev) => prev.map((p) => (p.id === id ? updated : p)));
      return { models: updated.availableModels || [] };
    } catch (err) {
      return { models: [], error: err instanceof Error ? err.message : 'Failed to fetch models.' };
    }
  };

  const handleToggleProvider = async (id: string, enabled: boolean) => {
    const updated = await updateProvider(id, { enabled });
    setProviders((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleMoveProvider = async (id: string, direction: 'up' | 'down') => {
    const updated = await moveProvider(id, direction);
    setProviders(updated);
  };

  const handleDeleteProvider = async (id: string) => {
    const updated = await removeProvider(id);
    setProviders(updated);
    if (selectedProviderId === id) setSelectedProviderId('auto');
  };

  const handleTestProvider = async (id: string) => {
    return await testProvider(id);
  };

  const handleStartExport = async () => {
    if (!project) return;
    setIsExporting(true);
    setExportStatus({ jobId: '', status: 'processing', progress: 1 });
    try {
      const job = await startExportCmd({
        project_id: project.projectId,
        format: exportFormat,
        segments,
        style,
        videoSize,
        watermark,
        trimStart,
        trimEnd,
      });

      const poll = async () => {
        const statusData = await getExportStatus(job.jobId);
        setExportStatus(statusData);
        if (statusData.status === 'processing') {
          setTimeout(poll, 700);
        } else {
          setIsExporting(false);
        }
      };
      void poll();
    } catch (err) {
      setIsExporting(false);
      setExportStatus({
        jobId: '',
        status: 'error',
        progress: 0,
        error: err instanceof Error ? err.message : 'Export failed.',
      });
    }
  };

  const handleDownloadSubtitles = async (fmt: 'srt' | 'ass') => {
    if (!project) return;
    try {
      const response = await exportSubtitleFile({
        project_id: project.projectId,
        format: fmt,
        segments,
        style,
        videoSize,
        trimStart,
        trimEnd,
      });
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `subtitles_fa.${fmt}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Subtitle export failed:', err);
    }
  };

  const applyDirectorPatches = useCallback(
    (patches: DirectorPatchPayload): string[] => {
      const summary: string[] = [];

      if (patches.watermark) {
        setWatermark((prev) => {
          const wm = { ...patches.watermark };
          const nextPlatform = wm.platform ?? prev.platform ?? 'standard';
          const nextCorner = wm.corner ?? prev.corner;
          if (
            nextCorner !== 'custom' &&
            (wm.corner !== undefined || wm.platform !== undefined) &&
            (wm.xRatio === undefined || wm.yRatio === undefined)
          ) {
            const safeCoords = getCornerSafeCoords(nextCorner, nextPlatform);
            wm.xRatio = wm.xRatio ?? safeCoords.xRatio;
            wm.yRatio = wm.yRatio ?? safeCoords.yRatio;
          }
          if (wm.platform && wm.platform !== 'standard' && wm.showSafeGuide === undefined) {
            wm.showSafeGuide = true;
          }
          return { ...prev, ...wm };
        });
        const wm = patches.watermark;
        const parts = [
          wm.platform ? wm.platform.replace('_', ' ') : null,
          wm.corner ? wm.corner : null,
          wm.sizePct !== undefined ? `${wm.sizePct}%` : null,
          wm.opacity !== undefined ? `${Math.round(wm.opacity * 100)}%` : null,
        ].filter(Boolean);
        summary.push(`Logo${parts.length ? ` (${parts.join(', ')})` : ''}`);
      }

      if (patches.videoSize) {
        setVideoSize((prev) => ({ ...prev, ...patches.videoSize }));
        const parts = [
          patches.videoSize.aspectRatio || null,
          patches.videoSize.fitMode || null,
          patches.videoSize.resolution || null,
        ].filter(Boolean);
        summary.push(`Frame${parts.length ? ` (${parts.join(', ')})` : ''}`);
      }

      if (patches.style) {
        setStyle((prev) => ({ ...prev, ...patches.style }));
        summary.push('Subtitle Style');
      }

      if (patches.trim && project) {
        const dur = project.metadata.duration || 60;
        const nextStart =
          patches.trim.trimStart !== undefined ? Math.max(0, Math.min(dur - 0.5, patches.trim.trimStart)) : trimStart;
        const nextEnd =
          patches.trim.trimEnd !== undefined ? Math.min(dur, Math.max(nextStart + 0.5, patches.trim.trimEnd)) : trimEnd;
        setTrimStart(Math.round(nextStart * 100) / 100);
        setTrimEnd(Math.round(nextEnd * 100) / 100);
        summary.push(`Cut ${nextStart.toFixed(1)}s–${nextEnd.toFixed(1)}s`);
      }

      if (typeof patches.shiftAllSeconds === 'number' && patches.shiftAllSeconds !== 0) {
        const delta = patches.shiftAllSeconds;
        const dur = project?.metadata.duration || 99999;
        setSegments((prev) =>
          prev.map((s) => {
            const len = s.endTime - s.startTime;
            const ns = Math.max(0, Math.min(dur - len, s.startTime + delta));
            return {
              ...s,
              startTime: Math.round(ns * 100) / 100,
              endTime: Math.round((ns + len) * 100) / 100,
            };
          })
        );
        summary.push(`Shift ${delta > 0 ? '+' : ''}${delta}s`);
      }

      if (Array.isArray(patches.segmentEdits) && patches.segmentEdits.length > 0) {
        setSegments((prev) =>
          prev.map((seg, i) => {
            const edit = patches.segmentEdits?.find((e) => e.index === i);
            if (!edit) return seg;
            return {
              ...seg,
              ...(edit.persianText !== undefined ? { persianText: edit.persianText } : {}),
              ...(edit.originalText !== undefined ? { originalText: edit.originalText } : {}),
              ...(edit.startTime !== undefined ? { startTime: edit.startTime } : {}),
              ...(edit.endTime !== undefined ? { endTime: edit.endTime } : {}),
            };
          })
        );
        summary.push(`${patches.segmentEdits.length} cue(s)`);
      }

      return summary;
    },
    [project, trimStart, trimEnd]
  );

  const handleSendDirectorChat = async (prompt: string) => {
    setChatError(null);
    const userMsg: DirectorChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: prompt,
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setIsSendingChat(true);

    try {
      const activeLogo = logos.find((l) => l.id === watermark.logoId);
      const data = await runDirectorChat({
        message: prompt,
        history: chatMessages.map((m) => ({ role: m.role, text: m.text })),
        providerId: selectedProviderId,
        stateSnapshot: {
          hasProject: Boolean(project),
          duration: project?.metadata.duration || 0,
          hasLogo: logos.length > 0,
          activeLogoName: activeLogo?.name,
          watermark,
          videoSize,
          style,
          trimStart,
          trimEnd,
          segments: segments.slice(0, 25).map((s, index) => ({
            index,
            startTime: s.startTime,
            endTime: s.endTime,
            persianText: s.persianText,
            originalText: s.originalText,
          })),
        },
      });

      const appliedSummary = data.patches ? applyDirectorPatches(data.patches) : [];
      const assistantMsg: DirectorChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'Done.',
        providerName: data.usedProviderName,
        appliedSummary,
      };
      setChatMessages([...nextHistory, assistantMsg]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to run AI Director Chat.');
    } finally {
      setIsSendingChat(false);
    }
  };

  const loadedFontFamily = fontFamilyMap[style.fontId] || 'Vazirmatn';
  const targetDims = project ? computeTargetDimensions(project.metadata.width, project.metadata.height, videoSize) : null;

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100 pb-20 md:pb-8">
      <header className="sticky top-0 z-30 h-13 sm:h-14 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-[#09090B]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-8">
        <a
          href="/"
          className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap shrink-0"
        >
          <SocialStudioLogo className="w-7 h-7 shrink-0" />
          <span>{t.brandName}</span>
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-500 dark:text-zinc-400">
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navImport}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('frame')}
            className={`hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'frame' ? 'text-zinc-950 dark:text-white underline underline-offset-4' : ''
            }`}
          >
            {t.navFrame}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audio')}
            className={`hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'audio' ? 'text-zinc-950 dark:text-white underline underline-offset-4' : ''
            }`}
          >
            {t.navAudio}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('subtitles')}
            className={`hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'subtitles' ? 'text-zinc-950 dark:text-white underline underline-offset-4' : ''
            }`}
          >
            {t.navSubtitles}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'chat' ? 'text-zinc-950 dark:text-white underline underline-offset-4' : ''
            }`}
          >
            {t.navChat}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'export' ? 'text-zinc-950 dark:text-white underline underline-offset-4' : ''
            }`}
          >
            {t.navExport}
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!project) {
                galleryInputRef.current?.click();
              } else {
                setActiveTab('export');
              }
            }}
            className="min-h-[38px] px-4 py-1.5 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs sm:text-sm font-semibold hover:opacity-90 transition whitespace-nowrap shrink-0"
          >
            {project ? t.primaryExportCta : t.newVideo}
          </button>
        </div>
      </header>

      <input
        ref={galleryInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void handleVideoSelected(file);
            e.target.value = '';
          }
        }}
      />

      {!isOnline && (
        <div className="bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-xs font-medium px-4 py-2 text-center">
          {t.offlineBanner}
        </div>
      ))

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 min-w-0">
          {project && targetDims ? (
            <div className="flex items-center gap-2 truncate font-mono-tabular">
              <span className="font-sans font-medium text-zinc-900 dark:text-zinc-100 truncate max-w-[150px] sm:max-w-xs">
                {project.metadata.filename}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {targetDims.outW}×{targetDims.outH}
              </span>
              <span aria-hidden="true">·</span>
              <span>{project.metadata.fps}fps</span>
            </div>
          ) : (
            <span>Monochrome Video Studio · Android Gallery · MP4 / MKV</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {project && (
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[38px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              {t.newVideo}
            </button>
          )}

          <div className="flex items-center p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114]">
            <button
              type="button"
              onClick={() => setUiLang('en')}
              className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium transition whitespace-nowrap ${
                uiLang === 'en'
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setUiLang('fa')}
              className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium font-fa transition whitespace-nowrap ${
                uiLang === 'fa'
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              فارسی
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            className="min-h-[38px] min-w-[38px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition flex items-center justify-center gap-1.5 text-xs font-medium"
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isDark ? t.themeLight : t.themeDark}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAboutModal(true)}
            className="relative min-h-[38px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition flex items-center gap-2 text-xs font-medium whitespace-nowrap"
          >
            <img
              src="/assets/aistudio/IMG_20261204_153928_515_8e9b242e.JPG"
              alt="PeDitX"
              className="w-5 h-5 rounded object-cover border border-zinc-300 dark:border-zinc-700 shrink-0"
            />
            <span className="hidden sm:inline">{t.aboutBtnLabel}</span>
            {updateResult?.status === 'update_available' && (
              <span className="w-2 h-2 rounded-full bg-zinc-950 dark:bg-white shrink-0" title={t.updateAvailable} />
            )}
          </button>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="min-h-[38px] px-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {t.installApp}
            </button>
          )}
          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIosInstallModal(true)}
              className="min-h-[38px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium whitespace-nowrap"
            >
              {t.installApp}
            </button>
          )}
        </div>
      </div>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-2 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          className={`lg:col-span-7 flex flex-col gap-4 ${
            project && activeTab === 'audio' ? 'hidden md:flex' : 'flex'
          }`}
        >
          {!project ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) void handleVideoSelected(file);
              }}
              className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111114] p-8 sm:p-12 text-center flex flex-col items-center justify-center min-h-[380px]"
            >
              {isUploadingVideo ? (
                <div className="flex flex-col items-center gap-3 max-w-sm">
                  <Loader2 className="w-9 h-9 text-zinc-950 dark:text-white animate-spin" />
                  <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
                    {t.uploadingVideo}
                  </h2>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">{t.extractingNote}</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4 max-w-md">
                  <div className="w-12 h-12 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#09090B] text-zinc-950 dark:text-white flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-white text-balance">
                    {t.dropTitle}
                  </h1>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">{t.dropSubtitle}</p>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="mt-2 min-h-[48px] px-6 py-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition flex items-center gap-2"
                  >
                    <Film className="w-4 h-4" />
                    {t.chooseGallery}
                  </button>
                  {uploadError && <div className="mt-2 text-xs text-red-600 dark:text-red-400">{uploadError}</div>}
                </div>
              )}
            </div>
          ) : (
              <VideoTimeline
              project={project}
              segments={segments}
              selectedSegmentId={selectedSegmentId}
              onSelectSegment={setSelectedSegmentId}
              onUpdateSegmentTiming={handleUpdateSegmentTiming}
              onSyncInToPlayhead={handleSyncInToPlayhead}
              onSyncOutAndNext={handleSyncOutAndNext}
              style={style}
              onStyleChange={(patch) => setStyle((prev) => ({ ...prev, ...patch }))}
              videoSize={videoSize}
              logos={logos}
              watermark={watermark}
              onWatermarkChange={(patch) => setWatermark((prev) => ({ ...prev, ...patch }))}
              loadedFontFamily={loadedFontFamily}
              currentTime={currentTime}
              onSeek={handleSeek}
              onTimeUpdate={setCurrentTime}
              trimStart={trimStart}
              trimEnd={trimEnd}
              onTrimChange={(s, e) => {
                setTrimStart(s);
                setTrimEnd(e);
              }}
              loopTrimRange={loopTrimRange}
              t={t}
              videoRef={videoRef}
            />
          )}
        </section>

        <aside
          className={`lg:col-span-5 flex flex-col gap-4 ${
            project && activeTab === 'media' ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="hidden md:grid grid-cols-5 gap-1 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114]">
            {(
              [
                { id: 'frame', label: t.tabFrame, icon: Maximize2 },
                { id: 'audio', label: t.tabAudio, icon: AudioLines },
                { id: 'subtitles', label: t.tabSubtitles, icon: Subtitles },
                { id: 'chat', label: t.tabChat, icon: MessageSquareText },
                { id: 'export', label: t.tabExport, icon: Sliders },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isAct = activeTab === tab.id || (tab.id === 'audio' && activeTab === 'media');
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    isAct
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'frame' && (
            <VideoFramePanel
              metadata={project?.metadata || null}
              videoSize={videoSize}
              onVideoSizeChange={(patch) => {
                const nextVideoSize = { ...videoSize, ...patch };
                setVideoSize(nextVideoSize);
                if (patch.aspectRatio && project) {
                  const dims = computeTargetDimensions(
                    project.metadata.width,
                    project.metadata.height,
                    nextVideoSize
                  );
                  const inferred = inferPlatformFromFrame(nextVideoSize.aspectRatio, dims.outW, dims.outH);
                  setWatermark((prev) => {
                    if (!prev.logoId || prev.corner === 'custom') return prev;
                    const currentPlat = prev.platform || 'standard';
                    const isNextPortrait = dims.outH > dims.outW;
                    const isCurrentPortraitPlat =
                      currentPlat === 'instagram_reels' ||
                      currentPlat === 'tiktok' ||
                      currentPlat === 'youtube_shorts';
                    if (isNextPortrait && isCurrentPortraitPlat) return prev;
                    const nextPlat = currentPlat === 'standard' ? 'standard' : inferred;
                    const coords = getCornerSafeCoords(prev.corner as WatermarkCorner, nextPlat);
                    return {
                      ...prev,
                      platform: nextPlat,
                      xRatio: coords.xRatio,
                      yRatio: coords.yRatio,
                    };
                  });
                }
              }}
              logos={logos}
              watermark={watermark}
              isUploadingLogo={logosLoading}
              logoError={null}
              onUploadLogo={handleUploadLogo}
              onDeleteLogo={handleDeleteLogo}
              onWatermarkChange={(patch) => setWatermark((prev) => ({ ...prev, ...patch }))}
              trimStart={trimStart}
              trimEnd={trimEnd}
              currentTime={currentTime}
              loopTrimRange={loopTrimRange}
              onTrimChange={(s, e) => {
                setTrimStart(s);
                setTrimEnd(e);
              }}
              onToggleLoopTrim={() => setLoopTrimRange((v) => !v)}
              t={t}
            />
          )}

          {(activeTab === 'audio' || activeTab === 'media') && (
            <AudioAnalysisPanel
              project={project}
              analysis={analysis}
              isAnalyzing={isAnalyzing || analyzingAudio}
              analyzeError={analyzeError}
              sourceHint={sourceHint}
              onSourceHintChange={setSourceHint}
              translationTone={translationTone}
              onTranslationToneChange={setTranslationTone}
              onAnalyze={handleAnalyze}
              providers={providers}
              selectedProviderId={selectedProviderId}
              onSelectProviderId={setSelectedProviderId}
              onAddProvider={handleAddProvider}
              onToggleProvider={handleToggleProvider}
              onMoveProvider={handleMoveProvider}
              onDeleteProvider={handleDeleteProvider}
              onTestProvider={handleTestProvider}
              onChangeProviderModel={handleChangeProviderModel}
              onRefreshProviderModels={handleRefreshProviderModels}
              googleUser={googleUser}
              hasGoogleToken={Boolean(googleAccessToken)}
              isSigningInGoogle={isSigningInGoogle}
              googleAuthError={googleAuthError}
              onGoogleSignIn={() => void handleGoogleSignIn()}
              onGoogleSignOut={() => void handleGoogleSignOut()}
              uiLang={uiLang}
              t={t}
            />
          )}

          {activeTab === 'subtitles' && (
            <SubtitleEditor
              segments={segments}
              selectedSegmentId={selectedSegmentId}
              currentTime={currentTime}
              duration={project?.metadata.duration || 60}
              loadedFontFamily={loadedFontFamily}
              onSelectSegment={setSelectedSegmentId}
              onSeek={handleSeek}
              onPlayCue={handlePlayCue}
              onUpdateSegment={handleUpdateSegment}
              onDeleteSegment={handleDeleteSegment}
              onSplitSegment={handleSplitSegment}
              onMergeWithNext={handleMergeWithNext}
              onMoveSegmentInTime={handleMoveSegmentInTime}
              onShiftAllSegments={handleShiftAllSegments}
              onAddCueAtPlayhead={handleAddCueAtPlayhead}
              t={t}
            />
          )}

          {activeTab === 'chat' && (
            <AIDirectorChatPanel
              messages={chatMessages}
              isSending={isSendingChat || sendingChat}
              chatError={chatError}
              providers={providers}
              selectedProviderId={selectedProviderId}
              hasGoogleToken={Boolean(googleAccessToken)}
              onSelectProviderId={setSelectedProviderId}
              onSendMessage={handleSendDirectorChat}
              uiLang={uiLang}
              t={t}
            />
          )}

          {activeTab === 'export' && (
            <FontAndExportPanel
              fonts={fonts}
              isUploadingFont={fontsLoading}
              fontError={null}
              onUploadFont={handleUploadFont}
              onDeleteFont={handleDeleteFont}
              style={style}
              onStyleChange={(patch) => setStyle((prev) => ({ ...prev, ...patch }))}
              exportFormat={exportFormat}
              onExportFormatChange={setExportFormat}
              exportStatus={exportStatus}
              isExporting={isExporting || exporting}
              onStartExport={handleStartExport}
              onDownloadSubtitles={handleDownloadSubtitles}
              fontFamilyMap={fontFamilyMap}
              hasProject={Boolean(project)}
              t={t}
            />
          )}
        </aside>
      </main>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#09090B]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 pb-safe">
        <div className="grid grid-cols-5 items-center h-15">
          {(
            [
              { id: 'frame', label: t.tabFrame, icon: Maximize2 },
              { id: 'audio', label: t.tabAudio, icon: Languages },
              { id: 'subtitles', label: t.tabSubtitles, icon: Subtitles },
              { id: 'chat', label: t.tabChat, icon: MessageSquareText },
              { id: 'export', label: t.tabExport, icon: Film },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-zinc-950 dark:text-white font-semibold' : 'text-zinc-400 dark:text-zinc-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight truncate max-w-[68px]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <AboutModal
        isOpen={showAboutModal}
        onClose={() => setShowAboutModal(false)}
        currentVersion={currentVersion}
        localCommit={localCommit}
        updateResult={updateResult}
        isCheckingUpdate={isCheckingUpdate}
        isApplyingUpdate={isApplyingUpdate}
        autoCheckEnabled={autoCheckEnabled}
        updateMessage={updateMessage}
        onToggleAutoCheck={(enabled) => void saveAutoCheckUpdates(enabled)}
        onCheckUpdates={() => {}}
        onApplyUpdate={() => {}}
        t={t}
      />

      {showIosInstallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-[#111114] p-6 border border-zinc-200 dark:border-zinc-800">
            <h3 className="text-base font-semibold text-zinc-950 dark:text-white">{t.installIosTitle}</h3>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              1. {t.installIosStep1}
              <br />
              2. {t.installIosStep2}
            </p>
            <button
              type="button"
              onClick={() => setShowIosInstallModal(false)}
              className="mt-4 w-full min-h-[44px] rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-sm font-semibold"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}