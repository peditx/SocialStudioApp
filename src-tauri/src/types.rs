use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// ──────────────────────────────────────────────
// Core Types
// ──────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VideoMetadata {
    pub filename: String,
    pub duration: f64,
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub video_codec: String,
    pub audio_codec: Option<String>,
    pub has_audio: bool,
    pub file_size: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SubtitleSegment {
    pub id: String,
    pub start_time: f64,
    pub end_time: f64,
    pub speaker: Option<String>,
    pub original_text: String,
    pub persian_text: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProviderKind {
    pub kind: String, // "builtin_gemini" | "gemini_custom" | "openai_whisper_chat" | "openai_audio_chat" | "openai_chat_native" | "anthropic_native"
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AIProvider {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub base_url: String,
    pub model: String,
    pub whisper_model: Option<String>,
    pub available_models: Option<Vec<String>>,
    pub masked_key: String,
    pub enabled: bool,
    pub is_builtin: bool,
    pub priority: i32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AudioAnalysis {
    pub detected_language: String,
    pub speaker_count: u32,
    pub audio_mood: String,
    pub summary_en: String,
    pub summary_fa: String,
    pub used_provider_id: Option<String>,
    pub used_provider_name: Option<String>,
    pub segments: Vec<SubtitleSegment>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CustomFont {
    pub id: String,
    pub name: String,
    pub family: String,
    pub original_format: String,
    pub is_custom: bool,
    pub file_url: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SubtitleStyle {
    pub font_id: String,
    pub font_size: u32,
    pub primary_color: String,
    pub outline_color: String,
    pub outline_width: u32,
    pub background_style: String, // "none" | "shadow" | "box"
    pub background_opacity: f64,
    pub position: String, // "bottom" | "middle" | "top"
    pub margin_v: u32,
    pub bold: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VideoSizeConfig {
    pub aspect_ratio: String, // "original" | "9:16" | "16:9" | "1:1" | "4:5" | "custom"
    pub fit_mode: String, // "contain" | "cover" | "stretch"
    pub resolution: String, // "source" | "1080" | "720" | "480"
    pub custom_width: u32,
    pub custom_height: u32,
    pub rotation: u32, // 0 | 90 | 180 | 270
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LogoAsset {
    pub id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub file_url: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WatermarkConfig {
    pub enabled: bool,
    pub logo_id: Option<String>,
    pub corner: String, // "top-left" | "top" | "top-right" | "left" | "right" | "bottom-left" | "bottom" | "bottom-right" | "custom"
    pub platform: Option<String>,
    pub show_safe_guide: Option<bool>,
    pub size_pct: u32,
    pub opacity: f64,
    pub x_ratio: f64,
    pub y_ratio: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectData {
    pub project_id: String,
    pub metadata: VideoMetadata,
    pub video_url: String,
    pub audio_url: Option<String>,
    pub waveform: Vec<f64>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ExportStatusResponse {
    pub job_id: String,
    pub status: String, // "processing" | "done" | "error"
    pub progress: u32,
    pub error: Option<String>,
    pub filename: Option<String>,
    pub download_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DirectorPatchPayload {
    pub watermark: Option<serde_json::Value>,
    pub video_size: Option<serde_json::Value>,
    pub style: Option<serde_json::Value>,
    pub trim: Option<TrimConfig>,
    pub shift_all_seconds: Option<f64>,
    pub segment_edits: Option<Vec<SegmentEdit>>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TrimConfig {
    pub trim_start: Option<f64>,
    pub trim_end: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SegmentEdit {
    pub index: usize,
    pub persian_text: Option<String>,
    pub original_text: Option<String>,
    pub start_time: Option<f64>,
    pub end_time: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DirectorChatMessage {
    pub id: String,
    pub role: String, // "user" | "assistant"
    pub text: String,
    pub provider_name: Option<String>,
    pub applied_summary: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UpdateCheckResult {
    pub status: String,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub local_commit: Option<String>,
    pub remote_commit: Option<String>,
    pub release_title: Option<String>,
    pub release_notes: Option<String>,
    pub release_url: String,
    pub published_at: Option<String>,
    pub can_auto_apply_git: bool,
    pub checked_at: String,
    pub auto_check_enabled: bool,
}

// ──────────────────────────────────────────────
// Request/Response Types
// ──────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct CreateProjectRequest {
    pub video_path: String,
    pub original_filename: String,
}

#[derive(Debug, Deserialize)]
pub struct AnalyzeRequest {
    pub project_id: String,
    pub source_hint: Option<String>,
    pub translation_tone: Option<String>, // "natural" | "formal" | "concise"
    pub provider_id: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct DirectorChatRequest {
    pub message: String,
    pub history: Vec<DirectorChatMessage>,
    pub provider_id: Option<String>,
    pub state_snapshot: StateSnapshot,
}

#[derive(Debug, Deserialize)]
pub struct StateSnapshot {
    pub has_project: bool,
    pub duration: f64,
    pub has_logo: bool,
    pub active_logo_name: Option<String>,
    pub watermark: WatermarkConfig,
    pub video_size: VideoSizeConfig,
    pub style: SubtitleStyle,
    pub trim_start: f64,
    pub trim_end: f64,
    pub segments: Vec<SegmentSnapshot>,
}

#[derive(Debug, Deserialize)]
pub struct SegmentSnapshot {
    pub index: usize,
    pub start_time: f64,
    pub end_time: f64,
    pub persian_text: String,
    pub original_text: String,
}

#[derive(Debug, Deserialize)]
pub struct ExportRequest {
    pub project_id: String,
    pub format: String, // "mp4" | "mkv"
    pub segments: Vec<SubtitleSegment>,
    pub style: SubtitleStyle,
    pub video_size: VideoSizeConfig,
    pub watermark: WatermarkConfig,
    pub trim_start: f64,
    pub trim_end: f64,
}

#[derive(Debug, Deserialize)]
pub struct SubtitleExportRequest {
    pub project_id: String,
    pub format: String, // "srt" | "ass"
    pub segments: Vec<SubtitleSegment>,
    pub style: SubtitleStyle,
    pub video_size: VideoSizeConfig,
    pub trim_start: f64,
    pub trim_end: f64,
}

#[derive(Debug, Deserialize)]
pub struct AddProviderRequest {
    pub name: String,
    pub kind: String,
    pub base_url: Option<String>,
    pub model: Option<String>,
    pub whisper_model: Option<String>,
    pub available_models: Option<Vec<String>>,
    pub api_key: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateProviderRequest {
    pub model: Option<String>,
    pub enabled: Option<bool>,
    pub base_url: Option<String>,
    pub api_key: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UploadFontRequest {
    pub name: Option<String>,
    pub data: Vec<u8>,
    pub filename: String,
}

#[derive(Debug, Deserialize)]
pub struct UploadLogoRequest {
    pub data: Vec<u8>,
    pub filename: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PermissionStatus {
    pub granted: bool,
    pub can_request: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DeviceInfo {
    pub platform: String,
    pub model: String,
    pub os_version: String,
    pub app_version: String,
    pub is_tablet: bool,
    pub has_notch: bool,
    pub safe_area: SafeArea,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SafeArea {
    pub top: f64,
    pub bottom: f64,
    pub left: f64,
    pub right: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Settings {
    pub providers: Vec<AIProvider>,
    pub fonts: Vec<CustomFont>,
    pub logos: Vec<LogoAsset>,
    pub default_style: SubtitleStyle,
    pub default_video_size: VideoSizeConfig,
    pub default_watermark: WatermarkConfig,
    pub auto_check_updates: bool,
}