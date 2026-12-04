import React, { useRef } from 'react';
import {
  Crosshair,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import {
  getCornerSafeCoords,
  inferPlatformFromFrame,
} from '../lib/watermarkSafeZones';
import type {
  LogoAsset,
  VideoMetadata,
  VideoSizeConfig,
  WatermarkConfig,
  WatermarkCorner,
  WatermarkPlatform,
} from '../types';
import { formatTimecode } from './VideoTimeline';

interface VideoFramePanelProps {
  metadata: VideoMetadata | null;
  videoSize: VideoSizeConfig;
  onVideoSizeChange: (patch: Partial<VideoSizeConfig>) => void;
  logos: LogoAsset[];
  watermark: WatermarkConfig;
  isUploadingLogo: boolean;
  logoError: string | null;
  onUploadLogo: (file: File) => void;
  onDeleteLogo: (id: string) => void;
  onWatermarkChange: (patch: Partial<WatermarkConfig>) => void;
  trimStart: number;
  trimEnd: number;
  currentTime: number;
  loopTrimRange: boolean;
  onTrimChange: (start: number, end: number) => void;
  onToggleLoopTrim: () => void;
  t: TranslationStrings;
}

export function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  cfg: VideoSizeConfig
): { outW: number; outH: number } {
  const orientedW = cfg.rotation === 90 || cfg.rotation === 270 ? srcHeight : srcWidth;
  const orientedH = cfg.rotation === 90 || cfg.rotation === 270 ? srcWidth : srcHeight;
  const baseShort =
    cfg.resolution === '1080'
      ? 1080
      : cfg.resolution === '720'
        ? 720
        : cfg.resolution === '480'
          ? 480
          : Math.min(orientedW, orientedH);

  let w = orientedW;
  let h = orientedH;

  if (cfg.aspectRatio === 'original') {
    if (cfg.resolution !== 'source') {
      const ratio = orientedW / Math.max(1, orientedH);
      if (orientedW >= orientedH) {
        h = baseShort;
        w = baseShort * ratio;
      } else {
        w = baseShort;
        h = baseShort / ratio;
      }
    }
  } else if (cfg.aspectRatio === '9:16') {
    w = baseShort;
    h = (baseShort * 16) / 9;
  } else if (cfg.aspectRatio === '16:9') {
    h = baseShort;
    w = (baseShort * 16) / 9;
  } else if (cfg.aspectRatio === '1:1') {
    w = baseShort;
    h = baseShort;
  } else if (cfg.aspectRatio === '4:5') {
    w = baseShort;
    h = (baseShort * 5) / 4;
  } else if (cfg.aspectRatio === 'custom') {
    w = cfg.customWidth || orientedW;
    h = cfg.customHeight || orientedH;
  }

  const toEven = (n: number) => {
    const r = Math.max(128, Math.round(n));
    return r % 2 === 0 ? r : r + 1;
  };
  return { outW: toEven(w), outH: toEven(h) };
}

const DIRECTION_GRID: Array<WatermarkCorner | null> = [
  'top-left',
  'top',
  'top-right',
  'left',
  null,
  'right',
  'bottom-left',
  'bottom',
  'bottom-right',
];

