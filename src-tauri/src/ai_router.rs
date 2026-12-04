use anyhow::{Context, Result};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use tokio::sync::Mutex;
use tracing::{info, warn};

use crate::types::*;
use crate::database::Database;

// ──────────────────────────────────────────────
// AI Router Types
// ──────────────────────────────────────────────

#[derive(Debug, Clone)]
pub struct ProviderConfig {
    pub id: String,
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    pub whisper_model: Option<String>,
    pub kind: String,
}

#[derive(Debug, Deserialize)]
struct GeminiGenerateResponse {
    candidates: Vec<GeminiCandidate>,
    usage_metadata: Option<GeminiUsage>,
}

#[derive(Debug, Deserialize)]
struct GeminiCandidate {
    content: GeminiContent,
}

#[derive(Debug, Deserialize)]
struct GeminiContent {
    parts: Vec<GeminiPart>,
}

#[derive(Debug, Deserialize)]
struct GeminiPart {
    text: String,
}

#[derive(Debug, Deserialize)]
struct GeminiUsage {
    prompt_token_count: u32,
    candidates_token_count: u32,
    total_token_count: u32,
}

#[derive(Debug, Deserialize)]
struct OpenAIChatResponse {
    choices: Vec<OpenAIChoice>,
    usage: Option<OpenAIUsage>,
    model: String,
}

#[derive(Debug, Deserialize)]
struct OpenAIChoice {
    message: OpenAIMessage,
    delta: Option<OpenAIMessage>,
}

#[derive(Debug, Deserialize)]
struct OpenAIMessage {
    role: String,
    content: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OpenAIUsage {
    prompt_tokens: u32,
    completion_tokens: u32,
    total_tokens: u32,
}

#[derive(Debug, Deserialize)]
struct AnthropicResponse {
    content: Vec<AnthropicContent>,
    usage: AnthropicUsage,
    model: String,
}

#[derive(Debug, Deserialize)]
struct AnthropicContent {
    text: String,
}

#[derive(Debug, Deserialize)]
struct AnthropicUsage {
    input_tokens: u32,
    output_tokens: u32,
}

// ──────────────────────────────────────────────
// Audio Analysis with Provider Routing
// ──────────────────────────────────────────────

pub async fn analyze_with_provider_routing(
    db: &Database,
    audio_path: &str,
    duration: f64,
    source_hint: Option<String>,
    translation_tone: String,
    provider_id: String,
    google_oauth_token: Option<String>,
) -> Result<AudioAnalysis> {
    // Get list of providers in priority order
    let providers = db.list_providers().await?;

    // Determine which provider to use
    let target_provider = if provider_id == "auto" || provider_id.is_empty() {
        providers.iter().find(|p| p.enabled).cloned()
    } else {
        providers.iter().find(|p| p.id == provider_id && p.enabled).cloned()
    };

    let provider = target_provider.ok_or_else(|| anyhow::anyhow!("No available provider"))?;

    // Get API key for custom providers
    let api_key = if provider.is_builtin {
        google_oauth_token.ok_or_else(|| anyhow::anyhow!("Google OAuth token required for built-in provider"))?
    } else {
        let (_, key) = db.get_provider_with_key(&provider.id).await?
            .ok_or_else(|| anyhow::anyhow!("Provider not found"))?;
        key
    };

    let config = ProviderConfig {
        id: provider.id.clone(),
        base_url: provider.base_url.clone(),
        api_key,
        model: provider.model.clone(),
        whisper_model: provider.whisper_model.clone(),
        kind: provider.kind.clone(),
    };

    // Perform analysis based on provider kind
    match config.kind.as_str() {
        "builtin_gemini" | "gemini_custom" => {
            analyze_with_gemini(&config, audio_path, duration, source_hint, translation_tone).await
        }
        "openai_whisper_chat" => {
            analyze_with_openai_whisper_chat(&config, audio_path, duration, source_hint, translation_tone).await
        }
        "openai_audio_chat" => {
            analyze_with_openai_audio_chat(&config, audio_path, duration, source_hint, translation_tone).await
        }
        "openai_chat_native" => {
            analyze_with_openai_chat_native(&config, audio_path, duration, source_hint, translation_tone).await
        }
        "anthropic_native" => {
            analyze_with_anthropic(&config, audio_path, duration, source_hint, translation_tone).await
        }
        _ => Err(anyhow::anyhow!("Unknown provider kind: {}", config.kind)),
    }
}

async fn analyze_with_gemini(
    config: &ProviderConfig,
    audio_path: &str,
    duration: f64,
    source_hint: Option<String>,
    translation_tone: String,
) -> Result<AudioAnalysis> {
    // Upload audio to Gemini File API
    let file_uri = upload_to_gemini(&config, audio_path).await?;

    // Create prompt
    let prompt = build_analysis_prompt(duration, source_hint, translation_tone);

    // Generate content
    let client = Client::new();
    let url = format!(
        "{}/v1beta/models/{}:generateContent?key={}",
        config.base_url.trim_end_matches('/'),
        config.model,
        config.api_key
    );

    let resp = client
        .post(&url)
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "contents": [{
                "parts": [
                    {"text": prompt},
                    {"file_data": {"mime_type": "audio/mpeg", "file_uri": file_uri}}
                ]
            }],
            "generationConfig": {
                "temperature": 0.3,
                "topP": 0.95,
                "topK": 40,
                "maxOutputTokens": 8192,
                "responseMimeType": "application/json"
            }
        }))
        .send()
        .await?;

    if !resp.status().is_success() {
        let err = resp.text().await?;
        return Err(anyhow::anyhow!("Gemini API error: {}", err));
    }

    let data: GeminiGenerateResponse = resp.json().await?;

    let text = data.candidates
        .first()
        .and_then(|c| c.content.parts.first())
        .map(|p| p.text.clone())
        .ok_or_else(|| anyhow::anyhow!("No response from Gemini"))?;

    parse_analysis_response(&text, &config.id, &provider_name(&config.kind, &config.model))
}

