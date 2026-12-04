import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { getFontById } from './fonts.ts';
import { getLogoById } from './logos.ts';

const execFileAsync = promisify(execFile);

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

export interface WatermarkConfig {
  enabled: boolean;
  logoId: string | null;
  corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'custom';
  sizePct: number;
  opacity: number;
  xRatio: number;
  yRatio: number;
}

export interface ExportJob {
  jobId: string;
  projectId: string;
  format: 'mp4' | 'mkv';
  status: 'processing' | 'done' | 'error';
  progress: number;
  outputPath: string;
  filename: string;
  error?: string;
}

export const WORKSPACE_DIR = path.resolve(process.cwd(), '.tmp_workspace');
export const PROJECTS_DIR = path.join(WORKSPACE_DIR, 'projects');

const exportJobs = new Map<string, ExportJob>();

export function getProjectDir(projectId: string): string {
  const safe = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(PROJECTS_DIR, safe);
}

export function getProjectMetaPath(projectId: string): string {
  return path.join(getProjectDir(projectId), 'meta.json');
}

export interface StoredProjectMeta {
  projectId: string;
  sourcePath: string;
  audioPath: string | null;
  analysisAudioPath: string | null;
  metadata: VideoMetadata;
  waveform: number[];
}

export function loadProjectMeta(projectId: string): StoredProjectMeta | null {
  const metaPath = getProjectMetaPath(projectId);
  if (!fs.existsSync(metaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredProjectMeta;
  } catch {
    return null;
  }
}

export async function probeVideo(filePath: string, originalFilename: string): Promise<VideoMetadata> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);

  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string; size?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
    }>;
  };

  const videoStream = parsed.streams?.find((s) => s.codec_type === 'video');
  const audioStream = parsed.streams?.find((s) => s.codec_type === 'audio');

  let fps = 30;
  if (videoStream?.r_frame_rate) {
    const [num, den] = videoStream.r_frame_rate.split('/').map(Number);
    if (num && den) fps = Math.round((num / den) * 100) / 100;
  }

  const stat = fs.statSync(filePath);
  const duration = Number(parsed.format?.duration || 0) || 0;

  return {
    filename: originalFilename,
    duration,
    width: videoStream?.width || 1280,
    height: videoStream?.height || 720,
    fps,
    videoCodec: videoStream?.codec_name || 'h264',
    audioCodec: audioStream?.codec_name || null,
    hasAudio: Boolean(audioStream),
    fileSize: stat.size,
  };
}

export async function extractAudioAndWaveform(
  sourcePath: string,
  projectDir: string,
  hasAudio: boolean
): Promise<{ audioPath: string | null; analysisAudioPath: string | null; waveform: number[] }> {
  if (!hasAudio) {
    return {
      audioPath: null,
      analysisAudioPath: null,
      waveform: Array.from({ length: 240 }, () => 0.08),
    };
  }

  const audioPath = path.join(projectDir, 'audio.mp3');
  const analysisAudioPath = path.join(projectDir, 'audio_analysis.mp3');

  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    sourcePath,
    '-vn',
    '-acodec',
    'libmp3lame',
    '-b:a',
    '128k',
    audioPath,
  ]);

  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    audioPath,
    '-ac',
    '1',
    '-ar',
    '16000',
    '-b:a',
    '48k',
    analysisAudioPath,
  ]);

  // 240 high-resolution RMS waveform bars for precise manual dialogue syncing
  const waveform = await computeWaveformBars(analysisAudioPath, 240);

  return { audioPath, analysisAudioPath, waveform };
}

