import type { VideoSizeConfig, WatermarkCorner, WatermarkPlatform } from '../types';

export interface SafeZoneRegion {
  id: string;
  labelKey: 'uiTopBar' | 'uiActions' | 'uiCaption' | 'uiPlayerBar';
  topPct: number;
  leftPct: number;
  widthPct: number;
  heightPct: number;
}

export interface PlatformSafeProfile {
  id: WatermarkPlatform;
  positions: Record<WatermarkCorner, { xRatio: number; yRatio: number }>;
  regions: SafeZoneRegion[];
}

export const PLATFORM_SAFE_PROFILES: Record<WatermarkPlatform, PlatformSafeProfile> = {
  standard: {
    id: 'standard',
    positions: {
      'top-left': { xRatio: 0.04, yRatio: 0.04 },
      top: { xRatio: 0.5, yRatio: 0.04 },
      'top-right': { xRatio: 0.96, yRatio: 0.04 },
      left: { xRatio: 0.04, yRatio: 0.5 },
      right: { xRatio: 0.96, yRatio: 0.5 },
      'bottom-left': { xRatio: 0.04, yRatio: 0.96 },
      bottom: { xRatio: 0.5, yRatio: 0.96 },
      'bottom-right': { xRatio: 0.96, yRatio: 0.96 },
    },
    regions: [],
  },
  instagram_reels: {
    id: 'instagram_reels',
    positions: {
      'top-left': { xRatio: 0.05, yRatio: 0.11 },
      top: { xRatio: 0.5, yRatio: 0.11 },
      'top-right': { xRatio: 0.95, yRatio: 0.11 },
      left: { xRatio: 0.05, yRatio: 0.46 },
      right: { xRatio: 0.80, yRatio: 0.44 },
      'bottom-left': { xRatio: 0.05, yRatio: 0.71 },
      bottom: { xRatio: 0.44, yRatio: 0.71 },
      'bottom-right': { xRatio: 0.80, yRatio: 0.55 },
    },
    regions: [
      { id: 'ig-top', labelKey: 'uiTopBar', topPct: 0, leftPct: 0, widthPct: 100, heightPct: 9 },
      { id: 'ig-actions', labelKey: 'uiActions', topPct: 54, leftPct: 83, widthPct: 17, heightPct: 42 },
      { id: 'ig-caption', labelKey: 'uiCaption', topPct: 75, leftPct: 0, widthPct: 82, heightPct: 25 },
    ],
  },
  tiktok: {
    id: 'tiktok',
    positions: {
      'top-left': { xRatio: 0.05, yRatio: 0.12 },
      top: { xRatio: 0.5, yRatio: 0.12 },
      'top-right': { xRatio: 0.94, yRatio: 0.12 },
      left: { xRatio: 0.05, yRatio: 0.45 },
      right: { xRatio: 0.79, yRatio: 0.42 },
      'bottom-left': { xRatio: 0.05, yRatio: 0.68 },
      bottom: { xRatio: 0.44, yRatio: 0.68 },
      'bottom-right': { xRatio: 0.79, yRatio: 0.51 },
    },
    regions: [
      { id: 'tt-top', labelKey: 'uiTopBar', topPct: 0, leftPct: 0, widthPct: 100, heightPct: 10 },
      { id: 'tt-actions', labelKey: 'uiActions', topPct: 50, leftPct: 82, widthPct: 18, heightPct: 46 },
      { id: 'tt-caption', labelKey: 'uiCaption', topPct: 72, leftPct: 0, widthPct: 81, heightPct: 28 },
    ],
  },
  youtube_shorts: {
    id: 'youtube_shorts',
    positions: {
      'top-left': { xRatio: 0.05, yRatio: 0.10 },
      top: { xRatio: 0.5, yRatio: 0.11 },
      'top-right': { xRatio: 0.91, yRatio: 0.12 },
      left: { xRatio: 0.05, yRatio: 0.46 },
      right: { xRatio: 0.81, yRatio: 0.44 },
      'bottom-left': { xRatio: 0.05, yRatio: 0.73 },
      bottom: { xRatio: 0.45, yRatio: 0.73 },
      'bottom-right': { xRatio: 0.81, yRatio: 0.54 },
    },
    regions: [
      { id: 'yts-top', labelKey: 'uiTopBar', topPct: 0, leftPct: 0, widthPct: 100, heightPct: 9 },
      { id: 'yts-actions', labelKey: 'uiActions', topPct: 52, leftPct: 83, widthPct: 17, heightPct: 44 },
      { id: 'yts-caption', labelKey: 'uiCaption', topPct: 76, leftPct: 0, widthPct: 82, heightPct: 24 },
    ],
  },
  instagram_feed: {
    id: 'instagram_feed',
    positions: {
      'top-left': { xRatio: 0.045, yRatio: 0.05 },
      top: { xRatio: 0.5, yRatio: 0.05 },
      'top-right': { xRatio: 0.955, yRatio: 0.05 },
      left: { xRatio: 0.045, yRatio: 0.5 },
      right: { xRatio: 0.955, yRatio: 0.5 },
      'bottom-left': { xRatio: 0.045, yRatio: 0.91 },
      bottom: { xRatio: 0.5, yRatio: 0.91 },
      'bottom-right': { xRatio: 0.89, yRatio: 0.89 },
    },
    regions: [
      { id: 'igf-bottom', labelKey: 'uiActions', topPct: 89, leftPct: 86, widthPct: 14, heightPct: 11 },
    ],
  },
  youtube_landscape: {
    id: 'youtube_landscape',
    positions: {
      'top-left': { xRatio: 0.04, yRatio: 0.05 },
      top: { xRatio: 0.5, yRatio: 0.05 },
      'top-right': { xRatio: 0.95, yRatio: 0.05 },
      left: { xRatio: 0.04, yRatio: 0.5 },
      right: { xRatio: 0.95, yRatio: 0.5 },
      'bottom-left': { xRatio: 0.04, yRatio: 0.87 },
      bottom: { xRatio: 0.5, yRatio: 0.87 },
      'bottom-right': { xRatio: 0.93, yRatio: 0.85 },
    },
    regions: [
      { id: 'yt-bar', labelKey: 'uiPlayerBar', topPct: 89, leftPct: 0, widthPct: 100, heightPct: 11 },
    ],
  },
};

export function getCornerSafeCoords(
  corner: WatermarkCorner,
  platform: WatermarkPlatform = 'standard'
): { xRatio: number; yRatio: number } {
  const profile = PLATFORM_SAFE_PROFILES[platform] || PLATFORM_SAFE_PROFILES.standard;
  return profile.positions[corner];
}

export function inferPlatformFromFrame(
  aspectRatio: VideoSizeConfig['aspectRatio'],
  outW: number,
  outH: number
): WatermarkPlatform {
  if (aspectRatio === '9:16') return 'instagram_reels';
  if (aspectRatio === '4:5' || aspectRatio === '1:1') return 'instagram_feed';
  if (aspectRatio === '16:9') return 'youtube_landscape';
  const ratio = outW / Math.max(1, outH);
  if (ratio <= 0.72) return 'instagram_reels';
  if (ratio <= 1.15) return 'instagram_feed';
  return 'youtube_landscape';
}