async fn upload_to_gemini(config: &ProviderConfig, audio_path: &str) -> Result<String> {
    let client = Client::new();
    let url = format!(
        "{}/upload/v1beta/files?key={}",
        config.base_url.trim_end_matches('/'),
        config.api_key
    );

    let file_data = tokio::fs::read(audio_path).await?;
    let file_name = std::path::Path::new(audio_path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("audio.mp3");

    // Start resumable upload
    let init_resp = client
        .post(&url)
        .header("X-Goog-Upload-Protocol", "resumable")
        .header("X-Goog-Upload-Command", "start")
        .header("X-Goog-Upload-Header-Content-Length", file_data.len().to_string())
        .header("X-Goog-Upload-Header-Content-Type", "audio/mpeg")
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "file": {
                "display_name": file_name
            }
        }))
        .send()
        .await?;

    let upload_url = init_resp
        .headers()
        .get("X-Goog-Upload-URL")
        .ok_or_else(|| anyhow::anyhow!("No upload URL"))?
        .to_str()?;

    // Upload file data
    let upload_resp = client
        .post(upload_url)
        .header("X-Goog-Upload-Command", "upload, finalize")
        .header("X-Goog-Upload-Offset", "0")
        .header("Content-Type", "audio/mpeg")
        .body(file_data)
        .send()
        .await?;

    if !upload_resp.status().is_success() {
        let err = upload_resp.text().await?;
        return Err(anyhow::anyhow!("Upload failed: {}", err));
    }

    let upload_data: Value = upload_resp.json().await?;
    let file_uri = upload_data["file"]["uri"]
        .as_str()
        .ok_or_else(|| anyhow::anyhow!("No file URI in response"))?
        .to_string();

    Ok(file_uri)
}

async fn analyze_with_openai_whisper_chat(
    config: &ProviderConfig,
    audio_path: &str,
    duration: f64,
    source_hint: Option<String>,
    translation_tone: String,
) -> Result<AudioAnalysis> {
    // First transcribe with Whisper
    let transcript = transcribe_with_whisper(config, audio_path).await?;

    // Then translate with Chat
    let prompt = build_analysis_prompt(duration, source_hint, translation_tone);
    let full_prompt = format!("{}\n\nTranscript:\n{}", prompt, transcript);

    let response = chat_completion(config, &full_prompt).await?;
    parse_analysis_response(&response, &config.id, &provider_name(&config.kind, &config.model))
}

async fn analyze_with_openai_audio_chat(
    config: &ProviderConfig,
    audio_path: &str,
    duration: f64,
    source_hint: Option<String>,
    translation_tone: String,
) -> Result<AudioAnalysis> {
    // OpenAI audio chat (GPT-4o audio) - not widely available yet
    // Fallback to whisper + chat
    analyze_with_openai_whisper_chat(config, audio_path, duration, source_hint, translation_tone).await
}