async function computeWaveformBars(audioPath: string, barCount: number): Promise<number[]> {
  return new Promise((resolve) => {
    const proc = spawn('ffmpeg', [
      '-v',
      'error',
      '-i',
      audioPath,
      '-ac',
      '1',
      '-ar',
      '4000',
      '-f',
      'f32le',
      'pipe:1',
    ]);

    const chunks: Buffer[] = [];
    proc.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    proc.on('close', () => {
      const raw = Buffer.concat(chunks);
      const totalSamples = Math.floor(raw.length / 4);
      if (totalSamples === 0) {
        resolve(Array.from({ length: barCount }, () => 0.1));
        return;
      }

      const samplesPerBar = Math.max(1, Math.floor(totalSamples / barCount));
      const bars: number[] = [];
      let maxVal = 0.0001;

      for (let i = 0; i < barCount; i++) {
        const start = i * samplesPerBar;
        const end = Math.min(totalSamples, start + samplesPerBar);
        let sumSq = 0;
        let count = 0;
        for (let s = start; s < end; s++) {
          const val = raw.readFloatLE(s * 4);
          sumSq += val * val;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        if (rms > maxVal) maxVal = rms;
        bars.push(rms);
      }

      const normalized = bars.map((b) => Math.max(0.06, Math.min(1, Math.round((b / maxVal) * 100) / 100)));
      resolve(normalized);
    });

    proc.on('error', () => {
      resolve(Array.from({ length: barCount }, () => 0.15));
    });
  });
}

function toEven(n: number): number {
  const rounded = Math.max(128, Math.round(n));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

export function resolveOutputDimensions(
  srcWidth: number,
  srcHeight: number,
  sizeConfig?: VideoSizeConfig
): { outW: number; outH: number; rotation: 0 | 90 | 180 | 270; fitMode: 'contain' | 'cover' | 'stretch' } {
  const rotation = sizeConfig?.rotation ?? 0;
  const orientedW = rotation === 90 || rotation === 270 ? srcHeight : srcWidth;
  const orientedH = rotation === 90 || rotation === 270 ? srcWidth : srcHeight;

  if (!sizeConfig) {
    return { outW: toEven(orientedW), outH: toEven(orientedH), rotation, fitMode: 'contain' };
  }

  const baseShort =
    sizeConfig.resolution === '1080'
      ? 1080
      : sizeConfig.resolution === '720'
        ? 720
        : sizeConfig.resolution === '480'
          ? 480
          : Math.min(orientedW, orientedH);

  let targetW = orientedW;
  let targetH = orientedH;

  if (sizeConfig.aspectRatio === 'original') {
    if (sizeConfig.resolution !== 'source') {
      const ratio = orientedW / Math.max(1, orientedH);
      if (orientedW >= orientedH) {
        targetH = baseShort;
        targetW = baseShort * ratio;
      } else {
        targetW = baseShort;
        targetH = baseShort / ratio;
      }
    }
  } else if (sizeConfig.aspectRatio === '9:16') {
    targetW = baseShort;
    targetH = (baseShort * 16) / 9;
  } else if (sizeConfig.aspectRatio === '16:9') {
    targetH = baseShort;
    targetW = (baseShort * 16) / 9;
  } else if (sizeConfig.aspectRatio === '1:1') {
    targetW = baseShort;
    targetH = baseShort;
  } else if (sizeConfig.aspectRatio === '4:5') {
    targetW = baseShort;
    targetH = (baseShort * 5) / 4;
  } else if (sizeConfig.aspectRatio === 'custom') {
    targetW = sizeConfig.customWidth || orientedW;
    targetH = sizeConfig.customHeight || orientedH;
  }

  return {
    outW: toEven(targetW),
    outH: toEven(targetH),
    rotation,
    fitMode: sizeConfig.fitMode || 'contain',
  };
}

function hexToAssColor(hex: string, alpha = 0): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = full.slice(0, 2).toUpperCase();
  const g = full.slice(2, 4).toUpperCase();
  const b = full.slice(4, 6).toUpperCase();
  const a = Math.max(0, Math.min(255, Math.round(alpha)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `&H${a}${b}${g}${r}`;
}

function formatAssTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const cs = Math.floor((clamped - Math.floor(clamped)) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function formatSrtTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildSrtContent(segments: SubtitleSegment[], trimStart = 0, trimEnd?: number): string {
  const filtered = segments
    .filter((seg) => {
      if (trimEnd !== undefined && seg.startTime >= trimEnd) return false;
      if (seg.endTime <= trimStart) return false;
      return seg.persianText.trim().length > 0;
    })
    .map((seg) => ({
      ...seg,
      startTime: Math.max(0, seg.startTime - trimStart),
      endTime: Math.max(0.1, (trimEnd !== undefined ? Math.min(seg.endTime, trimEnd) : seg.endTime) - trimStart),
    }));

  return filtered
    .map((seg, idx) => `${idx + 1}\n${formatSrtTime(seg.startTime)} --> ${formatSrtTime(seg.endTime)}\n\u202B${seg.persianText.trim()}\u202C`)
    .join('\n\n');
}

export function buildAssContent(
  segments: SubtitleSegment[],
  style: SubtitleStyle,
  videoWidth: number,
  videoHeight: number,
  fontFamily: string,
  trimStart = 0,
  trimEnd?: number
): string {
  const playResX = videoWidth || 1280;
  const playResY = videoHeight || 720;

  const scaledFontSize = Math.round(style.fontSize * (playResY / 720));
  const scaledMarginV = Math.round(style.marginV * (playResY / 720));
  const scaledOutline = Math.max(0, Math.round(style.outlineWidth * (playResY / 720)));

  const alignment = style.position === 'top' ? 8 : style.position === 'middle' ? 5 : 2;
  const borderStyle = style.backgroundStyle === 'box' ? 3 : 1;
  const shadowDepth = style.backgroundStyle === 'shadow' ? Math.max(2, Math.round(2 * (playResY / 720))) : 0;

  const primaryColour = hexToAssColor(style.primaryColor, 0);
  const outlineColour =
    style.backgroundStyle === 'box'
      ? hexToAssColor('#000000', Math.round((1 - style.backgroundOpacity) * 255))
      : hexToAssColor(style.outlineColor, 0);
  const backColour =
    style.backgroundStyle === 'box'
      ? hexToAssColor('#000000', Math.round((1 - style.backgroundOpacity) * 255))
      : hexToAssColor('#000000', 110);

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${playResX}
PlayResY: ${playResY}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: PersianDefault,${fontFamily},${scaledFontSize},${primaryColour},${primaryColour},${outlineColour},${backColour},${style.bold ? -1 : 0},0,0,0,100,100,0,0,${borderStyle},${style.backgroundStyle === 'box' ? Math.max(8, scaledOutline * 2) : scaledOutline},${shadowDepth},${alignment},40,40,${scaledMarginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines = segments
    .filter((seg) => {
      if (trimEnd !== undefined && seg.startTime >= trimEnd) return false;
      if (seg.endTime <= trimStart) return false;
      return seg.persianText.trim().length > 0;
    })
    .map((seg) => {
      const start = Math.max(0, seg.startTime - trimStart);
      const rawEnd = trimEnd !== undefined ? Math.min(seg.endTime, trimEnd) : seg.endTime;
      const end = Math.max(start + 0.15, rawEnd - trimStart);
      const text = seg.persianText
        .trim()
        .split('\n')
        .map((line) => `\u202B${line.trim()}\u202C`)
        .join('\\N');
      return `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},PersianDefault,,0,0,0,,${text}`;
    });

  return '\uFEFF' + header + lines.join('\n') + '\n';
}

function escapeFfmpegFilterPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

export function startHardcodeExport(params: {
  projectId: string;
  meta: StoredProjectMeta;
  format: 'mp4' | 'mkv';
  segments: SubtitleSegment[];
  style: SubtitleStyle;
  videoSize?: VideoSizeConfig;
  watermark?: WatermarkConfig;
  trimStart: number;
  trimEnd: number;
}): ExportJob {
  const { projectId, meta, format, segments, style, videoSize, watermark, trimStart, trimEnd } = params;
  const projectDir = getProjectDir(projectId);
  const exportsDir = path.join(projectDir, 'exports');
  fs.mkdirSync(exportsDir, { recursive: true });

  const jobId = `exp-${crypto.randomUUID().slice(0, 8)}`;
  const workDir = path.join(exportsDir, jobId);
  const fontsDir = path.join(workDir, 'fonts');
  fs.mkdirSync(fontsDir, { recursive: true });

  const selectedFont = getFontById(style.fontId);
  let fontFamily = 'Noto Sans Arabic';
  if (selectedFont && fs.existsSync(selectedFont.filePath)) {
    fontFamily = selectedFont.family;
    const copiedFontPath = path.join(fontsDir, path.basename(selectedFont.filePath));
    fs.copyFileSync(selectedFont.filePath, copiedFontPath);
  }

  const safeTrimStart = Math.max(0, Math.min(trimStart, meta.metadata.duration));
  const safeTrimEnd = Math.max(safeTrimStart + 0.5, Math.min(trimEnd || meta.metadata.duration, meta.metadata.duration));
  const exportDuration = Math.max(0.5, safeTrimEnd - safeTrimStart);

  const { outW, outH, rotation, fitMode } = resolveOutputDimensions(
    meta.metadata.width,
    meta.metadata.height,
    videoSize
  );

  const assContent = buildAssContent(
    segments,
    style,
    outW,
    outH,
    fontFamily,
    safeTrimStart,
    safeTrimEnd
  );
  const assPath = path.join(workDir, 'subtitles.ass');
  fs.writeFileSync(assPath, assContent, 'utf8');

  const baseName = path.basename(meta.metadata.filename, path.extname(meta.metadata.filename)) || 'video';
  const outFilename = `${baseName}_social_studio.${format}`;
  const outPath = path.join(exportsDir, `${jobId}.${format}`);

  const job: ExportJob = {
    jobId,
    projectId,
    format,
    status: 'processing',
    progress: 1,
    outputPath: outPath,
    filename: outFilename,
  };
  exportJobs.set(jobId, job);

  const vfSteps: string[] = [];
  if (rotation === 90) vfSteps.push('transpose=1');
  else if (rotation === 180) vfSteps.push('transpose=2,transpose=2');
  else if (rotation === 270) vfSteps.push('transpose=2');

  if (fitMode === 'cover') {
    vfSteps.push(`scale=${outW}:${outH}:force_original_aspect_ratio=increase`, `crop=${outW}:${outH}`);
  } else if (fitMode === 'stretch') {
    vfSteps.push(`scale=${outW}:${outH}`);
  } else {
    vfSteps.push(`scale=${outW}:${outH}:force_original_aspect_ratio=decrease`, `pad=${outW}:${outH}:(ow-iw)/2:(oh-ih)/2:black`);
  }

  vfSteps.push('setsar=1');

  const assEscaped = escapeFfmpegFilterPath(assPath);
  const fontsEscaped = escapeFfmpegFilterPath(fontsDir);

  const activeLogo = watermark?.enabled && watermark.logoId ? getLogoById(watermark.logoId) : undefined;

  const args: string[] = [
    '-y',
    '-ss',
    safeTrimStart.toFixed(3),
    '-to',
    safeTrimEnd.toFixed(3),
    '-i',
    meta.sourcePath,
  ];

  if (activeLogo && fs.existsSync(activeLogo.filePath)) {
    const sizePct = Math.max(4, Math.min(60, Number(watermark?.sizePct) || 15));
    const logoW = Math.max(16, Math.round(outW * (sizePct / 100)));
    const opacity = Math.max(0.1, Math.min(1, Number(watermark?.opacity) ?? 0.9));
    const xRatio = Math.max(0, Math.min(1, Number(watermark?.xRatio) ?? 0.96));
    const yRatio = Math.max(0, Math.min(1, Number(watermark?.yRatio) ?? 0.04));

    const filterComplex = [
      `[0:v]${vfSteps.join(',')}[base]`,
      `[1:v]format=rgba,colorchannelmixer=aa=${opacity.toFixed(2)},scale=${logoW}:-1[wm]`,
      `[base][wm]overlay=x=(W-w)*${xRatio.toFixed(4)}:y=(H-h)*${yRatio.toFixed(4)}:format=auto[watermarked]`,
      `[watermarked]ass='${assEscaped}':fontsdir='${fontsEscaped}'[vout]`,
    ].join(';');

    args.push('-i', activeLogo.filePath, '-filter_complex', filterComplex, '-map', '[vout]');
    if (meta.metadata.hasAudio) {
      args.push('-map', '0:a?');
    }
  } else {
    vfSteps.push(`ass='${assEscaped}':fontsdir='${fontsEscaped}'`);
    args.push('-vf', vfSteps.join(','));
  }

  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p');

  if (meta.metadata.hasAudio) {
    args.push('-c:a', 'aac', '-b:a', '192k');
  } else {
    args.push('-an');
  }

  if (format === 'mp4') {
    args.push('-movflags', '+faststart', '-f', 'mp4', outPath);
  } else {
    args.push('-f', 'matroska', outPath);
  }

  const proc = spawn('ffmpeg', args);
  let stderrTail = '';

  proc.stderr.on('data', (chunk: Buffer) => {
    const text = chunk.toString();
    stderrTail = (stderrTail + text).slice(-2000);
    const match = text.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (match) {
      const h = Number(match[1]);
      const m = Number(match[2]);
      const s = Number(match[3]);
      const currentSec = h * 3600 + m * 60 + s;
      const pct = Math.min(98, Math.max(2, Math.round((currentSec / exportDuration) * 100)));
      job.progress = pct;
    }
  });

  proc.on('close', (code) => {
    if (code === 0 && fs.existsSync(outPath)) {
      job.status = 'done';
      job.progress = 100;
    } else {
      job.status = 'error';
      job.error = `FFmpeg failed (code ${code}): ${stderrTail.slice(-300)}`;
    }
  });

  proc.on('error', (err) => {
    job.status = 'error';
    job.error = err.message;
  });

  return job;
}

export function getExportJob(jobId: string): ExportJob | undefined {
  return exportJobs.get(jobId);
}