export const VideoFramePanel: React.FC<VideoFramePanelProps> = ({
  metadata,
  videoSize,
  onVideoSizeChange,
  logos,
  watermark,
  isUploadingLogo,
  logoError,
  onUploadLogo,
  onDeleteLogo,
  onWatermarkChange,
  trimStart,
  trimEnd,
  currentTime,
  loopTrimRange,
  onTrimChange,
  onToggleLoopTrim,
  t,
}) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const srcW = metadata?.width || 1280;
  const srcH = metadata?.height || 720;
  const duration = metadata?.duration || 0;
  const { outW, outH } = computeTargetDimensions(srcW, srcH, videoSize);

  const activePlatform: WatermarkPlatform = watermark.platform || 'standard';

  const cornerLabel = (id: WatermarkCorner) => {
    switch (id) {
      case 'top-left':
        return t.cornerTopLeft;
      case 'top':
        return t.cornerTop;
      case 'top-right':
        return t.cornerTopRight;
      case 'left':
        return t.cornerLeft;
      case 'right':
        return t.cornerRight;
      case 'bottom-left':
        return t.cornerBottomLeft;
      case 'bottom':
        return t.cornerBottom;
      case 'bottom-right':
        return t.cornerBottomRight;
    }
  };

  const handleSelectCorner = (corner: WatermarkCorner, platformOverride?: WatermarkPlatform) => {
    const plat = platformOverride || activePlatform;
    const coords = getCornerSafeCoords(corner, plat);
    onWatermarkChange({
      enabled: true,
      corner,
      platform: plat,
      showSafeGuide: plat !== 'standard',
      xRatio: coords.xRatio,
      yRatio: coords.yRatio,
    });
  };

  const handleSelectPlatform = (plat: WatermarkPlatform) => {
    const targetDirection: WatermarkCorner =
      watermark.corner !== 'custom' ? watermark.corner : 'top-right';
    const coords = getCornerSafeCoords(targetDirection, plat);
    onWatermarkChange({
      enabled: true,
      platform: plat,
      corner: targetDirection,
      showSafeGuide: plat !== 'standard',
      xRatio: coords.xRatio,
      yRatio: coords.yRatio,
    });
  };

  const handleAutoDetectPlatform = () => {
    const inferred = inferPlatformFromFrame(videoSize.aspectRatio, outW, outH);
    const targetDirection: WatermarkCorner =
      watermark.corner !== 'custom' ? watermark.corner : 'top-right';
    const coords = getCornerSafeCoords(targetDirection, inferred);
    onWatermarkChange({
      enabled: true,
      platform: inferred,
      corner: targetDirection,
      showSafeGuide: true,
      xRatio: coords.xRatio,
      yRatio: coords.yRatio,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Video Size, Aspect Ratio, Fit & Rotation */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Maximize2 className="w-4 h-4 text-zinc-900 dark:text-zinc-100 shrink-0" />
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{t.videoSizeTitle}</h3>
          </div>
          <span className="text-xs font-mono-tabular text-zinc-500 dark:text-zinc-400">
            {outW} × {outH}
          </span>
        </div>

        {/* Aspect Ratio Selector */}
        <div>
          <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            {t.aspectRatioLabel}
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'original', label: t.ratioOriginal },
                { id: '9:16', label: '9:16' },
                { id: '16:9', label: '16:9' },
                { id: '1:1', label: '1:1' },
                { id: '4:5', label: '4:5' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onVideoSizeChange({ aspectRatio: opt.id })}
                className={`min-h-[40px] px-2 rounded-lg text-xs font-medium border transition whitespace-nowrap ${
                  videoSize.aspectRatio === opt.id
                    ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                    : 'bg-zinc-50 dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Width / Height Inputs */}
        {videoSize.aspectRatio === 'custom' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                {t.customWidthLabel}
              </label>
              <input
                type="number"
                min={128}
                max={3840}
                step={2}
                value={videoSize.customWidth}
                onChange={(e) => onVideoSizeChange({ customWidth: Number(e.target.value) || 1080 })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-xs font-mono-tabular text-zinc-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                {t.customHeightLabel}
              </label>
              <input
                type="number"
                min={128}
                max={3840}
                step={2}
                value={videoSize.customHeight}
                onChange={(e) => onVideoSizeChange({ customHeight: Number(e.target.value) || 1920 })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-xs font-mono-tabular text-zinc-950 dark:text-white"
              />
            </div>
          </div>
        )}

        {/* Framing Fit Mode */}
        <div>
          <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            {t.fitModeLabel}
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#09090B] border border-zinc-200 dark:border-zinc-800">
            {(
              [
                { id: 'contain', label: t.fitContain },
                { id: 'cover', label: t.fitCover },
                { id: 'stretch', label: t.fitStretch },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => onVideoSizeChange({ fitMode: mode.id })}
                className={`min-h-[38px] rounded-md text-xs font-medium transition whitespace-nowrap ${
                  videoSize.fitMode === mode.id
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Resolution & Rotation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {videoSize.aspectRatio !== 'custom' && (
            <div>
              <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                {t.resolutionLabel}
              </span>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#09090B] border border-zinc-200 dark:border-zinc-800">
                {(
                  [
                    { id: 'source', label: t.resSource },
                    { id: '1080', label: '1080p' },
                    { id: '720', label: '720p' },
                    { id: '480', label: '480p' },
                  ] as const
                ).map((resOpt) => (
                  <button
                    key={resOpt.id}
                    type="button"
                    onClick={() => onVideoSizeChange({ resolution: resOpt.id })}
                    className={`min-h-[36px] rounded-md text-[11px] font-mono-tabular font-medium transition ${
                      videoSize.resolution === resOpt.id
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {resOpt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
              {t.rotationLabel}
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#09090B] border border-zinc-200 dark:border-zinc-800">
              {([0, 90, 180, 270] as const).map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => onVideoSizeChange({ rotation: deg })}
                  className={`min-h-[36px] rounded-md text-[11px] font-mono-tabular font-medium transition flex items-center justify-center gap-0.5 ${
                    videoSize.rotation === deg
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {deg === 0 ? '0°' : (
                    <>
                      <RotateCw className="w-2.5 h-2.5" />
                      {deg}°
                    </>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Video Trim / Cut Section */}
      {metadata && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scissors className="w-4 h-4 text-zinc-900 dark:text-zinc-100 shrink-0" />
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{t.videoTrimTitle}</h3>
            </div>
            <span className="text-xs font-mono-tabular text-zinc-500 dark:text-zinc-400">
              {(trimEnd - trimStart).toFixed(2)}s
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] p-2.5">
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.trimIn}</div>
              <div className="text-sm font-mono-tabular font-semibold text-zinc-950 dark:text-white mt-0.5">
                {formatTimecode(trimStart)}
              </div>
              <button
                type="button"
                onClick={() => onTrimChange(Math.min(currentTime, trimEnd - 0.5), trimEnd)}
                className="mt-2 w-full min-h-[36px] px-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition"
              >
                {t.setInPlayhead}
              </button>
            </div>

            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] p-2.5">
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.trimOut}</div>
              <div className="text-sm font-mono-tabular font-semibold text-zinc-950 dark:text-white mt-0.5">
                {formatTimecode(trimEnd)}
              </div>
              <button
                type="button"
                onClick={() => onTrimChange(trimStart, Math.max(currentTime, trimStart + 0.5))}
                className="mt-2 w-full min-h-[36px] px-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition"
              >
                {t.setOutPlayhead}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLoopTrim}
              className={`flex-1 min-h-[40px] px-3 rounded-lg text-xs font-medium border transition ${
                loopTrimRange
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {t.loopTrim}
            </button>
            {(trimStart > 0 || trimEnd < duration - 0.05) && (
              <button
                type="button"
                onClick={() => onTrimChange(0, duration)}
                className="min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t.resetTrim}
              </button>
            )}
          </div>
        </div>
      )}
      {/* PNG Logo Watermark Controls */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ImageIcon className="w-4 h-4 text-zinc-900 dark:text-zinc-100 shrink-0" />
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white truncate">{t.watermarkTitle}</h3>
          </div>
          <button
            type="button"
            disabled={isUploadingLogo}
            onClick={() => logoInputRef.current?.click()}
            className="min-h-[38px] px-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {isUploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            {isUploadingLogo ? t.uploadingLogo : t.uploadLogoBtn}
          </button>
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/webp,image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onUploadLogo(file);
                e.target.value = '';
              }
            }}
          />
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{t.logoHint}</p>

        {logoError && (
          <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {logoError}
          </div>
        )}

        {/* Uploaded Transparent PNG Logos */}
        {logos.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {logos.map((logo) => {
              const isSelected = watermark.logoId === logo.id;
              return (
                <div
                  key={logo.id}
                  onClick={() => onWatermarkChange({ logoId: logo.id, enabled: true })}
                  className={`rounded-lg border p-2 flex items-center justify-between gap-2 cursor-pointer transition ${
                    isSelected
                      ? 'border-zinc-950 dark:border-white bg-zinc-100 dark:bg-zinc-900'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-10 h-10 rounded border border-zinc-300 dark:border-zinc-700 shrink-0 flex items-center justify-center p-1 overflow-hidden"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, rgba(120,120,128,0.18) 25%, transparent 25%), linear-gradient(-45deg, rgba(120,120,128,0.18) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(120,120,128,0.18) 75%), linear-gradient(-45deg, transparent 75%, rgba(120,120,128,0.18) 75%)',
                        backgroundSize: '12px 12px',
                        backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
                      }}
                    >
                      <img src={logo.fileUrl} alt={logo.name} className="max-w-full max-h-full object-contain" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {logo.name}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400">
                        {logo.width}×{logo.height}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteLogo(logo.id);
                    }}
                    className="min-h-[34px] min-w-[34px] rounded-md text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 flex items-center justify-center transition shrink-0"
                    aria-label="Delete logo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Watermark Placement (8 Directions), Safe Zones, Size & Opacity — always accessible */}
        <div className="flex flex-col gap-3.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          {!watermark.logoId && (
            <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-[11px] text-zinc-600 dark:text-zinc-400">
              {t.noLogoUploadedPreviewHint}
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onWatermarkChange({ enabled: !watermark.enabled })}
              className={`w-full min-h-[40px] px-3 rounded-lg border text-xs font-medium transition flex items-center justify-center gap-2 ${
                watermark.enabled
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                  : 'bg-zinc-50 dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
              }`}
            >
              {watermark.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {t.enableWatermarkLabel}
            </button>
          </div>

            {watermark.enabled && (
              <>
                {/* Platform Safe-Zone Selector */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      {t.platformSafeZoneLabel}
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoDetectPlatform}
                      className="min-h-[30px] px-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] hover:border-zinc-500 text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1 transition"
                    >
                      <Sparkles className="w-3 h-3" />
                      {t.autoPlaceSafeBtn}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'standard', label: t.platformStandard },
                        { id: 'instagram_reels', label: t.platformReels },
                        { id: 'tiktok', label: t.platformTikTok },
                        { id: 'youtube_shorts', label: t.platformShorts },
                        { id: 'instagram_feed', label: t.platformIgFeed },
                        { id: 'youtube_landscape', label: t.platformYtLandscape },
                      ] as const
                    ).map((platOpt) => (
                      <button
                        key={platOpt.id}
                        type="button"
                        onClick={() => handleSelectPlatform(platOpt.id)}
                        className={`min-h-[36px] px-2 rounded-lg text-[11px] font-medium border transition truncate ${
                          activePlatform === platOpt.id
                            ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                            : 'bg-zinc-50 dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                      >
                        {platOpt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 8-Direction Spatial Picker (User Explicitly Picks Direction) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      {t.logoCornerLabel}
                    </span>
                    {watermark.corner === 'custom' && (
                      <span className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400">
                        {t.cornerCustom} ({Math.round(watermark.xRatio * 100)}%, {Math.round(watermark.yRatio * 100)}%)
                      </span>
                    )}
                  </div>
                  <div dir="ltr" className="grid grid-cols-3 gap-1.5">
                    {DIRECTION_GRID.map((dirId) => {
                      if (!dirId) {
                        return (
                          <div
                            key="center-frame"
                            className="min-h-[38px] rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-[#09090B]/50 flex items-center justify-center text-[10px] font-mono-tabular text-zinc-400 dark:text-zinc-500 select-none"
                          >
                            {outW}×{outH}
                          </div>
                        );
                      }
                      const isActive = watermark.corner === dirId;
                      return (
                        <button
                          key={dirId}
                          type="button"
                          onClick={() => handleSelectCorner(dirId)}
                          className={`min-h-[38px] px-2 rounded-lg text-[11px] font-medium border transition truncate ${
                            isActive
                              ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                              : 'bg-zinc-50 dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                          }`}
                        >
                          {cornerLabel(dirId)}
                        </button>
                      );
                    })}
                  </div>

                  {activePlatform !== 'standard' && (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-2">
                      <span className="text-[11px] text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                        <Crosshair className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.lockedFullVideoHint}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onWatermarkChange({ showSafeGuide: watermark.showSafeGuide === false ? true : false })
                        }
                        className={`text-[11px] font-semibold px-2 py-1 rounded border shrink-0 transition ${
                          watermark.showSafeGuide !== false
                            ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                            : 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {t.showSafeGuideLabel}
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-zinc-600 dark:text-zinc-400">{t.logoSizeLabel}</span>
                      <span className="font-mono-tabular text-zinc-900 dark:text-zinc-100">
                        {watermark.sizePct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={45}
                      step={1}
                      value={watermark.sizePct}
                      onChange={(e) => onWatermarkChange({ sizePct: Number(e.target.value) })}
                      className="w-full accent-zinc-950 dark:accent-white"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-zinc-600 dark:text-zinc-400">{t.logoOpacityLabel}</span>
                      <span className="font-mono-tabular text-zinc-900 dark:text-zinc-100">
                        {Math.round(watermark.opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={Math.round(watermark.opacity * 100)}
                      onChange={(e) => onWatermarkChange({ opacity: Number(e.target.value) / 100 })}
                      className="w-full accent-zinc-950 dark:accent-white"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.dragLogoHint}</p>
              </>
            )}
        </div>
      </div>
    </div>
  );
};