async fn analyze_with_openai_chat_native(
    config: &ProviderConfig,
    audio_path: &str,
    duration: f64,
    source_hint: Option<String>,
    translation_tone: String,
) -> Result<AudioAnalysis> {
    // This requires pre-transcribed audio - not directly supported
    // For now, return error suggesting to use whisper_chat
    Err(anyhow::anyhow!("openai_chat_native requires pre-transcribed audio. Use openai_whisper_chat instead."))
}

async fn analyze_with_anthropic(
    config: &ProviderConfig,
    audio_path: &str,
    duration: f64,
    source_hint: Option<String>,
    translation_tone: String,
) -> Result<AudioAnalysis> {
    // Anthropic doesn't support audio directly
    // Need to transcribe first (could use local whisper or external service)
    Err(anyhow::anyhow!("Anthropic provider requires pre-transcribed audio. Use a provider with audio support."))
}

async fn transcribe_with_whisper(config: &ProviderConfig, audio_path: &str) -> Result<String> {
    let client = Client::new();
    let url = format!("{}/audio/transcriptions", config.base_url.trim_end_matches('/'));

    let file_data = tokio::fs::read(audio_path).await?;
    let file_name = std::path::Path::new(audio_path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("audio.mp3");

    let form = reqwest::multipart::Form::new()
        .part("file", reqwest::multipart::Part::bytes(file_data)
            .file_name(file_name.to_string())
            .mime_str("audio/mpeg")?)
        .text("model", config.whisper_model.clone().unwrap_or_else(|| "whisper-1".to_string()))
        .text("response_format", "text")
        .text("language", "fa"); // Persian

    let resp = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", config.api_key))
        .multipart(form)
        .send()
        .await?;

    if !resp.status().is_success() {
        let err = resp.text().await?;
        return Err(anyhow::anyhow!("Whisper API error: {}", err));
    }

    resp.text().await.map_err(|e| e.into())
}

async fn chat_completion(config: &ProviderConfig, prompt: &str) -> Result<String> {
    let client = Client::new();
    let url = format!("{}/chat/completions", config.base_url.trim_end_matches('/'));

    let resp = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", config.api_key))
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "model": config.model,
            "messages": [
                {"role": "system", "content": "You are an expert audio analyst and Persian translator."},
                {"role": "user", "content": prompt}
            ],
            "temperature": 0.3,
            "max_tokens": 8192,
            "response_format": {"type": "json_object"}
        }))
        .send()
        .await?;

    if !resp.status().is_success() {
        let err = resp.text().await?;
        return Err(anyhow::anyhow!("Chat API error: {}", err));
    }

    let data: OpenAIChatResponse = resp.json().await?;
    Ok(data.choices
        .first()
        .and_then(|c| c.message.content.clone())
        .ok_or_else(|| anyhow::anyhow!("No response"))?)
}

