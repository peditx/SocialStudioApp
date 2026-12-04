use std::sync::Arc;
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State, command};
use tokio::sync::Mutex;

use crate::types::*;
use crate::database::Database;

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct AppSettings {
    pub providers: Vec<AIProvider>,
    pub fonts: Vec<CustomFont>,
    pub logos: Vec<LogoAsset>,
    pub default_style: SubtitleStyle,
    pub default_video_size: VideoSizeConfig,
    pub default_watermark: WatermarkConfig,
    pub auto_check_updates: bool,
}

async fn get_settings_path(app: &AppHandle) -> Result<std::path::PathBuf> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .context("Failed to get app data directory")?;
    std::fs::create_dir_all(&app_data_dir)?;
    Ok(app_data_dir.join("settings.json"))
}

async fn load_settings(app: &AppHandle) -> Result<AppSettings> {
    let path = get_settings_path(app).await?;
    if !path.exists() {
        return Ok(AppSettings::default());
    }
    let content = tokio::fs::read_to_string(&path).await?;
    let settings: AppSettings = serde_json::from_str(&content)?;
    Ok(settings)
}

async fn save_settings_to_file(app: &AppHandle, settings: &AppSettings) -> Result<()> {
    let path = get_settings_path(app).await?;
    let content = serde_json::to_string_pretty(settings)?;
    tokio::fs::write(&path, content).await?;
    Ok(())
}

#[command]
pub async fn get_settings(app: AppHandle) -> Result<AppSettings, String> {
    load_settings(&app).await.map_err(|e| e.to_string())
}

#[command]
pub async fn save_settings(app: AppHandle, settings: AppSettings) -> Result<(), String> {
    save_settings_to_file(&app, &settings).await.map_err(|e| e.to_string())
}

#[command]
pub async fn get_default_style(db: State<'_, Database>) -> Result<SubtitleStyle, String> {
    let settings = load_settings(&db.app_handle()).await.map_err(|e| e.to_string())?;
    Ok(settings.default_style)
}

#[command]
pub async fn save_default_style(
    db: State<'_, Database>,
    style: SubtitleStyle,
) -> Result<(), String> {
    let mut settings = load_settings(&db.app_handle()).await.map_err(|e| e.to_string())?;
    settings.default_style = style;
    save_settings_to_file(&db.app_handle(), &settings)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn get_default_video_size(db: State<'_, Database>) -> Result<VideoSizeConfig, String> {
    let settings = load_settings(&db.app_handle()).await.map_err(|e| e.to_string())?;
    Ok(settings.default_video_size)
}

#[command]
pub async fn save_default_video_size(
    db: State<'_, Database>,
    video_size: VideoSizeConfig,
) -> Result<(), String> {
    let mut settings = load_settings(&db.app_handle()).await.map_err(|e| e.to_string())?;
    settings.default_video_size = video_size;
    save_settings_to_file(&db.app_handle(), &settings)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn get_default_watermark(db: State<'_, Database>) -> Result<WatermarkConfig, String> {
    let settings = load_settings(&db.app_handle()).await.map_err(|e| e.to_string())?;
    Ok(settings.default_watermark)
}

#[command]
pub async fn save_default_watermark(
    db: State<'_, Database>,
    watermark: WatermarkConfig,
) -> Result<(), String> {
    let mut settings = load_settings(&db.app_handle()).await.map_err(|e| e.to_string())?;
    settings.default_watermark = watermark;
    save_settings_to_file(&db.app_handle(), &settings)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn get_auto_check_updates(db: State<'_, Database>) -> Result<bool, String> {
    let settings = load_settings(&db.app_handle()).await.map_err(|e| e.to_string())?;
    Ok(settings.auto_check_updates)
}

#[command]
pub async fn save_auto_check_updates(
    db: State<'_, Database>,
    enabled: bool,
) -> Result<(), String> {
    let mut settings = load_settings(&db.app_handle()).await.map_err(|e| e.to_string())?;
    settings.auto_check_updates = enabled;
    save_settings_to_file(&db.app_handle(), &settings)
        .await
        .map_err(|e| e.to_string())
}

// Need to add app_handle method to Database
impl Database {
    pub fn app_handle(&self) -> &AppHandle {
        // This is a workaround - in real implementation, store AppHandle in Database
        // For now, we'll need to pass AppHandle separately
        unimplemented!("Database needs AppHandle stored")
    }
}