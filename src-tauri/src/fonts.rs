use anyhow::{Context, Result};
use fonteditor_core::Font;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{command, AppHandle, State};
use tokio::fs;
use uuid::Uuid;

use crate::types::*;
use crate::database::Database;

// ──────────────────────────────────────────────
// Font Processing
// ──────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct FontInfo {
    pub family: String,
    pub subfamily: String,
    pub full_name: String,
    pub postscript_name: String,
    pub format: String,
    pub units_per_em: u16,
    pub num_glyphs: u16,
}

pub async fn process_font_file(
    data: &[u8],
    filename: &str,
    display_name: Option<String>,
) -> Result<(CustomFont, PathBuf)> {
    let ext = Path::new(filename)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("ttf")
        .to_lowercase();

    let format = match ext.as_str() {
        "ttf" => "TrueType",
        "otf" => "OpenType",
        "woff" => "WOFF",
        "woff2" => "WOFF2",
        "ttc" => "TTC",
        _ => "Unknown",
    };

    // Parse font to get family name
    let font = Font::new(data, format.as_str())
        .context("Failed to parse font")?;

    let family = font
        .get_name(fonteditor_core::NameID::FontFamily)
        .or_else(|| font.get_name(fonteditor_core::NameID::TypographicFamily))
        .unwrap_or_else(|| display_name.unwrap_or_else(|| filename.to_string()));

    let font_id = format!("font-{}", Uuid::new_v4().to_string()[..8].to_string());
    let safe_family = family.replace(|c: char| !c.is_alphanumeric(), "_");

    let font_file_name = format!("{}_{}.{}", safe_family, &font_id[5..], ext);
    let app_data_dir = std::env::current_dir()
        .context("Failed to get current dir")?
        .join("fonts");

    fs::create_dir_all(&app_data_dir).await?;
    let file_path = app_data_dir.join(&font_file_name);

    // Save font file
    fs::write(&file_path, data).await?;

    let font = CustomFont {
        id: font_id.clone(),
        name: display_name.unwrap_or(family.clone()),
        family,
        original_format: format.to_string(),
        is_custom: true,
        file_url: format!("/api/fonts/{}/file", font_id),
    };

    Ok((font, file_path))
}

// ──────────────────────────────────────────────
// Tauri Commands
// ──────────────────────────────────────────────

#[command]
pub async fn list_fonts(db: State<'_, Database>) -> Result<Vec<CustomFont>, String> {
    db.list_fonts().await.map_err(|e| e.to_string())
}

#[command]
pub async fn upload_font(
    db: State<'_, Database>,
    app: AppHandle,
    request: UploadFontRequest,
) -> Result<CustomFont, String> {
    let (font, file_path) = process_font_file(&request.data, &request.filename, request.name)
        .await
        .map_err(|e| e.to_string())?;

    db.add_font(&font, file_path.to_str().unwrap())
        .await
        .map_err(|e| e.to_string())?;

    Ok(font)
}

#[command]
pub async fn delete_font(
    db: State<'_, Database>,
    app: AppHandle,
    id: String,
) -> Result<(), String> {
    // Get font path first to delete file
    let font_path = db.get_font_path(&id).await.map_err(|e| e.to_string())?;

    let deleted = db.delete_font(&id).await.map_err(|e| e.to_string())?;

    if deleted {
        if let Some(path) = font_path {
            let _ = tokio::fs::remove_file(&path).await;
        }
    }

    Ok(())
}

#[command]
pub async fn get_font_file(
    app: AppHandle,
    db: State<'_, Database>,
    id: String,
) -> Result<tauri::http::Response<Vec<u8>>, String> {
    let path = db.get_font_path(&id).await.map_err(|e| e.to_string())?
        .ok_or("Font not found")?;

    let data = tokio::fs::read(&path).await.map_err(|e| e.to_string())?;

    let ext = Path::new(&path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("ttf");

    let mime = match ext {
        "otf" => "font/otf",
        "ttc" => "font/collection",
        _ => "font/ttf",
    };

    Ok(tauri::http::Response::builder()
        .header("Content-Type", mime)
        .header("Cache-Control", "public, max-age=31536000")
        .body(data)
        .map_err(|e| e.to_string())?)
}

#[derive(Debug, Deserialize)]
pub struct UploadFontRequest {
    pub name: Option<String>,
    pub data: Vec<u8>,
    pub filename: String,
}