fn build_analysis_prompt(duration: f64, source_hint: Option<String>, translation_tone: String) -> String {
    let tone_instruction = match translation_tone.as_str() {
        "formal" => "Translate to FORMAL Persian (کتابخانه‌ای، رسمی).",
        "concise" => "Translate to CONCISE Persian (مختصر، خلاصه).",
        _ => "Translate to NATURAL Persian (طبیعی، محاوره‌ای).",
    };

    let hint = source_hint.map(|h| format!("\nContext hint: {}", h)).unwrap_or_default();

    format!(r#"Analyze this audio file ({:.1}s duration).{} {}

Return a JSON object with:
- detectedLanguage: ISO language code
- speakerCount: number of speakers
- audioMood: mood description
- summaryEn: English summary
- summaryFa: Persian summary
- segments: array of {{id, startTime, endTime, speaker, originalText, persianText}}

Segment rules:
- Split at natural pauses
- Max 30 chars per line for Persian
- Max 2 lines per segment
- Include speaker labels if multiple speakers
- Original text in source language, Persian translation in persianText

Output ONLY valid JSON."#, duration, hint, tone_instruction)
}

fn parse_analysis_response(text: &str, provider_id: &str, provider_name: &str) -> Result<AudioAnalysis> {
    let cleaned = text.trim()
        .strip_prefix("```json")
        .unwrap_or(text)
        .strip_suffix("```")
        .unwrap_or(text)
        .trim();

    let data: Value = serde_json::from_str(cleaned)?;

    let segments = data["segments"]
        .as_array()
        .map(|arr| {
            arr.iter().filter_map(|s| {
                Some(SubtitleSegment {
                    id: s["id"].as_str().unwrap_or(&format!("seg-{}", Uuid::new_v4())).to_string(),
                    start_time: s["startTime"].as_f64().unwrap_or(0.0),
                    end_time: s["endTime"].as_f64().unwrap_or(0.0),
                    speaker: s["speaker"].as_str().map(|s| s.to_string()),
                    original_text: s["originalText"].as_str().unwrap_or("").to_string(),
                    persian_text: s["persianText"].as_str().unwrap_or("").to_string(),
                })
            }).collect()
        })
        .unwrap_or_default();

    Ok(AudioAnalysis {
        detected_language: data["detectedLanguage"].as_str().unwrap_or("unknown").to_string(),
        speaker_count: data["speakerCount"].as_u64().unwrap_or(1) as u32,
        audio_mood: data["audioMood"].as_str().unwrap_or("neutral").to_string(),
        summary_en: data["summaryEn"].as_str().unwrap_or("").to_string(),
        summary_fa: data["summaryFa"].as_str().unwrap_or("").to_string(),
        used_provider_id: Some(provider_id.to_string()),
        used_provider_name: Some(provider_name.to_string()),
        segments,
    })
}

fn provider_name(kind: &str, model: &str) -> String {
    match kind {
        "builtin_gemini" => format!("Google Gemini ({})", model),
        "gemini_custom" => format!("Custom Gemini ({})", model),
        "openai_whisper_chat" => format!("OpenAI Whisper + Chat ({})", model),
        "openai_audio_chat" => format!("OpenAI Audio Chat ({})", model),
        "openai_chat_native" => format!("OpenAI Chat ({})", model),
        "anthropic_native" => format!("Anthropic ({})", model),
        _ => kind.to_string(),
    }
}

use uuid::Uuid;

// ──────────────────────────────────────────────
// Director Chat
// ──────────────────────────────────────────────

pub async fn run_director_chat_with_routing(
    db: &Database,
    message: String,
    history: Vec<DirectorChatMessage>,
    provider_id: String,
    google_oauth_token: Option<String>,
    state_snapshot: StateSnapshot,
) -> Result<DirectorChatResult> {
    let providers = db.list_providers().await?;

    let target_provider = if provider_id == "auto" || provider_id.is_empty() {
        providers.iter().find(|p| p.enabled).cloned()
    } else {
        providers.iter().find(|p| p.id == provider_id && p.enabled).cloned()
    };

    let provider = target_provider.ok_or_else(|| anyhow::anyhow!("No available provider"))?;

    let api_key = if provider.is_builtin {
        google_oauth_token.ok_or_else(|| anyhow::anyhow!("Google OAuth token required"))?
    } else {
        let (_, key) = db.get_provider_with_key(&provider.id).await?
            .ok_or_else(|| anyhow::anyhow!("Provider not found"))?;
        key
    };

    let config = ProviderConfig {
        id: provider.id.clone(),
        base_url: provider.base_url.clone(),
        api_key,
        model: provider.model.clone(),
        whisper_model: provider.whisper_model.clone(),
        kind: provider.kind.clone(),
    };

    let prompt = build_director_prompt(&message, &state_snapshot);

    let (reply, patches) = match config.kind.as_str() {
        "builtin_gemini" | "gemini_custom" => {
            run_gemini_director_chat(&config, &prompt, &history).await?
        }
        "openai_whisper_chat" | "openai_audio_chat" | "openai_chat_native" => {
            run_openai_director_chat(&config, &prompt, &history).await?
        }
        "anthropic_native" => {
            run_anthropic_director_chat(&config, &prompt, &history).await?
        }
        _ => return Err(anyhow::anyhow!("Unknown provider kind")),
    };

    Ok(DirectorChatResult {
        reply,
        patches,
        used_provider_name: provider_name(&config.kind, &config.model),
    })
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DirectorChatResult {
    pub reply: String,
    pub patches: Option<DirectorPatchPayload>,
    pub used_provider_name: String,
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

fn build_director_prompt(message: &str, state: &StateSnapshot) -> String {
    let mut prompt = format!("User request: {}\n\n", message);

    if state.has_project {
        prompt.push_str(&format!("Project: {}s duration, {} segments\n", state.duration, state.segments.len()));
        prompt.push_str(&format!("Trim: {:.1}s - {:.1}s\n", state.trim_start, state.trim_end));
        prompt.push_str(&format!("Video size: {} {} {}\n", state.video_size.aspect_ratio, state.video_size.fit_mode, state.video_size.resolution));
        prompt.push_str(&format!("Watermark: enabled={}, corner={}, size={}%\n", state.watermark.enabled, state.watermark.corner, state.watermark.size_pct));
        prompt.push_str(&format!("Subtitle style: font={}, size={}, color={}\n", state.style.font_id, state.style.font_size, state.style.primary_color));

        if !state.segments.is_empty() {
            prompt.push_str("\nFirst few segments:\n");
            for seg in state.segments.iter().take(5) {
                prompt.push_str(&format!("  [{:.1}-{:.1}] {}\n", seg.start_time, seg.end_time, seg.persian_text));
            }
        }
    } else {
        prompt.push_str("No project loaded.\n");
    }

    prompt.push_str("\nYou can respond with JSON patches to modify the project. Valid patch fields:\n");
    prompt.push_str("- watermark: {enabled, logoId, corner, platform, sizePct, opacity, xRatio, yRatio}\n");
    prompt.push_str("- videoSize: {aspectRatio, fitMode, resolution, customWidth, customHeight, rotation}\n");
    prompt.push_str("- style: {fontId, fontSize, primaryColor, outlineColor, outlineWidth, backgroundStyle, backgroundOpacity, position, marginV, bold}\n");
    prompt.push_str("- trim: {trimStart, trimEnd}\n");
    prompt.push_str("- shiftAllSeconds: number\n");
    prompt.push_str("- segmentEdits: [{index, persianText, originalText, startTime, endTime}]\n");
    prompt.push_str("\nReply naturally, and include patches only if the user's request implies changes.");

    prompt
}

async fn run_gemini_director_chat(
    config: &ProviderConfig,
    prompt: &str,
    history: &[DirectorChatMessage],
) -> Result<(String, Option<DirectorPatchPayload>)> {
    let client = Client::new();
    let url = format!(
        "{}/v1beta/models/{}:generateContent?key={}",
        config.base_url.trim_end_matches('/'),
        config.model,
        config.api_key
    );

    let mut contents = vec![
        serde_json::json!({
            "role": "user",
            "parts": [{"text": "You are an AI video editor assistant. Respond with JSON patches when appropriate."}]
        }),
        serde_json::json!({
            "role": "model",
            "parts": [{"text": "Understood. I'll help edit videos and return patches when needed."}]
        }),
    ];

    for msg in history {
        contents.push(serde_json::json!({
            "role": if msg.role == "user" { "user" } else { "model" },
            "parts": [{"text": msg.text}]
        }));
    }

    contents.push(serde_json::json!({
        "role": "user",
        "parts": [{"text": prompt}]
    }));

    let resp = client
        .post(&url)
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "contents": contents,
            "generationConfig": {
                "temperature": 0.4,
                "topP": 0.95,
                "maxOutputTokens": 8192,
                "responseMimeType": "application/json"
            }
        }))
        .send()
        .await?;

    if !resp.status().is_success() {
        let err = resp.text().await?;
        return Err(anyhow::anyhow!("Gemini API error: {}", err));
    }

    let data: GeminiGenerateResponse = resp.json().await?;
    let text = data.candidates
        .first()
        .and_then(|c| c.content.parts.first())
        .map(|p| p.text.clone())
        .unwrap_or_default();

    parse_director_response(&text)
}

