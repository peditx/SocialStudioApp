use std::path::{Path, PathBuf};
use std::sync::Arc;
use anyhow::{Context, Result};
use ffmpeg_next as ffmpeg;
use ffmpeg::format::{input, Pixel};
use ffmpeg::software::scaling::{context::Context as ScalingContext, Flags::Bilinear};
use ffmpeg::util::frame::video::Video;
use serde::{Deserialize, Serialize};
use tokio::process::Command;
use tokio::sync::Mutex;
use uuid::Uuid;
use chrono::Utc;

use crate::types::*;
use crate::database::Database;

// ──────────────────────────────────────────────
// FFmpeg Wrapper Functions
// ──────────────────────────────────────────────

pub async fn probe_video_cmd(video_path: &str) -> Result<VideoMetadata> {
    let output = Command::new("ffprobe")
        .args([
            "-v", "quiet",
            "-print_format", "json",
            "-show_format",
            "-show_streams",
            video_path,
        ])
        .output()
        .await
        .context("Failed to run ffprobe")?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(anyhow::anyhow!("ffprobe failed: {}", stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let parsed: serde_json::Value = serde_json::from_str(&stdout)?;

    let video_stream = parsed["streams"]
        .as_array()
        .and_then(|s| s.iter().find(|st| st["codec_type"] == "video"))
        .ok_or_else(|| anyhow::anyhow!("No video stream found"))?;

    let audio_stream = parsed["streams"]
        .as_array()
        .and_then(|s| s.iter().find(|st| st["codec_type"] == "audio"));

    let format = &parsed["format"];

    let fps = video_stream["r_frame_rate"]
        .as_str()
        .and_then(|r| {
            let parts: Vec<&str> = r.split('/').collect();
            if parts.len() == 2 {
                let num: f64 = parts[0].parse().ok()?;
                let den: f64 = parts[1].parse().ok()?;
                if den != 0.0 {
                    Some((num / den * 100.0).round() / 100.0)
                } else {
                    None
                }
            } else {
                None
            }
        })
        .unwrap_or(30.0);

    let duration = format["duration"]
        .as_str()
        .and_then(|d| d.parse().ok())
        .unwrap_or(0.0);

    let file_size = std::fs::metadata(video_path).map(|m| m.len()).unwrap_or(0);

    Ok(VideoMetadata {
        filename: Path::new(video_path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("unknown")
            .to_string(),
        duration,
        width: video_stream["width"].as_u64().unwrap_or(1280) as u32,
        height: video_stream["height"].as_u64().unwrap_or(720) as u32,
        fps,
        video_codec: video_stream["codec_name"]
            .as_str()
            .unwrap_or("h264")
            .to_string(),
        audio_codec: audio_stream
            .and_then(|a| a["codec_name"].as_str())
            .map(|s| s.to_string()),
        has_audio: audio_stream.is_some(),
        file_size,
    })
}

pub async fn extract_audio_and_waveform_cmd(
    source_path: &str,
    project_dir: &str,
    has_audio: bool,
) -> Result<(Option<String>, Option<String>, Vec<f64>)> {
    if !has_audio {
        return Ok((None, None, vec![0.08; 240]));
    }

    let audio_path = PathBuf::from(project_dir).join("audio.mp3");
    let analysis_audio_path = PathBuf::from(project_dir).join("audio_analysis.mp3");

    // Extract audio as MP3
    let status = Command::new("ffmpeg")
        .args([
            "-y",
            "-i", source_path,
            "-vn",
            "-acodec", "libmp3lame",
            "-b:a", "128k",
            audio_path.to_str().unwrap(),
        ])
        .status()
        .await
        .context("Failed to extract audio")?;

    if !status.success() {
        return Err(anyhow::anyhow!("Audio extraction failed"));
    }

    // Create analysis audio (mono, 16kHz, 48kbps)
    let status = Command::new("ffmpeg")
        .args([
            "-y",
            "-i", audio_path.to_str().unwrap(),
            "-ac", "1",
            "-ar", "16000",
            "-b:a", "48k",
            analysis_audio_path.to_str().unwrap(),
        ])
        .status()
        .await
        .context("Failed to create analysis audio")?;

    if !status.success() {
        return Err(anyhow::anyhow!("Analysis audio creation failed"));
    }

    // Generate waveform (240 bars, 4kHz mono)
    let waveform = compute_waveform_bars(&analysis_audio_path, 240).await?;

    Ok((
        Some(audio_path.to_string_lossy().to_string()),
        Some(analysis_audio_path.to_string_lossy().to_string()),
        waveform,
    ))
}

async fn compute_waveform_bars(audio_path: &Path, bar_count: usize) -> Result<Vec<f64>> {
    let output = Command::new("ffmpeg")
        .args([
            "-v", "error",
            "-i", audio_path.to_str().unwrap(),
            "-ac", "1",
            "-ar", "4000",
            "-f", "f32le",
            "pipe:1",
        ])
        .output()
        .await
        .context("Failed to run ffmpeg for waveform")?;

    if !output.status.success() {
        return Ok(vec![0.1; bar_count]);
    }

    let raw = output.stdout;
    let total_samples = raw.len() / 4;
    if total_samples == 0 {
        return Ok(vec![0.1; bar_count]);
    }

    let samples_per_bar = (total_samples / bar_count).max(1);
    let mut bars = Vec::with_capacity(bar_count);
    let mut max_val = 0.0001f64;

    for i in 0..bar_count {
        let start = i * samples_per_bar;
        let end = (start + samples_per_bar).min(total_samples);
        let mut sum_sq = 0.0;
        let mut count = 0;

        for s in start..end {
            let offset = s * 4;
            if offset + 4 <= raw.len() {
                let val = f32::from_le_bytes([
                    raw[offset],
                    raw[offset + 1],
                    raw[offset + 2],
                    raw[offset + 3],
                ]) as f64;
                sum_sq += val * val;
                count += 1;
            }
        }

        let rms = if count > 0 {
            (sum_sq / count as f64).sqrt()
        } else {
            0.0
        };

        if rms > max_val {
            max_val = rms;
        }
        bars.push(rms);
    }

    // Normalize to 0.06-1.0 range
    let normalized: Vec<f64> = bars
        .into_iter()
        .map(|b| (b / max_val * 100.0).round() / 100.0)
        .map(|b| b.clamp(0.06, 1.0))
        .collect();

    Ok(normalized)
}

// ──────────────────────────────────────────────
// Video Export with Hardcoded Subtitles
// ──────────────────────────────────────────────

#[derive(Debug, Clone)]
pub struct ExportParams {
    pub project_id: String,
    pub project_dir: PathBuf,
    pub format: String, // "mp4" | "mkv"
    pub segments: Vec<SubtitleSegment>,
    pub style: SubtitleStyle,
    pub video_size: VideoSizeConfig,
    pub watermark: WatermarkConfig,
    pub trim_start: f64,
    pub trim_end: f64,
    pub metadata: VideoMetadata,
    pub source_path: PathBuf,
    pub font_path: Option<PathBuf>,
    pub logo_path: Option<PathBuf>,
}

#[derive(Debug, Clone)]
pub struct ExportJob {
    pub job_id: String,
    pub project_id: String,
    pub format: String,
    pub status: String,
    pub progress: u32,
    pub output_path: Option<String>,
    pub filename: Option<String>,
    pub error: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

pub async fn start_hardcoded_export(
    db: &Database,
    params: ExportParams,
) -> Result<ExportJob> {
    let job_id = format!("exp-{}", Uuid::new_v4().to_string()[..8].to_string());
    let now = Utc::now().to_rfc3339();

    let exports_dir = params.project_dir.join("exports");
    std::fs::create_dir_all(&exports_dir)?;

    let work_dir = exports_dir.join(&job_id);
    std::fs::create_dir_all(&work_dir)?;

    let fonts_dir = work_dir.join("fonts");
    std::fs::create_dir_all(&fonts_dir)?;

    // Copy font if available
    let font_family = if let Some(font_path) = &params.font_path {
        let dest = fonts_dir.join(font_path.file_name().unwrap());
        std::fs::copy(font_path, &dest)?;
        // Get font family name from font file (simplified)
        "CustomFont".to_string()
    } else {
        "Noto Sans Arabic".to_string()
    };

    // Build ASS subtitle file
    let ass_content = build_ass_content(
        &params.segments,
        &params.style,
        &params.video_size,
        &params.metadata,
        &font_family,
        params.trim_start,
        params.trim_end,
    )?;

    let ass_path = work_dir.join("subtitles.ass");
    tokio::fs::write(&ass_path, ass_content).await?;

    // Resolve output dimensions
    let (out_w, out_h, rotation, fit_mode) = resolve_output_dimensions(
        params.metadata.width,
        params.metadata.height,
        &params.video_size,
    );

    let safe_trim_start = params.trim_start.max(0.0).min(params.metadata.duration);
    let safe_trim_end = params.trim_end.max(safe_trim_start + 0.5).min(params.metadata.duration);
    let export_duration = safe_trim_end - safe_trim_start;

    let base_name = params
        .metadata
        .filename
        .rsplit_once('.')
        .map(|(n, _)| n)
        .unwrap_or("video");
    let out_filename = format!("{}_social_studio.{}", base_name, params.format);
    let out_path = exports_dir.join(format!("{}.{}", job_id, params.format));

    let job = ExportJob {
        job_id: job_id.clone(),
        project_id: params.project_id.clone(),
        format: params.format.clone(),
        status: "processing".to_string(),
        progress: 1,
        output_path: Some(out_path.to_string_lossy().to_string()),
        filename: Some(out_filename.clone()),
        error: None,
        created_at: now.clone(),
        updated_at: now.clone(),
    };

    db.create_export_job(&job).await?;

    // Build ffmpeg command
    let mut args = vec![
        "-y".to_string(),
        "-ss".to_string(),
        format!("{:.3}", safe_trim_start),
        "-to".to_string(),
        format!("{:.3}", safe_trim_end),
        "-i".to_string(),
        params.source_path.to_string_lossy().to_string(),
    ];

    // Video filters
    let mut vf_steps = Vec::new();

    // Rotation
    match rotation {
        90 => vf_steps.push("transpose=1".to_string()),
        180 => vf_steps.push("transpose=2,transpose=2".to_string()),
        270 => vf_steps.push("transpose=2".to_string()),
        _ => {}
    }

    // Scaling and fit mode
    match fit_mode.as_str() {
        "cover" => {
            vf_steps.push(format!("scale={}:{}:force_original_aspect_ratio=increase", out_w, out_h));
            vf_steps.push(format!("crop={}:{}", out_w, out_h));
        }
        "stretch" => {
            vf_steps.push(format!("scale={}:{}", out_w, out_h));
        }
        _ => {
            // contain (default)
            vf_steps.push(format!("scale={}:{}:force_original_aspect_ratio=decrease", out_w, out_h));
            vf_steps.push(format!("pad={}:{}: (ow-iw)/2:(oh-ih)/2:black", out_w, out_h));
        }
    }

    vf_steps.push("setsar=1".to_string());

    let ass_escaped = escape_ffmpeg_filter_path(&ass_path.to_string_lossy());
    let fonts_escaped = escape_ffmpeg_filter_path(&fonts_dir.to_string_lossy());

    // Build filter complex
    let has_logo = params.watermark.enabled
        && params.logo_path.is_some()
        && params.watermark.logo_id.is_some();

    if has_logo {
        if let Some(logo_path) = &params.logo_path {
            let size_pct = params.watermark.size_pct.clamp(4, 60) as f64;
            let logo_w = (out_w as f64 * size_pct / 100.0).max(16.0).round() as u32;
            let opacity = params.watermark.opacity.clamp(0.1, 1.0);
            let x_ratio = params.watermark.x_ratio.clamp(0.0, 1.0);
            let y_ratio = params.watermark.y_ratio.clamp(0.0, 1.0);

            let filter_complex = format!(
                "[0:v]{}[base];[1:v]format=rgba,colorchannelmixer=aa={:.2},scale={}:-1[wm];[base][wm]overlay=x=(W-w)*{:.4}:y=(H-h)*{:.4}:format=auto[watermarked];[watermarked]ass='{}':fontsdir='{}'[vout]",
                vf_steps.join(","),
                opacity,
                logo_w,
                x_ratio,
                y_ratio,
                ass_escaped,
                fonts_escaped,
            );

            args.extend([
                "-i".to_string(),
                logo_path.to_string_lossy().to_string(),
                "-filter_complex".to_string(),
                filter_complex,
                "-map".to_string(),
                "[vout]".to_string(),
            ]);

            if params.metadata.has_audio {
                args.extend(["-map".to_string(), "0:a?".to_string()]);
            }
        }
    } else {
        vf_steps.push(format!("ass='{}':fontsdir='{}'", ass_escaped, fonts_escaped));
        args.extend(["-vf".to_string(), vf_steps.join(",")]);
    }

    // Encoding settings
    args.extend([
        "-c:v".to_string(),
        "libx264".to_string(),
        "-preset".to_string(),
        "veryfast".to_string(),
        "-crf".to_string(),
        "20".to_string(),
        "-pix_fmt".to_string(),
        "yuv420p".to_string(),
    ]);

    if params.metadata.has_audio {
        args.extend([
            "-c:a".to_string(),
            "aac".to_string(),
            "-b:a".to_string(),
            "192k".to_string(),
        ]);
    } else {
        args.push("-an".to_string());
    }

    // Output format
    if params.format == "mp4" {
        args.extend([
            "-movflags".to_string(),
            "+faststart".to_string(),
            "-f".to_string(),
            "mp4".to_string(),
        ]);
    } else {
        args.extend(["-f".to_string(), "matroska".to_string()]);
    }

    args.push(out_path.to_string_lossy().to_string());

    // Spawn ffmpeg process
    let job_id_clone = job_id.clone();
    let db_clone = db.clone();
    let out_path_clone = out_path.clone();

    tokio::spawn(async move {
        let mut child = match Command::new("ffmpeg")
            .args(&args)
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .spawn()
        {
            Ok(c) => c,
            Err(e) => {
                let _ = db_clone
                    .update_export_job(&job_id_clone, "error", 0, Some(&e.to_string()), None)
                    .await;
                return;
            }
        };

        let stderr = child.stderr.take().unwrap();
        let mut reader = tokio::io::BufReader::new(stderr);
        let mut line = String::new();
        let mut last_progress = 1u32;

        use tokio::io::AsyncBufReadExt;
        loop {
            line.clear();
            let bytes_read = match reader.read_line(&mut line).await {
                Ok(b) => b,
                Err(_) => break,
            };
            if bytes_read == 0 {
                break;
            }

            // Parse progress from ffmpeg output
            if let Some(time_match) = parse_ffmpeg_time(&line) {
                let progress = ((time_match / export_duration) * 100.0).round() as u32;
                let progress = progress.clamp(2, 98);
                if progress != last_progress {
                    last_progress = progress;
                    let _ = db_clone
                        .update_export_job(&job_id_clone, "processing", progress, None, None)
                        .await;
                }
            }
        }

        let status = child.wait().await;
        match status {
            Ok(exit_status) if exit_status.success() && out_path_clone.exists() => {
                let _ = db_clone
                    .update_export_job(&job_id_clone, "done", 100, None, Some(&out_path_clone.to_string_lossy()))
                    .await;
            }
            Ok(exit_status) => {
                let err = format!("FFmpeg exited with code: {}", exit_status.code().unwrap_or(-1));
                let _ = db_clone
                    .update_export_job(&job_id_clone, "error", 0, Some(&err), None)
                    .await;
            }
            Err(e) => {
                let _ = db_clone
                    .update_export_job(&job_id_clone, "error", 0, Some(&e.to_string()), None)
                    .await;
            }
        }
    });

    Ok(job)
}

fn parse_ffmpeg_time(line: &str) -> Option<f64> {
    // Parse "time=00:00:12.34" format
    if let Some(time_pos) = line.find("time=") {
        let time_str = &line[time_pos + 5..];
        let time_str = time_str.split_whitespace().next().unwrap_or("");
        let parts: Vec<&str> = time_str.split(':').collect();
        if parts.len() == 3 {
            let h: f64 = parts[0].parse().ok()?;
            let m: f64 = parts[1].parse().ok()?;
            let s: f64 = parts[2].parse().ok()?;
            return Some(h * 3600.0 + m * 60.0 + s);
        }
    }
    None
}

fn escape_ffmpeg_filter_path(path: &str) -> String {
    path.replace('\\', "/")
        .replace(':', "\\:")
        .replace('\'', "\\'")
}

fn to_even(n: u32) -> u32 {
    let rounded = n.max(128);
    if rounded % 2 == 0 {
        rounded
    } else {
        rounded + 1
    }
}

fn resolve_output_dimensions(
    src_w: u32,
    src_h: u32,
    size_config: &VideoSizeConfig,
) -> (u32, u32, u32, String) {
    let rotation = size_config.rotation;
    let (oriented_w, oriented_h) = if rotation == 90 || rotation == 270 {
        (src_h, src_w)
    } else {
        (src_w, src_h)
    };

    let base_short = match size_config.resolution.as_str() {
        "1080" => 1080,
        "720" => 720,
        "480" => 480,
        _ => oriented_w.min(oriented_h),
    };

    let (target_w, target_h) = match size_config.aspect_ratio.as_str() {
        "original" => {
            if size_config.resolution != "source" {
                let ratio = oriented_w as f64 / oriented_h.max(1) as f64;
                if oriented_w >= oriented_h {
                    (to_even((base_short as f64 * ratio).round() as u32), base_short)
                } else {
                    (base_short, to_even((base_short as f64 / ratio).round() as u32))
                }
            } else {
                (oriented_w, oriented_h)
            }
        }
        "9:16" => (base_short, to_even((base_short as f64 * 16.0 / 9.0).round() as u32)),
        "16:9" => (to_even((base_short as f64 * 16.0 / 9.0).round() as u32), base_short),
        "1:1" => (base_short, base_short),
        "4:5" => (base_short, to_even((base_short as f64 * 5.0 / 4.0).round() as u32)),
        "custom" => (
            size_config.custom_width.max(128),
            size_config.custom_height.max(128),
        ),
        _ => (oriented_w, oriented_h),
    };

    (
        to_even(target_w),
        to_even(target_h),
        rotation,
        size_config.fit_mode.clone(),
    )
}

fn build_ass_content(
    segments: &[SubtitleSegment],
    style: &SubtitleStyle,
    video_size: &VideoSizeConfig,
    metadata: &VideoMetadata,
    font_family: &str,
    trim_start: f64,
    trim_end: f64,
) -> Result<String> {
    let (out_w, out_h, _, _) = resolve_output_dimensions(
        metadata.width,
        metadata.height,
        video_size,
    );

    let play_res_x = out_w;
    let play_res_y = out_h;

    let scaled_font_size = ((style.font_size as f64) * (play_res_y as f64 / 720.0)).round() as u32;
    let scaled_margin_v = ((style.margin_v as f64) * (play_res_y as f64 / 720.0)).round() as u32;
    let scaled_outline = ((style.outline_width as f64) * (play_res_y as f64 / 720.0)).round() as u32;

    let alignment = match style.position.as_str() {
        "top" => 8,
        "middle" => 5,
        _ => 2,
    };

    let border_style = if style.background_style == "box" { 3 } else { 1 };
    let shadow_depth = if style.background_style == "shadow" {
        (2.0 * (play_res_y as f64 / 720.0)).max(2.0).round() as u32
    } else {
        0
    };

    let primary_colour = hex_to_ass_color(&style.primary_color, 0);
    let outline_colour = if style.background_style == "box" {
        hex_to_ass_color("#000000", ((1.0 - style.background_opacity) * 255.0).round() as u32)
    } else {
        hex_to_ass_color(&style.outline_color, 0)
    };
    let back_colour = if style.background_style == "box" {
        hex_to_ass_color("#000000", ((1.0 - style.background_opacity) * 255.0).round() as u32)
    } else {
        hex_to_ass_color("#000000", 110)
    };

    let header = format!(
        r#"[Script Info]
ScriptType: v4.00+
PlayResX: {}
PlayResY: {}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: PersianDefault,{},{},{},{},{},{},{},0,0,0,100,100,0,0,{},{},{},{},40,40,{},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"#,
        play_res_x,
        play_res_y,
        font_family,
        scaled_font_size,
        primary_colour,
        primary_colour,
        outline_colour,
        back_colour,
        if style.bold { -1 } else { 0 },
        border_style,
        if style.background_style == "box" {
            (scaled_outline * 2).max(8)
        } else {
            scaled_outline
        },
        shadow_depth,
        alignment,
        scaled_margin_v,
    );

    let lines: Vec<String> = segments
        .iter()
        .filter(|seg| {
            if seg.start_time >= trim_end {
                return false;
            }
            if seg.end_time <= trim_start {
                return false;
            }
            !seg.persian_text.trim().is_empty()
        })
        .map(|seg| {
            let start = (seg.start_time - trim_start).max(0.0);
            let raw_end = seg.end_time.min(trim_end);
            let end = (raw_end - trim_start).max(start + 0.15);

            let text = seg
                .persian_text
                .trim()
                .split('\n')
                .map(|line| format!("\u{202B}{}\u{202C}", line.trim()))
                .collect::<Vec<_>>()
                .join("\\N");

            format!(
                "Dialogue: 0,{},{},PersianDefault,,0,0,0,,{}",
                format_ass_time(start),
                format_ass_time(end),
                text
            )
        })
        .collect();

    Ok(format!("\u{FEFF}{}{}\n", header, lines.join("\n")))
}

fn format_ass_time(seconds: f64) -> String {
    let clamped = seconds.max(0.0);
    let h = (clamped / 3600.0).floor() as u32;
    let m = ((clamped % 3600.0) / 60.0).floor() as u32;
    let s = (clamped % 60.0).floor() as u32;
    let cs = ((clamped - clamped.floor()) * 100.0).round() as u32;
    format!("{}:{:02}:{:02}.{:02}", h, m, s, cs)
}

fn format_srt_time(seconds: f64) -> String {
    let clamped = seconds.max(0.0);
    let h = (clamped / 3600.0).floor() as u32;
    let m = ((clamped % 3600.0) / 60.0).floor() as u32;
    let s = (clamped % 60.0).floor() as u32;
    let ms = ((clamped - clamped.floor()) * 1000.0).round() as u32;
    format!("{:02}:{:02}:{:02},{:03}", h, m, s, ms)
}

fn hex_to_ass_color(hex: &str, alpha: u32) -> String {
    let clean = hex.trim_start_matches('#');
    let full = if clean.len() == 3 {
        clean
            .chars()
            .map(|c| format!("{}{}", c, c))
            .collect::<String>()
    } else {
        clean.chars().take(6).collect::<String>().pad_end(6, '0')
    };
    let r = &full[0..2].to_uppercase();
    let g = &full[2..4].to_uppercase();
    let b = &full[4..6].to_uppercase();
    let a = format!("{:02X}", alpha.min(255));
    format!("&H{}{}{}{}", a, b, g, r)
}

pub fn build_srt_content(segments: &[SubtitleSegment], trim_start: f64, trim_end: f64) -> String {
    let filtered: Vec<_> = segments
        .iter()
        .filter(|seg| {
            if seg.start_time >= trim_end {
                return false;
            }
            if seg.end_time <= trim_start {
                return false;
            }
            !seg.persian_text.trim().is_empty()
        })
        .map(|seg| {
            let start = (seg.start_time - trim_start).max(0.0);
            let end = (seg.end_time.min(trim_end) - trim_start).max(start + 0.1);
            (start, end, seg.persian_text.trim())
        })
        .collect();

    filtered
        .into_iter()
        .enumerate()
        .map(|(idx, (start, end, text))| {
            format!(
                "{}\n{} --> {}\n\u{202B}{}\u{202C}",
                idx + 1,
                format_srt_time(start),
                format_srt_time(end),
                text
            )
        })
        .collect::<Vec<_>>()
        .join("\n\n")
}

// ──────────────────────────────────────────────
// Tauri Commands
// ──────────────────────────────────────────────

use tauri::{command, AppHandle, State};

#[command]
pub async fn probe_video(path: String) -> Result<VideoMetadata, String> {
    probe_video_cmd(&path).await.map_err(|e| e.to_string())
}

#[command]
pub async fn extract_audio_and_waveform(
    source_path: String,
    project_dir: String,
    has_audio: bool,
) -> Result<(Option<String>, Option<String>, Vec<f64>), String> {
    extract_audio_and_waveform_cmd(&source_path, &project_dir, has_audio)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn start_export(
    app: AppHandle,
    db: State<'_, Database>,
    project_id: String,
    format: String,
    segments: Vec<SubtitleSegment>,
    style: SubtitleStyle,
    video_size: VideoSizeConfig,
    watermark: WatermarkConfig,
    trim_start: f64,
    trim_end: f64,
) -> Result<ExportJob, String> {
    // Get project data
    let project = db
        .get_project(&project_id)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Project not found")?;

    let project_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("projects")
        .join(&project_id);

    let source_path = project_dir.join("source").with_extension(
        project
            .metadata
            .filename
            .split('.')
            .last()
            .unwrap_or("mp4"),
    );

    // Get font path
    let font_path = db
        .get_font_path(&style.font_id)
        .await
        .map_err(|e| e.to_string())?
        .map(PathBuf::from);

    // Get logo path
    let logo_path = if watermark.enabled {
        if let Some(logo_id) = &watermark.logo_id {
            db.get_logo_path(logo_id)
                .await
                .map_err(|e| e.to_string())?
                .map(PathBuf::from)
        } else {
            None
        }
    } else {
        None
    };

    let params = ExportParams {
        project_id: project_id.clone(),
        project_dir,
        format,
        segments,
        style,
        video_size,
        watermark,
        trim_start,
        trim_end,
        metadata: project.metadata,
        source_path,
        font_path,
        logo_path,
    };

    start_hardcoded_export(&db, params).await.map_err(|e| e.to_string())
}

#[command]
pub async fn get_export_status(
    db: State<'_, Database>,
    job_id: String,
) -> Result<ExportJob, String> {
    db.get_export_job(&job_id)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Export job not found".to_string())
}

#[command]
pub async fn download_export(
    app: AppHandle,
    job_id: String,
) -> Result<tauri::http::Response<Vec<u8>>, String> {
    let db: State<'_, Database> = app.state();
    let job = db
        .get_export_job(&job_id)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Export job not found")?;

    if job.status != "done" {
        return Err("Export not ready".to_string());
    }

    let path = job.output_path.ok_or("No output path")?;
    let data = tokio::fs::read(&path).await.map_err(|e| e.to_string())?;

    let content_type = if job.format == "mkv" {
        "video/x-matroska"
    } else {
        "video/mp4"
    };

    Ok(tauri::http::Response::builder()
        .header("Content-Type", content_type)
        .header(
            "Content-Disposition",
            format!("attachment; filename=\"{}\"", job.filename.unwrap_or_default()),
        )
        .body(data)
        .map_err(|e| e.to_string())?)
}

#[command]
pub async fn export_subtitle_file(
    db: State<'_, Database>,
    project_id: String,
    format: String,
    segments: Vec<SubtitleSegment>,
    style: SubtitleStyle,
    video_size: VideoSizeConfig,
    trim_start: f64,
    trim_end: f64,
) -> Result<tauri::http::Response<Vec<u8>>, String> {
    let project = db
        .get_project(&project_id)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Project not found")?;

    let font_path = db
        .get_font_path(&style.font_id)
        .await
        .map_err(|e| e.to_string())?
        .map(PathBuf::from);

    let font_family = if let Some(font_path) = font_path {
        // Extract font family from file - simplified
        "CustomFont".to_string()
    } else {
        "Noto Sans Arabic".to_string()
    };

    let base_name = project
        .metadata
        .filename
        .rsplit_once('.')
        .map(|(n, _)| n)
        .unwrap_or("subtitles");

    if format == "ass" {
        let content = build_ass_content(
            &segments,
            &style,
            &video_size,
            &project.metadata,
            &font_family,
            trim_start,
            trim_end,
        )?;

        Ok(tauri::http::Response::builder()
            .header("Content-Type", "text/plain; charset=utf-8")
            .header(
                "Content-Disposition",
                format!("attachment; filename=\"{}_fa.ass\"", base_name),
            )
            .body(content.into_bytes())
            .map_err(|e| e.to_string())?)
    } else {
        let content = build_srt_content(&segments, trim_start, trim_end);

        Ok(tauri::http::Response::builder()
            .header("Content-Type", "application/x-subrip; charset=utf-8")
            .header(
                "Content-Disposition",
                format!("attachment; filename=\"{}_fa.srt\"", base_name),
            )
            .body(content.into_bytes())
            .map_err(|e| e.to_string())?)
}