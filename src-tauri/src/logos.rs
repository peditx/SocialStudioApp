use anyhow::{Context, Result};
use image::{ImageFormat, DynamicImage};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{command, AppHandle, State};
use tokio::fs;
use uuid::Uuid;

use crate::types::*;
use crate::database::Database;

// ──────────────────────────────────────────────
// Logo Processing
// ──────────────────────────────────────────────

pub async fn process_logo_file(
    data: &[u8],
    filename: &str,
) -> Result<(LogoAsset, PathBuf)> {
    // Load image to get dimensions
    let img = image::load_from_memory(data)
        .context("Failed to load image")?;

    let width = img.width();
    let height = img.height();

    // Verify it's a PNG (or convert)
    let ext = Path::new(filename)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();

    let logo_id = format!("logo-{}", Uuid::new_v4().to_string()[..8].to_string());
    let logo_file_name = format!("{}.png", logo_id);

    let app_data_dir = std::env::current_dir()
        .context("Failed to get current dir")?
        .join("logos");

    fs::create_dir_all(&app_data_dir).await?;
    let file_path = app_data_dir.join(&logo_file_name);

    // Save as PNG
    img.save_with_format(&file_path, ImageFormat::Png)
        .context("Failed to save logo as PNG")?;

    let logo = LogoAsset {
        id: logo_id.clone(),
        name: Path::new(filename)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Logo")
            .to_string(),
        width,
        height,
        file_url: format!("/api/logos/{}/file", logo_id),
    };

    Ok((logo, file_path))
}

// ──────────────────────────────────────────────
// Tauri Commands
// ──────────────────────────────────────────────

#[command]
pub async fn list_logos(db: State<'_, Database>) -> Result<Vec<LogoAsset>, String> {
    db.list_logos().await.map_err(|e| e.to_string())
}

#[command]
pub async fn upload_logo(
    db: State<'_, Database>,
    app: AppHandle,
    request: UploadLogoRequest,
) -> Result<LogoAsset, String> {
    let (logo, file_path) = process_logo_file(&request.data, &request.filename)
        .await
        .map_err(|e| e.to_string())?;

    db.add_logo(&logo, file_path.to_str().unwrap())
        .await
        .map_err(|e| e.to_string())?;

    Ok(logo)
}

#[command]
pub async fn delete_logo(
    db: State<'_, Database>,
    app: AppHandle,
    id: String,
) -> Result<(), String> {
    let logo_path = db.get_logo_path(&id).await.map_err(|e| e.to_string())?;

    let deleted = db.delete_logo(&id).await.map_err(|e| e.to_string())?;

    if deleted {
        if let Some(path) = logo_path {
            let _ = tokio::fs::remove_file(&path).await;
        }
    }

    Ok(())
}

#[command]
pub async fn get_logo_file(
    app: AppHandle,
    db: State<'_, Database>,
    id: String,
) -> Result<tauri::http::Response<Vec<u8>>, String> {
    let path = db.get_logo_path(&id).await.map_err(|e| e.to_string())?
        .ok_or("Logo not found")?;

    let data = tokio::fs::read(&path).await.map_err(|e| e.to_string())?;

    Ok(tauri::http::Response::builder()
        .header("Content-Type", "image/png")
        .header("Cache-Control", "public, max-age=31536000")
        .body(data)
        .map_err(|e| e.to_string())?)
}

#[derive(Debug, Deserialize)]
pub struct UploadLogoRequest {
    pub data: Vec<u8>,
    pub filename: String,
}