async fn run_openai_director_chat(
    config: &ProviderConfig,
    prompt: &str,
    history: &[DirectorChatMessage],
) -> Result<(String, Option<DirectorPatchPayload>)> {
    let client = Client::new();
    let url = format!("{}/chat/completions", config.base_url.trim_end_matches('/'));

    let mut messages = vec![
        serde_json::json!({"role": "system", "content": "You are an AI video editor assistant. Respond with JSON patches when appropriate."}),
    ];

    for msg in history {
        messages.push(serde_json::json!({
            "role": msg.role,
            "content": msg.text
        }));
    }

    messages.push(serde_json::json!({"role": "user", "content": prompt}));

    let resp = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", config.api_key))
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "model": config.model,
            "messages": messages,
            "temperature": 0.4,
            "max_tokens": 8192,
            "response_format": {"type": "json_object"}
        }))
        .send()
        .await?;

    if !resp.status().is_success() {
        let err = resp.text().await?;
        return Err(anyhow::anyhow!("OpenAI API error: {}", err));
    }

    let data: OpenAIChatResponse = resp.json().await?;
    let text = data.choices
        .first()
        .and_then(|c| c.message.content.clone())
        .unwrap_or_default();

    parse_director_response(&text)
}

async fn run_anthropic_director_chat(
    config: &ProviderConfig,
    prompt: &str,
    history: &[DirectorChatMessage],
) -> Result<(String, Option<DirectorPatchPayload>)> {
    let client = Client::new();
    let url = format!("{}/v1/messages", config.base_url.trim_end_matches('/'));

    let mut messages = Vec::new();
    for msg in history {
        messages.push(serde_json::json!({
            "role": msg.role,
            "content": msg.text
        }));
    }
    messages.push(serde_json::json!({"role": "user", "content": prompt}));

    let resp = client
        .post(&url)
        .header("x-api-key", &config.api_key)
        .header("anthropic-version", "2023-06-01")
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "model": config.model,
            "max_tokens": 8192,
            "messages": messages,
            "system": "You are an AI video editor assistant. Respond with JSON patches when appropriate."
        }))
        .send()
        .await?;

    if !resp.status().is_success() {
        let err = resp.text().await?;
        return Err(anyhow::anyhow!("Anthropic API error: {}", err));
    }

    let data: AnthropicResponse = resp.json().await?;
    let text = data.content.first().map(|c| c.text.clone()).unwrap_or_default();

    parse_director_response(&text)
}

