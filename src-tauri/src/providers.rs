use std::collections::HashMap;
use anyhow::{Context, Result};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{command, AppHandle, State};
use tokio::sync::Mutex;
use tracing::{info, warn};

use crate::types::*;
use crate::database::Database;

// ──────────────────────────────────────────────
// Provider Types
// ──────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct ProviderConfig {
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    pub kind: String,
}

#[derive(Debug, Deserialize)]
struct ModelsResponse {
    data: Vec<ModelData>,
}

#[derive(Debug, Deserialize)]
struct ModelData {
    id: String,
    object: Option<String>,
    owned_by: Option<String>,
}

// ──────────────────────────────────────────────
// HTTP Client Factory
// ──────────────────────────────────────────────

fn create_client() -> Result<Client> {
    Ok(Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()?)
}

// ──────────────────────────────────────────────
// Fetch Remote Models
// ──────────────────────────────────────────────

pub async fn fetch_remote_models(config: &ProviderConfig) -> Result<Vec<String>> {
    let client = create_client()?;
    let mut models = Vec::new();

    match config.kind.as_str() {
        "gemini_custom" | "builtin_gemini" => {
            // Gemini models
            let url = format!(
                "{}/v1beta/models?key={}",
                config.base_url.trim_end_matches('/'),
                config.api_key
            );
            let resp = client.get(&url).send().await?;
            if resp.status().is_success() {
                let data: Value = resp.json().await?;
                if let Some(models_arr) = data["models"].as_array() {
                    for m in models_arr {
                        if let Some(name) = m["name"].as_str() {
                            if name.contains("gemini") {
                                models.push(name.replace("models/", ""));
                            }
                        }
                    }
                }
            }
        }
        "openai_whisper_chat" | "openai_audio_chat" | "openai_chat_native" => {
            // OpenAI-compatible models
            let url = format!(
                "{}/models",
                config.base_url.trim_end_matches('/')
            );
            let resp = client
                .get(&url)
                .header("Authorization", format!("Bearer {}", config.api_key))
                .send()
                .await?;
            if resp.status().is_success() {
                let data: ModelsResponse = resp.json().await?;
                for m in data.data {
                    models.push(m.id);
                }
            }
        }
        "anthropic_native" => {
            // Anthropic doesn't have a models endpoint, use known models
            models = vec![
                "claude-3-7-sonnet-latest".to_string(),
                "claude-3-5-sonnet-latest".to_string(),
                "claude-3-5-haiku-latest".to_string(),
                "claude-3-opus-latest".to_string(),
            ];
        }
        _ => {}
    }

    Ok(models)
}

// ──────────────────────────────────────────────
// Test Provider Connection
// ──────────────────────────────────────────────

pub async fn test_provider_connection(config: &ProviderConfig) -> Result<(bool, String)> {
    let client = create_client()?;

    match config.kind.as_str() {
        "gemini_custom" | "builtin_gemini" => {
            let url = format!(
                "{}/v1beta/models?key={}",
                config.base_url.trim_end_matches('/'),
                config.api_key
            );
            let resp = client.get(&url).send().await?;
            if resp.status().is_success() {
                Ok((true, "Connection successful".to_string()))
            } else {
                Ok((false, format!("HTTP {}", resp.status())))
            }
        }
        "openai_whisper_chat" | "openai_audio_chat" | "openai_chat_native" => {
            let url = format!(
                "{}/models",
                config.base_url.trim_end_matches('/')
            );
            let resp = client
                .get(&url)
                .header("Authorization", format!("Bearer {}", config.api_key))
                .send()
                .await?;
            if resp.status().is_success() {
                Ok((true, "Connection successful".to_string()))
            } else {
                Ok((false, format!("HTTP {}", resp.status())))
            }
        }
        "anthropic_native" => {
            let url = format!(
                "{}/v1/messages",
                config.base_url.trim_end_matches('/')
            );
            let resp = client
                .post(&url)
                .header("x-api-key", &config.api_key)
                .header("anthropic-version", "2023-06-01")
                .header("Content-Type", "application/json")
                .json(&serde_json::json!({
                    "model": config.model,
                    "max_tokens": 1,
                    "messages": [{"role": "user", "content": "hi"}]
                }))
                .send()
                .await?;
            if resp.status().is_success() {
                Ok((true, "Connection successful".to_string()))
            } else {
                Ok((false, format!("HTTP {}", resp.status())))
            }
        }
        _ => Ok((false, "Unknown provider kind".to_string())),
    }
}

// ──────────────────────────────────────────────
// Tauri Commands
// ──────────────────────────────────────────────

#[command]
pub async fn list_providers(db: State<'_, Database>) -> Result<Vec<AIProvider>, String> {
    db.list_providers().await.map_err(|e| e.to_string())
}

