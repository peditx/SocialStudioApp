use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{command, AppHandle, State};
use tokio::fs;
use uuid::Uuid;
use chrono::Utc;

use crate::types::*;
use crate::database::Database;
use crate::media::{probe_video_cmd, extract_audio_and_waveform_cmd};

// ──────────────────────────────────────────────
// Project Commands
// ──────────────────────────────────────────────

#[command]
pub async fn create_project(
    app: AppHandle,
    db: State<'_, Database>,
    video_path: String,
    original_filename: String,
) -> Result<ProjectData, String> {
    // Probe video metadata
    let metadata = probe_video_cmd(&video_path).await.map_err(|e| e.to_string())?;

    let project_id = format!("proj-{}", Uuid::new_v4().to_string()[..10].to_string());
    let now = Utc::now().to_rfc3339();

    // Create project directory
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    let project_dir = app_data_dir.join("projects").join(&project_id);
    fs::create_dir_all(&project_dir).await.map_err(|e| e.to_string())?;

    // Copy video to project directory
    let ext = Path::new(&original_filename)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("mp4");
    let source_path = project_dir.join(format!("source.{}", ext));
    fs::copy(&video_path, &source_path).await.map_err(|e| e.to_string())?;

    // Extract audio and waveform
    let (audio_path, analysis_audio_path, waveform) = extract_audio_and_waveform_cmd(
        source_path.to_str().unwrap(),
        project_dir.to_str().unwrap(),
        metadata.has_audio,
    ).await.map_err(|e| e.to_string())?;

    let project = ProjectData {
        project_id: project_id.clone(),
        metadata,
        video_url: format!("/api/projects/{}/video", project_id),
        audio_url: audio_path.as_ref().map(|_| format!("/api/projects/{}/audio", project_id)),
        waveform,
        created_at: now.clone(),
        updated_at: now.clone(),
    };

    db.create_project(&project).await.map_err(|e| e.to_string())?;

    Ok(project)
}

#[command]
pub async fn list_projects(db: State<'_, Database>) -> Result<Vec<ProjectData>, String> {
    db.list_projects().await.map_err(|e| e.to_string())
}

#[command]
pub async fn get_project(db: State<'_, Database>, project_id: String) -> Result<Option<ProjectData>, String> {
    db.get_project(&project_id).await.map_err(|e| e.to_string())
}

#[command]
pub async fn delete_project(
    app: AppHandle,
    db: State<'_, Database>,
    project_id: String,
) -> Result<(), String> {
    // Delete project directory
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    let project_dir = app_data_dir.join("projects").join(&project_id);

    if project_dir.exists() {
        fs::remove_dir_all(&project_dir).await.map_err(|e| e.to_string())?;
    }

    db.delete_project(&project_id).await.map_err(|e| e.to_string())?;

    Ok(())
}

#[command]
pub async fn get_project_video_url(
    app: AppHandle,
    project_id: String,
) -> Result<String, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    let project_dir = app_data_dir.join("projects").join(&project_id);

    // Find source file
    let entries = fs::read_dir(&project_dir).await.map_err(|e| e.to_string())?;
    let mut source_path = None;

    use futures_util::StreamExt;
    let mut stream = tokio_stream::wrappers::ReadDirStream::new(entries);
    while let Some(entry) = stream.next().await {
        if let Ok(entry) = entry {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with("source.") {
                source_path = Some(entry.path());
                break;
            }
        }
    }

    let path = source_path.ok_or("Video file not found")?;

    // Return file:// URL for Tauri to serve
    Ok(format!("file://{}", path.to_string_lossy()))
}

#[command]
pub async fn get_project_audio_url(
    app: AppHandle,
    project_id: String,
) -> Result<Option<String>, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    let project_dir = app_data_dir.join("projects").join(&project_id);
    let audio_path = project_dir.join("audio.mp3");

    if audio_path.exists() {
        Ok(Some(format!("file://{}", audio_path.to_string_lossy())))
    } else {
        Ok(None)
    }
}

#[command]
pub async fn get_project_waveform(
    db: State<'_, Database>,
    project_id: String,
) -> Result<Vec<f64>, String> {
    let project = db.get_project(&project_id).await.map_err(|e| e.to_string())?
        .ok_or("Project not found")?;

    Ok(project.waveform)
}