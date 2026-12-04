import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Crosshair,
  Pause,
  Play,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import { PLATFORM_SAFE_PROFILES } from '../lib/watermarkSafeZones';
import type { LogoAsset, ProjectData, SubtitleSegment, SubtitleStyle, VideoSizeConfig, WatermarkConfig } from '../types';
import { computeTargetDimensions } from './VideoFramePanel';

interface VideoTimelineProps {
  project: ProjectData;
  segments: SubtitleSegment[];
  selectedSegmentId: string | null;
  onSelectSegment: (id: string) => void;
  onUpdateSegmentTiming: (id: string, startTime: number, endTime: number) => void;
  onSyncInToPlayhead: () => void;
  onSyncOutAndNext: () => void;
  style: SubtitleStyle;
  onStyleChange: (patch: Partial<SubtitleStyle>) => void;
  videoSize: VideoSizeConfig;
  logos: LogoAsset[];
  watermark: WatermarkConfig;
  onWatermarkChange: (patch: Partial<WatermarkConfig>) => void;
  loadedFontFamily: string;
  currentTime: number;
  onSeek: (time: number) => void;
  onTimeUpdate: (time: number) => void;
  trimStart: number;
  trimEnd: number;
  onTrimChange: (start: number, end: number) => void;
  loopTrimRange: boolean;
  t: TranslationStrings;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function formatTimecode(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
}

export const VideoTimeline: React.FC<VideoTimelineProps> = ({
  project,
  segments,
  selectedSegmentId,
  onSelectSegment,
  onUpdateSegmentTiming,
  onSyncInToPlayhead,
  onSyncOutAndNext,
  style,
  onStyleChange,
  videoSize,
  logos,
  watermark,
  onWatermarkChange,
  loadedFontFamily,
  currentTime,
  onSeek,
  onTimeUpdate,
  trimStart,
  trimEnd,
  onTrimChange,
  loopTrimRange,
  t,
  videoRef,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [zoom, setZoom] = useState<1 | 2 | 4>(1);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const frameBoxRef = useRef<HTMLDivElement | null>(null);

  const [dragState, setDragState] = useState<{
    type: 'playhead' | 'trim-in' | 'trim-out' | 'seg-move' | 'seg-start' | 'seg-end' | 'sub-y' | 'logo-move';
    segId?: string;
    originX: number;
    originY: number;
    origStart: number;
    origEnd: number;
    origMarginV: number;
    origXRatio?: number;
    origYRatio?: number;
  } | null>(null);

  const duration = Math.max(0.5, project.metadata.duration || 1);
  const { outW, outH } = computeTargetDimensions(project.metadata.width, project.metadata.height, videoSize);

  const activeSegments = segments.filter(
    (seg) => currentTime >= seg.startTime && currentTime <= seg.endTime && seg.persianText.trim().length > 0
  );

  const selectedSegment = segments.find((s) => s.id === selectedSegmentId) || null;
  const activeLogo = watermark.enabled && watermark.logoId ? logos.find((l) => l.id === watermark.logoId) || null : null;
  const activePlatformProfile = PLATFORM_SAFE_PROFILES[watermark.platform || 'standard'];
  const showSafeZoneOverlay =
    watermark.enabled &&
    (watermark.platform || 'standard') !== 'standard' &&
    watermark.showSafeGuide !== false &&
    activePlatformProfile.regions.length > 0;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => setIsPlaying(false);
    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('ended', handleEnded);
    return () => {
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('ended', handleEnded);
    };
  }, [videoRef]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (loopTrimRange && (video.currentTime < trimStart || video.currentTime >= trimEnd)) {
        video.currentTime = trimStart;
      }
      void video.play();
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const xToTime = (clientX: number): number => {
    const el = timelineRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(ratio * duration * 100) / 100;
  };

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (dragState.type === 'logo-move') {
        const box = frameBoxRef.current;
        if (!box) return;
        const rect = box.getBoundingClientRect();
        const deltaX = (e.clientX - dragState.originX) / Math.max(1, rect.width);
        const deltaY = (e.clientY - dragState.originY) / Math.max(1, rect.height);
        const xRatio = Math.max(0, Math.min(1, Math.round(((dragState.origXRatio ?? 0.5) + deltaX) * 1000) / 1000));
        const yRatio = Math.max(0, Math.min(1, Math.round(((dragState.origYRatio ?? 0.5) + deltaY) * 1000) / 1000));
        onWatermarkChange({ corner: 'custom', xRatio, yRatio });
        return;
      }

      if (dragState.type === 'sub-y') {
        const box = frameBoxRef.current;
        if (!box) return;
        const rect = box.getBoundingClientRect();
        const relY = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / Math.max(1, rect.height)));
        if (relY < 0.32) {
          onStyleChange({ position: 'top', marginV: Math.round(relY * 260) });
        } else if (relY > 0.65) {
          onStyleChange({ position: 'bottom', marginV: Math.round((1 - relY) * 260) });
        } else {
          onStyleChange({ position: 'middle' });
        }
        return;
      }

      const el = timelineRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const deltaTime = ((e.clientX - dragState.originX) / Math.max(1, rect.width)) * duration;

      if (dragState.type === 'playhead') {
        onSeek(xToTime(e.clientX));
      } else if (dragState.type === 'trim-in') {
        const nextIn = Math.max(0, Math.min(trimEnd - 0.5, xToTime(e.clientX)));
        onTrimChange(Math.round(nextIn * 100) / 100, trimEnd);
      } else if (dragState.type === 'trim-out') {
        const nextOut = Math.min(duration, Math.max(trimStart + 0.5, xToTime(e.clientX)));
        onTrimChange(trimStart, Math.round(nextOut * 100) / 100);
      } else if (dragState.segId) {
        const segLen = dragState.origEnd - dragState.origStart;
        if (dragState.type === 'seg-move') {
          const nextStart = Math.max(0, Math.min(duration - segLen, dragState.origStart + deltaTime));
          onUpdateSegmentTiming(
            dragState.segId,
            Math.round(nextStart * 100) / 100,
            Math.round((nextStart + segLen) * 100) / 100
          );
        } else if (dragState.type === 'seg-start') {
          const nextStart = Math.max(0, Math.min(dragState.origEnd - 0.2, dragState.origStart + deltaTime));
          onUpdateSegmentTiming(dragState.segId, Math.round(nextStart * 100) / 100, dragState.origEnd);
        } else if (dragState.type === 'seg-end') {
          const nextEnd = Math.min(duration, Math.max(dragState.origStart + 0.2, dragState.origEnd + deltaTime));
          onUpdateSegmentTiming(dragState.segId, dragState.origStart, Math.round(nextEnd * 100) / 100);
        }
      }
    };

    const handlePointerUp = () => setDragState(null);

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState, duration, trimStart, trimEnd, onSeek, onTrimChange, onUpdateSegmentTiming, onStyleChange, onWatermarkChange]);

  const previewFontSizePx = Math.max(13, Math.round((style.fontSize / 720) * 320));
  const previewMarginPx = Math.max(8, Math.round((style.marginV / 720) * 320));
  const positionStyle: React.CSSProperties =
    style.position === 'top'
      ? { top: `${previewMarginPx}px` }
      : style.position === 'middle'
        ? { top: '50%', transform: 'translateY(-50%)' }
        : { bottom: `${previewMarginPx}px` };

  const textShadowCss =
    style.backgroundStyle === 'box'
      ? 'none'
      : [
          style.outlineWidth > 0
            ? `0 0 ${Math.max(2, style.outlineWidth)}px ${style.outlineColor}, -1px -1px 0 ${style.outlineColor}, 1px -1px 0 ${style.outlineColor}, -1px 1px 0 ${style.outlineColor}, 1px 1px 0 ${style.outlineColor}`
            : '',
          style.backgroundStyle === 'shadow' ? '0 2px 6px rgba(0,0,0,0.9)' : '',
        ]
          .filter(Boolean)
          .join(', ');

  const playheadPct = (currentTime / duration) * 100;
  const trimInPct = (trimStart / duration) * 100;
  const trimOutPct = (trimEnd / duration) * 100;

  const fitClass =
    videoSize.fitMode === 'cover'
      ? 'object-cover'
      : videoSize.fitMode === 'stretch'
        ? 'object-fill'
        : 'object-contain';

  return (
    <div className="flex flex-col gap-3">
      {/* Monochrome Studio Stage with Target Aspect Ratio Preview */}
      <div className="rounded-xl bg-black border border-zinc-200 dark:border-zinc-800 p-2 sm:p-3 flex items-center justify-center overflow-hidden">
        <div
          ref={frameBoxRef}
          style={{ aspectRatio: `${outW} / ${outH}` }}
          className="relative max-h-[46vh] sm:max-h-[52vh] max-w-full w-auto h-full bg-black overflow-hidden flex items-center justify-center border border-zinc-800/80"
        >
          <video
            ref={videoRef}
            src={project.videoUrl}
            playsInline
            preload="metadata"
            onClick={togglePlay}
            style={
              videoSize.rotation !== 0
                ? { transform: `rotate(${videoSize.rotation}deg)` }
                : undefined
            }
            onTimeUpdate={(e) => {
              const now = e.currentTarget.currentTime;
              if (loopTrimRange && now >= trimEnd) {
                e.currentTarget.currentTime = trimStart;
                onTimeUpdate(trimStart);
              } else {
                onTimeUpdate(now);
              }
            }}
            className={`w-full h-full ${fitClass} cursor-pointer`}
          />

          {/* Live Platform UI Safe-Zone Guide (Preview only — never exported) */}
          {showSafeZoneOverlay && (
            <div className="pointer-events-none absolute inset-0 z-[5]">
              {activePlatformProfile.regions.map((region) => (
                <div
                  key={region.id}
                  style={{
                    top: `${region.topPct}%`,
                    left: `${region.leftPct}%`,
                    width: `${region.widthPct}%`,
                    height: `${region.heightPct}%`,
                  }}
                  className="absolute border border-dashed border-white/40 bg-zinc-950/35 flex items-center justify-center p-1"
                >
                  <span className="text-[9px] sm:text-[10px] font-mono-tabular uppercase tracking-wider text-white/75 text-center leading-tight">
                    {t[region.labelKey]}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Draggable Transparent PNG Logo Watermark (or Live Placement Guide before upload) */}
          {watermark.enabled && (
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragState({
                  type: 'logo-move',
                  originX: e.clientX,
                  originY: e.clientY,
                  origStart: 0,
                  origEnd: 0,
                  origMarginV: 0,
                  origXRatio: watermark.xRatio,
                  origYRatio: watermark.yRatio,
                });
              }}
              style={{
                left: `${watermark.xRatio * 100}%`,
                top: `${watermark.yRatio * 100}%`,
                transform: `translate(-${watermark.xRatio * 100}%, -${watermark.yRatio * 100}%)`,
                width: `${watermark.sizePct}%`,
                opacity: watermark.opacity,
              }}
              className="absolute z-10 cursor-move touch-none select-none ring-1 ring-transparent hover:ring-white/60 rounded transition-[box-shadow]"
              title={t.dragLogoHint}
            >
              {activeLogo ? (
                <img
                  src={activeLogo.fileUrl}
                  alt={activeLogo.name}
                  draggable={false}
                  className="w-full h-auto block pointer-events-none select-none"
                />
              ) : (
                <div className="w-full aspect-square border border-dashed border-white/75 bg-white/15 backdrop-blur-[1px] rounded flex items-center justify-center text-[10px] font-mono-tabular font-semibold tracking-wider text-white/90 pointer-events-none select-none">
                  LOGO
                </div>
              )}
            </div>
          )}

          {/* Draggable WYSIWYG Persian Subtitle Overlay */}
          {activeSegments.length > 0 && (
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragState({
                  type: 'sub-y',
                  originX: e.clientX,
                  originY: e.clientY,
                  origStart: 0,
                  origEnd: 0,
                  origMarginV: style.marginV,
                });
              }}
              style={positionStyle}
              className="absolute inset-x-3 z-20 flex flex-col items-center text-center cursor-ns-resize touch-none select-none"
              title={t.dragSubtitleHint}
            >
              {activeSegments.map((seg) => (
                <div
                  key={seg.id}
                  dir="rtl"
                  style={{
                    fontFamily: `"${loadedFontFamily}", Vazirmatn, sans-serif`,
                    fontSize: `${previewFontSizePx}px`,
                    fontWeight: style.bold ? 700 : 400,
                    color: style.primaryColor,
                    textShadow: textShadowCss || undefined,
                    backgroundColor:
                      style.backgroundStyle === 'box'
                        ? `rgba(0, 0, 0, ${style.backgroundOpacity})`
                        : 'transparent',
                    padding: style.backgroundStyle === 'box' ? '4px 12px' : '2px 6px',
                    borderRadius: style.backgroundStyle === 'box' ? '4px' : '0px',
                    lineHeight: 1.45,
                  }}
                  className="max-w-[94%] whitespace-pre-wrap"
                >
                  {seg.persianText}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Transport & Output Dimension Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            className="min-h-[44px] min-w-[44px] px-3.5 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 hover:opacity-90 active:scale-[0.98] transition flex items-center justify-center gap-1.5 text-sm font-medium shrink-0"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.max(0, currentTime - 0.5))}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition flex items-center justify-center text-xs font-mono-tabular whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            0.5s
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.min(duration, currentTime + 0.5))}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition flex items-center justify-center text-xs font-mono-tabular whitespace-nowrap shrink-0"
          >
            0.5s
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleMute}
            className="min-h-[44px] min-w-[44px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition flex items-center justify-center shrink-0"
            aria-label="Toggle Mute"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="font-mono-tabular text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
          <span className="text-zinc-950 dark:text-white font-semibold">{formatTimecode(currentTime)}</span>
          <span aria-hidden="true">/</span>
          <span>{formatTimecode(duration)}</span>
          <span aria-hidden="true">·</span>
          <span>{outW}×{outH}</span>
        </div>
      </div>

      {/* Zoomable Waveform & Dialogue Sync Track */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-3 select-none flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {t.manualSyncTitle}
          </span>
          <div className="flex items-center gap-1">
            <ZoomIn className="w-3.5 h-3.5 text-zinc-500 mr-1" />
            {([1, 2, 4] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoom(z)}
                className={`min-h-[30px] px-2 rounded-md text-[11px] font-mono-tabular font-medium transition ${
                  zoom === z
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {z}x
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div
            ref={timelineRef}
            style={{ width: `${zoom * 100}%` }}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.scrub === 'true') {
                onSeek(xToTime(e.clientX));
                setDragState({
                  type: 'playhead',
                  originX: e.clientX,
                  originY: e.clientY,
                  origStart: 0,
                  origEnd: 0,
                  origMarginV: 0,
                });
              }
            }}
            className="relative h-32 rounded-lg bg-zinc-100 dark:bg-[#09090B] border border-zinc-200 dark:border-zinc-800 overflow-hidden touch-none cursor-crosshair"
          >
            {/* Dimmed Cut-out Regions */}
            {trimInPct > 0 && (
              <div
                data-scrub="true"
                style={{ width: `${trimInPct}%` }}
                className="absolute inset-y-0 left-0 bg-zinc-950/60 pointer-events-none z-10"
              />
            )}
            {trimOutPct < 100 && (
              <div
                data-scrub="true"
                style={{ left: `${trimOutPct}%`, width: `${100 - trimOutPct}%` }}
                className="absolute inset-y-0 right-0 bg-zinc-950/60 pointer-events-none z-10"
              />
            )}

            {/* 240-Bar Dialogue Audio Waveform */}
            <div
              data-scrub="true"
              className="absolute inset-x-0 top-2 h-14 flex items-center justify-between gap-[1px] px-1 pointer-events-none"
            >
              {project.waveform.map((amp, i) => (
                <div
                  key={i}
                  style={{ height: `${Math.round(amp * 100)}%` }}
                  className="flex-1 rounded-[1px] bg-zinc-400/70 dark:bg-zinc-600/80"
                />
              ))}
            </div>

            {/* Draggable Subtitle Blocks Directly Underneath Waveform Peaks */}
            <div data-scrub="true" className="absolute inset-x-0 bottom-2 h-12">
              {segments.map((seg) => {
                const leftPct = (seg.startTime / duration) * 100;
                const widthPct = Math.max(1.5, ((seg.endTime - seg.startTime) / duration) * 100);
                const isSelected = seg.id === selectedSegmentId;

                return (
                  <div
                    key={seg.id}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectSegment(seg.id);
                      onSeek(seg.startTime);
                      setDragState({
                        type: 'seg-move',
                        segId: seg.id,
                        originX: e.clientX,
                        originY: e.clientY,
                        origStart: seg.startTime,
                        origEnd: seg.endTime,
                        origMarginV: 0,
                      });
                    }}
                    className={`absolute top-1 bottom-1 rounded flex items-center overflow-hidden cursor-grab active:cursor-grabbing border transition-colors ${
                      isSelected
                        ? 'bg-zinc-950 text-white border-white dark:bg-white dark:text-zinc-950 dark:border-zinc-950 z-20 ring-1 ring-zinc-950 dark:ring-white'
                        : 'bg-zinc-700 text-white border-zinc-500 dark:bg-zinc-800 dark:text-zinc-100 dark:border-zinc-600 z-10'
                    }`}
                  >
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectSegment(seg.id);
                        setDragState({
                          type: 'seg-start',
                          segId: seg.id,
                          originX: e.clientX,
                          originY: e.clientY,
                          origStart: seg.startTime,
                          origEnd: seg.endTime,
                          origMarginV: 0,
                        });
                      }}
                      className="w-2.5 h-full bg-zinc-400/40 hover:bg-zinc-400/80 cursor-ew-resize shrink-0"
                    />
                    <span dir="rtl" className="px-1.5 text-[10px] font-medium truncate flex-1 pointer-events-none">
                      {seg.persianText || seg.originalText || '…'}
                    </span>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectSegment(seg.id);
                        setDragState({
                          type: 'seg-end',
                          segId: seg.id,
                          originX: e.clientX,
                          originY: e.clientY,
                          origStart: seg.startTime,
                          origEnd: seg.endTime,
                          origMarginV: 0,
                        });
                      }}
                      className="w-2.5 h-full bg-zinc-400/40 hover:bg-zinc-400/80 cursor-ew-resize shrink-0"
                    />
                  </div>
                );
              })}
            </div>

            {/* Trim In Handle */}
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragState({
                  type: 'trim-in',
                  originX: e.clientX,
                  originY: e.clientY,
                  origStart: trimStart,
                  origEnd: trimEnd,
                  origMarginV: 0,
                });
              }}
              style={{ left: `${trimInPct}%` }}
              className="absolute inset-y-0 -translate-x-1/2 w-4 cursor-ew-resize z-20 flex items-center justify-center"
              title={t.trimIn}
            >
              <div className="w-0.5 h-full bg-zinc-950 dark:bg-white" />
              <div className="absolute top-0 w-3 h-3.5 bg-zinc-950 dark:bg-white rounded-b-sm" />
            </div>

            {/* Trim Out Handle */}
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragState({
                  type: 'trim-out',
                  originX: e.clientX,
                  originY: e.clientY,
                  origStart: trimStart,
                  origEnd: trimEnd,
                  origMarginV: 0,
                });
              }}
              style={{ left: `${trimOutPct}%` }}
              className="absolute inset-y-0 -translate-x-1/2 w-4 cursor-ew-resize z-20 flex items-center justify-center"
              title={t.trimOut}
            >
              <div className="w-0.5 h-full bg-zinc-950 dark:bg-white" />
              <div className="absolute top-0 w-3 h-3.5 bg-zinc-950 dark:bg-white rounded-b-sm" />
            </div>

            {/* Playhead */}
            <div
              style={{ left: `${playheadPct}%` }}
              className="absolute inset-y-0 w-0.5 bg-zinc-950 dark:bg-white pointer-events-none z-30"
            >
              <div className="w-2.5 h-2.5 -ml-[4px] rounded-full bg-zinc-950 dark:bg-white border border-white dark:border-zinc-950" />
            </div>
          </div>
        </div>

        {/* Manual Dialogue Tap-to-Sync Strip */}
        <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-full sm:max-w-[45%]">
            {selectedSegment ? (
              <span dir="rtl" className="text-zinc-900 dark:text-zinc-100 font-medium">
                {selectedSegment.persianText || selectedSegment.originalText}
              </span>
            ) : (
              <span>{t.dragSubtitleHint}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!selectedSegment}
              onClick={onSyncInToPlayhead}
              className="min-h-[40px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5" />
              {t.syncInBtn}
            </button>
            <button
              type="button"
              disabled={!selectedSegment}
              onClick={onSyncOutAndNext}
              className="min-h-[40px] px-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <CornerDownRight className="w-3.5 h-3.5" />
              {t.syncOutNextBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
