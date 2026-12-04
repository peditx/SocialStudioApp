#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::default().build())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_local_notification::init())
        .plugin(tauri_plugin_biometric::init())
        .plugin(tauri_plugin_camera::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_share::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            // Core commands
            greet,
            get_device_info,
            check_permission,
            request_permission,
            haptic_feedback,
            authenticate_biometric,
            // Project management
            create_project,
            list_projects,
            get_project,
            delete_project,
            get_project_video_url,
            get_project_audio_url,
            get_project_waveform,
            // Video processing
            probe_video,
            extract_audio_and_waveform,
            // AI Provider management
            list_providers,
            add_provider,
            update_provider,
            delete_provider,
            move_provider,
            test_provider,
            fetch_provider_models,
            refresh_provider_models,
            // AI Analysis
            analyze_audio,
            run_director_chat,
            // Font management
            list_fonts,
            upload_font,
            delete_font,
            get_font_file,
            // Logo management
            list_logos,
            upload_logo,
            delete_logo,
            get_logo_file,
            // Export
            start_export,
            get_export_status,
            download_export,
            // Subtitle export
            export_subtitle_file,
            // Settings
            get_settings,
            save_settings,
            get_default_style,
            save_default_style,
            get_default_video_size,
            save_default_video_size,
            get_default_watermark,
            save_default_watermark,
            get_auto_check_updates,
            save_auto_check_updates,
        ])
        .setup(|app| {
            // Initialize database
            let db = Database::new(app)?;
            app.manage(db);

            // Load settings
            let settings = tauri::async_runtime::block_on(load_settings(app))?;
            app.manage(std::sync::Arc::new(tokio::sync::Mutex::new(settings)));

            // Initialize ffmpeg sidecar
            #[cfg(not(debug_assertions))]
            {
                ffmpeg_sidecar::init()?;
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

// Re-export modules
mod mobile;
mod media;
mod ai_router;
mod fonts;
mod logos;
mod providers;
mod database;
mod settings;
mod types;
mod project;

use std::sync::Arc;
use tauri::{command, AppHandle, Manager, Runtime, State};
use serde::{Deserialize, Serialize};

// Import all command functions
use mobile::*;
use media::*;
use ai_router::*;
use fonts::*;
use logos::*;
use providers::*;
use database::*;
use settings::*;
use project::*;

#[command]
async fn greet(name: String) -> Result<String, String> {
    Ok(format!("Hello, {name}!"))
}