#[command]
pub async fn add_provider(
    db: State<'_, Database>,
    app: AppHandle,
    request: AddProviderRequest,
) -> Result<AIProvider, String> {
    // Validate provider
    if request.api_key.trim().is_empty() {
        return Err("API key is required".to_string());
    }

    let allowed_kinds = vec![
        "gemini_custom",
        "openai_whisper_chat",
        "openai_audio_chat",
        "openai_chat_native",
        "anthropic_native",
    ];

    if !allowed_kinds.contains(&request.kind.as_str()) {
        return Err("Invalid provider type".to_string());
    }

    let default_base_url = match request.kind.as_str() {
        "gemini_custom" => "https://generativelanguage.googleapis.com",
        "anthropic_native" => "https://api.anthropic.com",
        _ => "https://api.openai.com/v1",
    };

    let default_model = match request.kind.as_str() {
        "gemini_custom" => "gemini-4-hydrogen",
        "anthropic_native" => "claude-3-7-sonnet-latest",
        _ => "gpt-4o-mini",
    };

    let base_url = request.base_url.unwrap_or_else(|| default_base_url.to_string());

    // Fetch models if not provided
    let available_models = if let Some(models) = request.available_models {
        if !models.is_empty() {
            Some(models)
        } else {
            None
        }
    } else {
        let config = ProviderConfig {
            base_url: base_url.clone(),
            api_key: request.api_key.clone(),
            model: request.model.clone().unwrap_or_else(|| default_model.to_string()),
            kind: request.kind.clone(),
        };

        match fetch_remote_models(&config).await {
            Ok(models) if !models.is_empty() => Some(models),
            _ => None,
        }
    };

    let model = request.model.unwrap_or_else(|| {
        available_models
            .as_ref()
            .and_then(|m| m.first())
            .cloned()
            .unwrap_or_else(|| default_model.to_string())
    });

    let provider = AIProvider {
        id: format!("prov-{}", Uuid::new_v4().to_string()[..8].to_string()),
        name: request.name,
        kind: request.kind,
        base_url,
        model,
        whisper_model: request.whisper_model,
        available_models: available_models.clone(),
        masked_key: mask_api_key(&request.api_key),
        enabled: true,
        is_builtin: false,
        priority: 999, // Add at end
    };

    db.add_provider(&provider, &request.api_key)
        .await
        .map_err(|e| e.to_string())?;

    Ok(provider)
}

#[command]
pub async fn update_provider(
    db: State<'_, Database>,
    id: String,
    request: UpdateProviderRequest,
) -> Result<AIProvider, String> {
    let updated = db
        .update_provider(&id, &request)
        .await
        .map_err(|e| e.to_string())?;

    if !updated {
        return Err("Provider not found or no changes".to_string());
    }

    // Return updated provider
    let (provider, _) = db
        .get_provider_with_key(&id)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Provider not found after update")?;

    Ok(provider)
}

#[command]
pub async fn delete_provider(
    db: State<'_, Database>,
    id: String,
) -> Result<Vec<AIProvider>, String> {
    let deleted = db
        .delete_provider(&id)
        .await
        .map_err(|e| e.to_string())?;

    if !deleted {
        return Err("Provider not found or cannot delete built-in".to_string());
    }

    // Return updated list
    db.list_providers().await.map_err(|e| e.to_string())
}

#[command]
pub async fn move_provider(
    db: State<'_, Database>,
    id: String,
    direction: String,
) -> Result<Vec<AIProvider>, String> {
    if direction != "up" && direction != "down" {
        return Err("Invalid direction".to_string());
    }

    db.move_provider(&id, &direction).await.map_err(|e| e.to_string())
}

#[command]
pub async fn test_provider(
    db: State<'_, Database>,
    id: String,
) -> Result<(bool, String), String> {
    let (provider, api_key) = db
        .get_provider_with_key(&id)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Provider not found")?;

    if provider.is_builtin {
        return Ok((true, "Built-in provider always available".to_string()));
    }

    let config = ProviderConfig {
        base_url: provider.base_url,
        api_key,
        model: provider.model,
        kind: provider.kind,
    };

    test_provider_connection(&config).await.map_err(|e| e.to_string())
}

#[command]
pub async fn fetch_provider_models(
    kind: String,
    base_url: String,
    api_key: String,
) -> Result<Vec<String>, String> {
    let config = ProviderConfig {
        base_url,
        api_key,
        model: String::new(),
        kind,
    };

    fetch_remote_models(&config).await.map_err(|e| e.to_string())
}

#[command]
pub async fn refresh_provider_models(
    db: State<'_, Database>,
    id: String,
) -> Result<AIProvider, String> {
    let (provider, api_key) = db
        .get_provider_with_key(&id)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Provider not found")?;

    let config = ProviderConfig {
        base_url: provider.base_url.clone(),
        api_key,
        model: provider.model.clone(),
        kind: provider.kind.clone(),
    };

    let models = fetch_remote_models(&config).await.map_err(|e| e.to_string())?;

    // Update provider with new models
    let mut updated_provider = provider.clone();
    updated_provider.available_models = Some(models.clone());

    db.update_provider(&id, &UpdateProviderRequest {
        model: Some(updated_provider.model.clone()),
        enabled: Some(updated_provider.enabled),
        base_url: Some(updated_provider.base_url.clone()),
        api_key: None, // Keep existing
    }).await.map_err(|e| e.to_string())?;

    Ok(updated_provider)
}

fn mask_api_key(key: &str) -> String {
    if key.len() <= 8 {
        "****".to_string()
    } else {
        format!("{}****{}", &key[..4], &key[key.len()-4..])
    }
}

use uuid::Uuid;
use crate::database::UpdateProviderRequest;