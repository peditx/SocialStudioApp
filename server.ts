import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  analyzeWithProviderRouting,
  fetchModelsForSavedProvider,
  fetchRemoteModels,
  runDirectorChatWithRouting,
  testCustomProviderConnection,
} from './server/aiRouter.ts';
import { deleteCustomFont, getFontById, listAllFonts, saveUploadedFont } from './server/fonts.ts';
import { deleteLogo, getLogoById, listLogos, saveUploadedLogo } from './server/logos.ts';
import {
  addCustomProvider,
  deleteCustomProvider,
  listPublicProviders,
  moveCustomProvider,
  updateCustomProvider,
  type ProviderKind,
} from './server/providers.ts';
import {
  applyGitHubUpdate,
  checkGitHubForUpdates,
  getUpdateStatusSummary,
  saveUpdatePrefs,
} from './server/updater.ts';
import {
  buildAssContent,
  buildSrtContent,
  extractAudioAndWaveform,
  getExportJob,
  getProjectDir,
  getProjectMetaPath,
  loadProjectMeta,
  PROJECTS_DIR,
  probeVideo,
  startHardcodeExport,
  type StoredProjectMeta,
  type SubtitleSegment,
  type SubtitleStyle,
  type VideoSizeConfig,
  type WatermarkConfig,
  resolveOutputDimensions,
} from './server/media.ts';

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '10mb' }));

fs.mkdirSync(PROJECTS_DIR, { recursive: true });

const uploadVideo = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const tmpDir = path.join(PROJECTS_DIR, '_incoming');
      fs.mkdirSync(tmpDir, { recursive: true });
      cb(null, tmpDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '.mp4';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 500 * 1024 * 1024 },
});

const uploadFont = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const uploadLogo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function streamFileWithRange(req: express.Request, res: express.Response, filePath: string, contentType: string, downloadName?: string) {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (downloadName) {
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(downloadName)}"`);
  }

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || start >= fileSize) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const clampedEnd = Math.min(end, fileSize - 1);
    const chunkSize = clampedEnd - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${clampedEnd}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath, { start, end: clampedEnd }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// --- Font Management APIs ---
app.get('/api/fonts', (_req, res) => {
  const fonts = listAllFonts().map((f) => ({
    id: f.id,
    name: f.name,
    family: f.family,
    originalFormat: f.originalFormat,
    isCustom: f.isCustom,
    fileUrl: `/api/fonts/${f.id}/file`,
  }));
  res.json({ fonts });
});