fn parse_director_response(text: &str) -> Result<(String, Option<DirectorPatchPayload>)> {
    let cleaned = text.trim()
        .strip_prefix("```json")
        .unwrap_or(text)
        .strip_suffix("```")
        .unwrap_or(text)
        .trim();

    // Try to parse as JSON with reply and patches
    if let Ok(data) = serde_json::from_str::<Value>(cleaned) {
        let reply = data["reply"].as_str().unwrap_or("Done.").to_string();
        let patches = data["patches"].as_ref().and_then(|p| serde_json::from_value(p.clone()).ok());
        return Ok((reply, patches));
    }

    // If not JSON, treat as plain text reply
    Ok((text.to_string(), None))
}

// ──────────────────────────────────────────────
// Tauri Commands
// ──────────────────────────────────────────────

#[command]
pub async fn analyze_audio(
    db: State<'_, Database>,
    project_id: String,
    source_hint: Option<String>,
    translation_tone: Option<String>,
    provider_id: Option<String>,
) -> Result<AudioAnalysis, String> {
    let project = db.get_project(&project_id).await.map_err(|e| e.to_string())?
        .ok_or("Project not found")?;

    let project_dir = std::env::current_dir().map_err(|e| e.to_string())?
        .join("projects")
        .join(&project_id);

    let analysis_audio_path = project_dir.join("audio_analysis.mp3");
    if !analysis_audio_path.exists() {
        return Err("Analysis audio not found. Please re-upload video.".to_string());
    }

    let tone = translation_tone.unwrap_or_else(|| "natural".to_string());
    let prov_id = provider_id.unwrap_or_else(|| "auto".to_string());

    analyze_with_provider_routing(
        &db,
        analysis_audio_path.to_str().unwrap(),
        project.metadata.duration,
        source_hint,
        tone,
        prov_id,
        None, // google_oauth_token - would come from auth
    ).await.map_err(|e| e.to_string())
}

#[command]
pub async fn run_director_chat(
    db: State<'_, Database>,
    message: String,
    history: Vec<DirectorChatMessage>,
    provider_id: Option<String>,
    state_snapshot: StateSnapshot,
) -> Result<DirectorChatResult, String> {
    let prov_id = provider_id.unwrap_or_else(|| "auto".to_string());

    run_director_chat_with_routing(
        &db,
        message,
        history,
        prov_id,
        None, // google_oauth_token
        state_snapshot,
    ).await.map_err(|e| e.to_string())
}