app.post('/api/fonts/upload', uploadFont.single('font'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No font file provided.' });
      return;
    }
    const displayName = typeof req.body?.name === 'string' ? req.body.name : undefined;
    const saved = await saveUploadedFont(req.file.buffer, req.file.originalname, displayName);
    res.json({
      font: {
        id: saved.id,
        name: saved.name,
        family: saved.family,
        originalFormat: saved.originalFormat,
        isCustom: saved.isCustom,
        fileUrl: `/api/fonts/${saved.id}/file`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process font upload.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/fonts/:id', (req, res) => {
  const deleted = deleteCustomFont(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: 'Custom font not found.' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/fonts/:id/file', (req, res) => {
  const font = getFontById(req.params.id);
  if (!font || !fs.existsSync(font.filePath)) {
    res.status(404).json({ error: 'Font file not found.' });
    return;
  }
  const mime =
    font.storedExt === 'otf'
      ? 'font/otf'
      : font.storedExt === 'ttc'
        ? 'font/collection'
        : 'font/ttf';
  res.setHeader('Cache-Control', 'public, max-age=31536000');
  res.setHeader('Content-Type', mime);
  fs.createReadStream(font.filePath).pipe(res);
});

// --- PNG Logo Watermark APIs ---
app.get('/api/logos', (_req, res) => {
  const logos = listLogos().map((l) => ({
    id: l.id,
    name: l.name,
    width: l.width,
    height: l.height,
    fileUrl: `/api/logos/${l.id}/file`,
  }));
  res.json({ logos });
});

app.post('/api/logos/upload', uploadLogo.single('logo'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No PNG logo file provided.' });
      return;
    }
    const saved = await saveUploadedLogo(req.file.buffer, req.file.originalname);
    res.json({
      logo: {
        id: saved.id,
        name: saved.name,
        width: saved.width,
        height: saved.height,
        fileUrl: `/api/logos/${saved.id}/file`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process PNG logo.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/logos/:id', (req, res) => {
  const deleted = deleteLogo(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: 'Logo not found.' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/logos/:id/file', (req, res) => {
  const logo = getLogoById(req.params.id);
  if (!logo || !fs.existsSync(logo.filePath)) {
    res.status(404).json({ error: 'Logo file not found.' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=31536000');
  res.setHeader('Content-Type', 'image/png');
  fs.createReadStream(logo.filePath).pipe(res);
});

// --- Video Project Upload & Audio Extraction ---
app.post('/api/projects/upload', uploadVideo.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a video file.' });
      return;
    }

    const projectId = `proj-${crypto.randomUUID().slice(0, 10)}`;
    const projectDir = getProjectDir(projectId);
    fs.mkdirSync(projectDir, { recursive: true });

    const ext = path.extname(req.file.originalname).toLowerCase() || '.mp4';
    const sourcePath = path.join(projectDir, `source${ext}`);
    fs.renameSync(req.file.path, sourcePath);

    const metadata = await probeVideo(sourcePath, req.file.originalname);
    const { audioPath, analysisAudioPath, waveform } = await extractAudioAndWaveform(
      sourcePath,
      projectDir,
      metadata.hasAudio
    );

    const stored: StoredProjectMeta = {
      projectId,
      sourcePath,
      audioPath,
      analysisAudioPath,
      metadata,
      waveform,
    };
    fs.writeFileSync(getProjectMetaPath(projectId), JSON.stringify(stored, null, 2), 'utf8');

    res.json({
      projectId,
      metadata,
      videoUrl: `/api/projects/${projectId}/video`,
      audioUrl: audioPath ? `/api/projects/${projectId}/audio` : null,
      waveform,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process uploaded video.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/projects/:id/video', (req, res) => {
  const meta = loadProjectMeta(req.params.id);
  if (!meta) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const ext = path.extname(meta.sourcePath).toLowerCase();
  const contentType =
    ext === '.mkv'
      ? 'video/x-matroska'
      : ext === '.webm'
        ? 'video/webm'
        : ext === '.mov'
          ? 'video/quicktime'
          : 'video/mp4';
  streamFileWithRange(req, res, meta.sourcePath, contentType);
});

app.get('/api/projects/:id/audio', (req, res) => {
  const meta = loadProjectMeta(req.params.id);
  if (!meta || !meta.audioPath) {
    res.status(404).json({ error: 'Extracted audio not available.' });
    return;
  }
  const baseName = path.basename(meta.metadata.filename, path.extname(meta.metadata.filename)) || 'audio';
  const downloadName = req.query.download === '1' ? `${baseName}_audio.mp3` : undefined;
  streamFileWithRange(req, res, meta.audioPath, 'audio/mpeg', downloadName);
});

// --- Multi-Provider AI Management APIs ---
app.get('/api/providers', (_req, res) => {
  res.json({ providers: listPublicProviders() });
});

app.post('/api/providers', async (req, res) => {
  try {
    const { name, kind, baseUrl, model, whisperModel, availableModels, apiKey } = req.body as {
      name?: string;
      kind?: Exclude<ProviderKind, 'builtin_gemini'>;
      baseUrl?: string;
      model?: string;
      whisperModel?: string;
      availableModels?: string[];
      apiKey?: string;
    };

    if (!apiKey || !apiKey.trim()) {
      res.status(400).json({ error: 'API key is required for custom provider.' });
      return;
    }
    const allowedKinds: Array<Exclude<ProviderKind, 'builtin_gemini'>> = [
      'gemini_custom',
      'openai_whisper_chat',
      'openai_audio_chat',
      'openai_chat_native',
      'anthropic_native',
    ];
    if (!kind || !allowedKinds.includes(kind)) {
      res.status(400).json({ error: 'Invalid provider type.' });
      return;
    }

    const defaultBaseUrl =
      kind === 'gemini_custom'
        ? 'https://generativelanguage.googleapis.com'
        : kind === 'anthropic_native'
          ? 'https://api.anthropic.com'
          : 'https://api.openai.com/v1';
    const defaultModel =
      kind === 'gemini_custom'
        ? 'gemini-4-hydrogen'
        : kind === 'anthropic_native'
          ? 'claude-3-7-sonnet-latest'
          : 'gpt-4o-mini';

    const resolvedBaseUrl = baseUrl || defaultBaseUrl;
    let discoveredModels = Array.isArray(availableModels) ? availableModels : [];
    if (discoveredModels.length === 0) {
      try {
        discoveredModels = await Promise.race([
          fetchRemoteModels({ kind, baseUrl: resolvedBaseUrl, apiKey }),
          new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 2500)),
        ]);
      } catch {
        discoveredModels = [];
      }
    }

    const created = addCustomProvider({
      name: name || 'Custom AI Provider',
      kind,
      baseUrl: resolvedBaseUrl,
      model: model || discoveredModels[0] || defaultModel,
      whisperModel,
      availableModels: discoveredModels,
      apiKey,
    });
    res.json({ provider: created, providers: listPublicProviders() });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to add provider.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/providers/fetch-models', async (req, res) => {
  try {
    const { kind, baseUrl, apiKey } = req.body as {
      kind?: Exclude<ProviderKind, 'builtin_gemini'>;
      baseUrl?: string;
      apiKey?: string;
    };
    if (!kind || !baseUrl || !apiKey) {
      res.status(400).json({ error: 'Kind, Base URL, and API Key are required.' });
      return;
    }
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(baseUrl.trim());
    } catch {
      res.status(400).json({ error: 'Invalid Base URL.' });
      return;
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol) || parsedUrl.hostname === '169.254.169.254') {
      res.status(400).json({ error: 'Unsupported URL protocol or host.' });
      return;
    }
    const models = await fetchRemoteModels({ kind, baseUrl, apiKey });
    res.json({ models });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch models.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/providers/:id/fetch-models', async (req, res) => {
  try {
    const result = await fetchModelsForSavedProvider(req.params.id);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch models for provider.';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/providers/:id', (req, res) => {
  const updated = updateCustomProvider(req.params.id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: 'Custom provider not found.' });
    return;
  }
  res.json({ provider: updated, providers: listPublicProviders() });
});

app.post('/api/providers/:id/move', (req, res) => {
  const direction = req.body?.direction === 'down' ? 'down' : 'up';
  const providers = moveCustomProvider(req.params.id, direction);
  res.json({ providers });
});

app.post('/api/providers/:id/test', async (req, res) => {
  try {
    const result = await testCustomProviderConnection(req.params.id);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Connection test failed.';
    res.status(400).json({ ok: false, message });
  }
});

app.delete('/api/providers/:id', (req, res) => {
  const deleted = deleteCustomProvider(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: 'Custom provider not found.' });
    return;
  }
  res.json({ ok: true, providers: listPublicProviders() });
});

// --- AI Video & Logo Director Chat ---
app.post('/api/ai/director-chat', async (req, res) => {
  try {
    const { message, history, providerId, stateSnapshot } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      providerId?: string;
      stateSnapshot?: {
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
    };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }
    if (!stateSnapshot) {
      res.status(400).json({ error: 'Studio state snapshot is required.' });
      return;
    }

    const authHeader = req.headers.authorization;
    const googleOAuthToken =
      typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    const result = await runDirectorChatWithRouting({
      message: message.trim(),
      history: Array.isArray(history) ? history : [],
      providerId: providerId || 'auto',
      googleOAuthToken,
      stateSnapshot,
    });

    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI Director Chat failed.';
    res.status(500).json({ error: message });
  }
});

// --- About & GitHub Auto-Update APIs (peditx/SocialStudioApp) ---
app.get('/api/updates/status', async (_req, res) => {
  try {
    const summary = await getUpdateStatusSummary();
    res.json(summary);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load version status.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/updates/check', async (_req, res) => {
  try {
    const result = await checkGitHubForUpdates();
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to check GitHub for updates.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/updates/settings', (req, res) => {
  const autoCheckEnabled = Boolean(req.body?.autoCheckEnabled);
  const prefs = saveUpdatePrefs({ autoCheckEnabled });
  res.json({ prefs });
});

app.post('/api/updates/apply', async (_req, res) => {
  try {
    const result = await applyGitHubUpdate();
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to apply update.';
    res.status(500).json({ error: message });
  }
});

// --- AI Audio Analysis & Persian Translation (Multi-Provider + Fallback) ---
app.post('/api/projects/:id/analyze', async (req, res) => {
  try {
    const meta = loadProjectMeta(req.params.id);
    if (!meta) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!meta.analysisAudioPath || !fs.existsSync(meta.analysisAudioPath)) {
      res.status(400).json({ error: 'This video does not contain an audio track to analyze.' });
      return;
    }

    const sourceHint = typeof req.body?.sourceHint === 'string' ? req.body.sourceHint : undefined;
    const translationTone =
      req.body?.translationTone === 'formal' || req.body?.translationTone === 'concise'
        ? req.body.translationTone
        : 'natural';
    const providerId = typeof req.body?.providerId === 'string' && req.body.providerId ? req.body.providerId : 'auto';
    const authHeader = req.headers.authorization;
    const googleOAuthToken =
      typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    const analysis = await analyzeWithProviderRouting({
      audioPath: meta.analysisAudioPath,
      duration: meta.metadata.duration,
      sourceHint,
      translationTone,
      providerId,
      googleOAuthToken,
    });

    res.json(analysis);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to analyze and translate audio.';
    res.status(500).json({ error: message });
  }
});

// --- Subtitle File Export (.srt / .ass) ---
app.post('/api/projects/:id/subtitle-file', (req, res) => {
  const meta = loadProjectMeta(req.params.id);
  if (!meta) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  const format = req.body?.format === 'ass' ? 'ass' : 'srt';
  const segments = Array.isArray(req.body?.segments) ? (req.body.segments as SubtitleSegment[]) : [];
  const style = req.body?.style as SubtitleStyle | undefined;
  const videoSize = req.body?.videoSize as VideoSizeConfig | undefined;
  const trimStart = Number(req.body?.trimStart) || 0;
  const trimEnd = req.body?.trimEnd !== undefined ? Number(req.body.trimEnd) : meta.metadata.duration;

  const baseName = path.basename(meta.metadata.filename, path.extname(meta.metadata.filename)) || 'subtitles';

  if (format === 'ass' && style) {
    const font = getFontById(style.fontId);
    const { outW, outH } = resolveOutputDimensions(meta.metadata.width, meta.metadata.height, videoSize);
    const content = buildAssContent(
      segments,
      style,
      outW,
      outH,
      font?.family || 'Noto Sans Arabic',
      trimStart,
      trimEnd
    );
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(baseName)}_fa.ass"`);
    res.send(content);
    return;
  }

  const srt = buildSrtContent(segments, trimStart, trimEnd);
  res.setHeader('Content-Type', 'application/x-subrip; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(baseName)}_fa.srt"`);
  res.send(srt);
});

// --- Hardcode Subtitle Video Export (MP4 / MKV) ---
app.post('/api/projects/:id/export', (req, res) => {
  try {
    const meta = loadProjectMeta(req.params.id);
    if (!meta) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    const format = req.body?.format === 'mkv' ? 'mkv' : 'mp4';
    const segments = Array.isArray(req.body?.segments) ? (req.body.segments as SubtitleSegment[]) : [];
    const style = req.body?.style as SubtitleStyle;
    const videoSize = req.body?.videoSize as VideoSizeConfig | undefined;
    const watermark = req.body?.watermark as WatermarkConfig | undefined;
    const trimStart = Number(req.body?.trimStart) || 0;
    const trimEnd = req.body?.trimEnd !== undefined ? Number(req.body.trimEnd) : meta.metadata.duration;

    if (!style || !style.fontId) {
      res.status(400).json({ error: 'Subtitle style and fontId are required.' });
      return;
    }

    const job = startHardcodeExport({
      projectId: req.params.id,
      meta,
      format,
      segments,
      style,
      videoSize,
      watermark,
      trimStart,
      trimEnd,
    });

    res.json({ jobId: job.jobId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to start export job.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/projects/:id/export-status/:jobId', (req, res) => {
  const job = getExportJob(req.params.jobId);
  if (!job || job.projectId !== req.params.id) {
    res.status(404).json({ error: 'Export job not found.' });
    return;
  }
  res.json({
    jobId: job.jobId,
    status: job.status,
    progress: job.progress,
    error: job.error,
    filename: job.filename,
    downloadUrl: job.status === 'done' ? `/api/projects/${job.projectId}/download/${job.jobId}` : undefined,
  });
});

app.get('/api/projects/:id/download/:jobId', (req, res) => {
  const job = getExportJob(req.params.jobId);
  if (!job || job.projectId !== req.params.id || job.status !== 'done') {
    res.status(404).json({ error: 'Exported video not ready.' });
    return;
  }
  const contentType = job.format === 'mkv' ? 'video/x-matroska' : 'video/mp4';
  streamFileWithRange(req, res, job.outputPath, contentType, job.filename);
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Social Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
