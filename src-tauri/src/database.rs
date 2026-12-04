use std::path::PathBuf;
use std::sync::Arc;
use anyhow::{Context, Result};
use rusqlite::{params, Connection, OptionalExtension};
use tokio::sync::Mutex;
use tauri::AppHandle;

use crate::types::*;

// ──────────────────────────────────────────────
// Database Structure
// ──────────────────────────────────────────────

pub struct Database {
    conn: Arc<Mutex<Connection>>,
    app_data_dir: PathBuf,
}

impl Database {
    pub fn new(app: &AppHandle) -> Result<Self> {
        let app_data_dir = app
            .path()
            .app_data_dir()
            .context("Failed to get app data directory")?;

        std::fs::create_dir_all(&app_data_dir).context("Failed to create app data directory")?;

        let db_path = app_data_dir.join("social_studio.db");
        let conn = Connection::open(&db_path).context("Failed to open database")?;

        // Enable WAL mode for better concurrency
        conn.execute_batch(
            "PRAGMA journal_mode=WAL;
             PRAGMA synchronous=NORMAL;
             PRAGMA cache_size=10000;
             PRAGMA temp_store=MEMORY;",
        )?;

        // Create tables
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                original_filename TEXT NOT NULL,
                video_path TEXT NOT NULL,
                audio_path TEXT,
                analysis_audio_path TEXT,
                metadata_json TEXT NOT NULL,
                waveform_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS providers (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                kind TEXT NOT NULL,
                base_url TEXT NOT NULL,
                model TEXT NOT NULL,
                whisper_model TEXT,
                available_models_json TEXT,
                masked_key TEXT NOT NULL,
                api_key_encrypted TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                is_builtin INTEGER NOT NULL DEFAULT 0,
                priority INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS fonts (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                family TEXT NOT NULL,
                original_format TEXT NOT NULL,
                is_custom INTEGER NOT NULL DEFAULT 0,
                file_path TEXT NOT NULL,
                file_url TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS logos (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                width INTEGER NOT NULL,
                height INTEGER NOT NULL,
                file_path TEXT NOT NULL,
                file_url TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS export_jobs (
                job_id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                format TEXT NOT NULL,
                status TEXT NOT NULL,
                progress INTEGER NOT NULL DEFAULT 0,
                output_path TEXT,
                filename TEXT,
                error TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_projects_created ON projects(created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_export_jobs_project ON export_jobs(project_id);
            "#,
        )?;

        // Insert default built-in fonts if not exist
        Self::insert_default_fonts(&conn)?;
        Self::insert_default_providers(&conn)?;

        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
            app_data_dir,
        })
    }

    fn insert_default_fonts(conn: &Connection) -> Result<()> {
        let defaults = vec![
            ("builtin-noto-sans-arabic", "Noto Sans Arabic", "Noto Sans Arabic", "ttf", 0),
            ("builtin-vazirmatn", "Vazirmatn", "Vazirmatn", "ttf", 0),
            ("builtin-dm-sans", "DM Sans", "DM Sans", "ttf", 0),
        ];

        for (id, name, family, format, is_custom) in defaults {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM fonts WHERE id = ?1",
                    params![id],
                    |_| Ok(true),
                )
                .optional()?
                .unwrap_or(false);

            if !exists {
                let file_url = format!("/api/fonts/{}/file", id);
                conn.execute(
                    "INSERT INTO fonts (id, name, family, original_format, is_custom, file_path, file_url) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                    params![id, name, family, format, is_custom, "", file_url],
                )?;
            }
        }
        Ok(())
    }

    fn insert_default_providers(conn: &Connection) -> Result<()> {
        // Built-in Gemini provider
        let exists: bool = conn
            .query_row(
                "SELECT 1 FROM providers WHERE id = ?1",
                params!["builtin-gemini"],
                |_| Ok(true),
            )
            .optional()?
            .unwrap_or(false);

        if !exists {
            conn.execute(
                "INSERT INTO providers (id, name, kind, base_url, model, masked_key, api_key_encrypted, enabled, is_builtin, priority) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    "builtin-gemini",
                    "Google Gemini (Built-in)",
                    "builtin_gemini",
                    "https://generativelanguage.googleapis.com",
                    "gemini-4-hydrogen",
                    "****",
                    "", // No API key needed for built-in
                    1,
                    1,
                    0
                ],
            )?;
        }
        Ok(())
    }

    // ──────────────────────────────────────────────
    // Projects
    // ──────────────────────────────────────────────

    pub async fn create_project(&self, project: &ProjectData) -> Result<()> {
        let conn = self.conn.lock().await;
        conn.execute(
            r#"
            INSERT INTO projects (id, original_filename, video_path, audio_path, analysis_audio_path, metadata_json, waveform_json, created_at, updated_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
            "#,
            params![
                project.project_id,
                project.metadata.filename,
                project.video_url,
                project.audio_url,
                "", // analysis_audio_path - will be stored separately
                serde_json::to_string(&project.metadata)?,
                serde_json::to_string(&project.waveform)?,
                project.created_at,
                project.updated_at,
            ],
        )?;
        Ok(())
    }

    pub async fn list_projects(&self) -> Result<Vec<ProjectData>> {
        let conn = self.conn.lock().await;
        let mut stmt = conn.prepare(
            "SELECT id, original_filename, video_path, audio_path, metadata_json, waveform_json, created_at, updated_at FROM projects ORDER BY created_at DESC"
        )?;

        let rows = stmt.query_map([], |row| {
            let metadata_json: String = row.get(4)?;
            let waveform_json: String = row.get(5)?;
            let metadata: VideoMetadata = serde_json::from_str(&metadata_json).unwrap_or_default();
            let waveform: Vec<f64> = serde_json::from_str(&waveform_json).unwrap_or_default();

            Ok(ProjectData {
                project_id: row.get(0)?,
                metadata,
                video_url: row.get(2)?,
                audio_url: row.get(3)?,
                waveform,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        })?;

        let mut projects = Vec::new();
        for row in rows {
            projects.push(row?);
        }
        Ok(projects)
    }

    pub async fn get_project(&self, project_id: &str) -> Result<Option<ProjectData>> {
        let conn = self.conn.lock().await;
        let mut stmt = conn.prepare(
            "SELECT id, original_filename, video_path, audio_path, metadata_json, waveform_json, created_at, updated_at FROM projects WHERE id = ?1"
        )?;

        let result = stmt.query_row(params![project_id], |row| {
            let metadata_json: String = row.get(4)?;
            let waveform_json: String = row.get(5)?;
            let metadata: VideoMetadata = serde_json::from_str(&metadata_json).unwrap_or_default();
            let waveform: Vec<f64> = serde_json::from_str(&waveform_json).unwrap_or_default();

            Ok(ProjectData {
                project_id: row.get(0)?,
                metadata,
                video_url: row.get(2)?,
                audio_url: row.get(3)?,
                waveform,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        }).optional()?;

        Ok(result)
    }

    pub async fn delete_project(&self, project_id: &str) -> Result<bool> {
        let conn = self.conn.lock().await;
        let deleted = conn.execute("DELETE FROM projects WHERE id = ?1", params![project_id])?;
        Ok(deleted > 0)
    }

    // ──────────────────────────────────────────────
    // Providers
    // ──────────────────────────────────────────────

    pub async fn list_providers(&self) -> Result<Vec<AIProvider>> {
        let conn = self.conn.lock().await;
        let mut stmt = conn.prepare(
            "SELECT id, name, kind, base_url, model, whisper_model, available_models_json, masked_key, api_key_encrypted, enabled, is_builtin, priority FROM providers ORDER BY priority ASC, name ASC"
        )?;

        let rows = stmt.query_map([], |row| {
            let available_models_json: Option<String> = row.get(6)?;
            let available_models = available_models_json
                .and_then(|s| serde_json::from_str(&s).ok());

            Ok(AIProvider {
                id: row.get(0)?,
                name: row.get(1)?,
                kind: row.get(2)?,
                base_url: row.get(3)?,
                model: row.get(4)?,
                whisper_model: row.get(5)?,
                available_models,
                masked_key: row.get(7)?,
                enabled: row.get(8)?,
                is_builtin: row.get(9)?,
                priority: row.get(10)?,
            })
        })?;

        let mut providers = Vec::new();
        for row in rows {
            providers.push(row?);
        }
        Ok(providers)
    }

    pub async fn add_provider(&self, provider: &AIProvider, api_key: &str) -> Result<()> {
        let conn = self.conn.lock().await;
        let available_models_json = provider.available_models.as_ref().map(|v| serde_json::to_string(v)).transpose()?;
        let masked_key = mask_api_key(api_key);

        // Encrypt API key (simplified - in production use proper encryption)
        let encrypted_key = encrypt_key(api_key)?;

        conn.execute(
            r#"
            INSERT INTO providers (id, name, kind, base_url, model, whisper_model, available_models_json, masked_key, api_key_encrypted, enabled, is_builtin, priority)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
            "#,
            params![
                provider.id,
                provider.name,
                provider.kind,
                provider.base_url,
                provider.model,
                provider.whisper_model,
                available_models_json,
                masked_key,
                encrypted_key,
                provider.enabled as i32,
                provider.is_builtin as i32,
                provider.priority,
            ],
        )?;
        Ok(())
    }

    pub async fn update_provider(&self, id: &str, updates: &UpdateProviderRequest) -> Result<bool> {
        let conn = self.conn.lock().await;
        let mut query = "UPDATE providers SET ".to_string();
        let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
        let mut first = true;

        if let Some(model) = &updates.model {
            if !first { query.push_str(", "); }
            query.push_str("model = ?");
            params_vec.push(Box::new(model.clone()));
            first = false;
        }
        if let Some(enabled) = updates.enabled {
            if !first { query.push_str(", "); }
            query.push_str("enabled = ?");
            params_vec.push(Box::new(enabled as i32));
            first = false;
        }
        if let Some(base_url) = &updates.base_url {
            if !first { query.push_str(", "); }
            query.push_str("base_url = ?");
            params_vec.push(Box::new(base_url.clone()));
            first = false;
        }
        if let Some(api_key) = &updates.api_key {
            if !first { query.push_str(", "); }
            query.push_str("api_key_encrypted = ?, masked_key = ?");
            params_vec.push(Box::new(encrypt_key(api_key)?));
            params_vec.push(Box::new(mask_api_key(api_key)));
            first = false;
        }

        if first {
            return Ok(false); // Nothing to update
        }

        query.push_str(" WHERE id = ?");
        params_vec.push(Box::new(id.to_string()));

        let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|b| b.as_ref()).collect();
        let updated = conn.execute(&query, rusqlite::params_from_iter(params_refs))?;
        Ok(updated > 0)
    }

    pub async fn delete_provider(&self, id: &str) -> Result<bool> {
        let conn = self.conn.lock().await;
        let deleted = conn.execute("DELETE FROM providers WHERE id = ?1 AND is_builtin = 0", params![id])?;
        Ok(deleted > 0)
    }

    pub async fn move_provider(&self, id: &str, direction: &str) -> Result<Vec<AIProvider>> {
        let conn = self.conn.lock().await;
        // Get current priority
        let current_priority: i32 = conn.query_row(
            "SELECT priority FROM providers WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )?;

        let new_priority = if direction == "up" { current_priority - 1 } else { current_priority + 1 };

        // Swap with adjacent provider
        conn.execute(
            "UPDATE providers SET priority = ?1 WHERE priority = ?2 AND id != ?3",
            params![current_priority, new_priority, id],
        )?;
        conn.execute(
            "UPDATE providers SET priority = ?1 WHERE id = ?2",
            params![new_priority, id],
        )?;

        // Return updated list
        drop(conn);
        self.list_providers().await
    }

    pub async fn get_provider_with_key(&self, id: &str) -> Result<Option<(AIProvider, String)>> {
        let conn = self.conn.lock().await;
        let mut stmt = conn.prepare(
            "SELECT id, name, kind, base_url, model, whisper_model, available_models_json, masked_key, api_key_encrypted, enabled, is_builtin, priority FROM providers WHERE id = ?1"
        )?;

        let result = stmt.query_row(params![id], |row| {
            let available_models_json: Option<String> = row.get(6)?;
            let available_models = available_models_json
                .and_then(|s| serde_json::from_str(&s).ok());
            let encrypted_key: String = row.get(8)?;
            let api_key = decrypt_key(&encrypted_key)?;

            let provider = AIProvider {
                id: row.get(0)?,
                name: row.get(1)?,
                kind: row.get(2)?,
                base_url: row.get(3)?,
                model: row.get(4)?,
                whisper_model: row.get(5)?,
                available_models,
                masked_key: row.get(7)?,
                enabled: row.get(9)?,
                is_builtin: row.get(10)?,
                priority: row.get(11)?,
            };
            Ok((provider, api_key))
        }).optional()?;

        Ok(result)
    }

    // ──────────────────────────────────────────────
    // Fonts
    // ──────────────────────────────────────────────

    pub async fn list_fonts(&self) -> Result<Vec<CustomFont>> {
        let conn = self.conn.lock().await;
        let mut stmt = conn.prepare(
            "SELECT id, name, family, original_format, is_custom, file_path, file_url FROM fonts ORDER BY is_custom DESC, name ASC"
        )?;

        let rows = stmt.query_map([], |row| {
            Ok(CustomFont {
                id: row.get(0)?,
                name: row.get(1)?,
                family: row.get(2)?,
                original_format: row.get(3)?,
                is_custom: row.get(4)?,
                file_url: row.get(6)?,
            })
        })?;

        let mut fonts = Vec::new();
        for row in rows {
            fonts.push(row?);
        }
        Ok(fonts)
    }

    pub async fn add_font(&self, font: &CustomFont, file_path: &str) -> Result<()> {
        let conn = self.conn.lock().await;
        conn.execute(
            "INSERT INTO fonts (id, name, family, original_format, is_custom, file_path, file_url) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                font.id,
                font.name,
                font.family,
                font.original_format,
                font.is_custom as i32,
                file_path,
                font.file_url,
            ],
        )?;
        Ok(())
    }

    pub async fn delete_font(&self, id: &str) -> Result<bool> {
        let conn = self.conn.lock().await;
        let deleted = conn.execute("DELETE FROM fonts WHERE id = ?1 AND is_custom = 1", params![id])?;
        Ok(deleted > 0)
    }

    pub async fn get_font_path(&self, id: &str) -> Result<Option<String>> {
        let conn = self.conn.lock().await;
        let path: Option<String> = conn.query_row(
            "SELECT file_path FROM fonts WHERE id = ?1",
            params![id],
            |row| row.get(0),
        ).optional()?;
        Ok(path)
    }

    // ──────────────────────────────────────────────
    // Logos
    // ──────────────────────────────────────────────

    pub async fn list_logos(&self) -> Result<Vec<LogoAsset>> {
        let conn = self.conn.lock().await;
        let mut stmt = conn.prepare(
            "SELECT id, name, width, height, file_path, file_url FROM logos ORDER BY name ASC"
        )?;

        let rows = stmt.query_map([], |row| {
            Ok(LogoAsset {
                id: row.get(0)?,
                name: row.get(1)?,
                width: row.get(2)?,
                height: row.get(3)?,
                file_url: row.get(5)?,
            })
        })?;

        let mut logos = Vec::new();
        for row in rows {
            logos.push(row?);
        }
        Ok(logos)
    }

    pub async fn add_logo(&self, logo: &LogoAsset, file_path: &str) -> Result<()> {
        let conn = self.conn.lock().await;
        conn.execute(
            "INSERT INTO logos (id, name, width, height, file_path, file_url) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                logo.id,
                logo.name,
                logo.width,
                logo.height,
                file_path,
                logo.file_url,
            ],
        )?;
        Ok(())
    }

    pub async fn delete_logo(&self, id: &str) -> Result<bool> {
        let conn = self.conn.lock().await;
        let deleted = conn.execute("DELETE FROM logos WHERE id = ?1", params![id])?;
        Ok(deleted > 0)
    }

    pub async fn get_logo_path(&self, id: &str) -> Result<Option<String>> {
        let conn = self.conn.lock().await
        let path: Option<String> = conn.query_row(
            "SELECT file_path FROM logos WHERE id = ?1",
            params![id],
            |row| row.get(0),
        ).optional()?;
        Ok(path)
    }

    // ──────────────────────────────────────────────
    // Export Jobs
    // ──────────────────────────────────────────────

    pub async fn create_export_job(&self, job: &ExportJob) -> Result<()> {
        let conn = self.conn.lock().await;
        conn.execute(
            r#"
            INSERT INTO export_jobs (job_id, project_id, format, status, progress, output_path, filename, error, created_at, updated_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
            "#,
            params![
                job.job_id,
                job.project_id,
                job.format,
                job.status,
                job.progress,
                job.output_path,
                job.filename,
                job.error,
                job.created_at,
                job.updated_at,
            ],
        )?;
        Ok(())
    }

    pub async fn update_export_job(&self, job_id: &str, status: &str, progress: u32, error: Option<&str>, output_path: Option<&str>) -> Result<bool> {
        let conn = self.conn.lock().await;
        let updated = conn.execute(
            "UPDATE export_jobs SET status = ?1, progress = ?2, error = ?3, output_path = COALESCE(?4, output_path), updated_at = datetime('now') WHERE job_id = ?5",
            params![status, progress as i32, error, output_path, job_id],
        )?;
        Ok(updated > 0)
    }

    pub async fn get_export_job(&self, job_id: &str) -> Result<Option<ExportJob>> {
        let conn = self.conn.lock().await;
        let mut stmt = conn.prepare(
            "SELECT job_id, project_id, format, status, progress, output_path, filename, error, created_at, updated_at FROM export_jobs WHERE job_id = ?1"
        )?;

        let result = stmt.query_row(params![job_id], |row| {
            Ok(ExportJob {
                job_id: row.get(0)?,
                project_id: row.get(1)?,
                format: row.get(2)?,
                status: row.get(3)?,
                progress: row.get(4)?,
                output_path: row.get(5)?,
                filename: row.get(6)?,
                error: row.get(7)?,
                created_at: row.get(8)?,
                updated_at: row.get(9)?,
            })
        }).optional()?;

        Ok(result)
    }
}

// ──────────────────────────────────────────────
// Helper Types for Database
// ──────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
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

#[derive(Debug, Deserialize)]
pub struct UpdateProviderRequest {
    pub model: Option<String>,
    pub enabled: Option<bool>,
    pub base_url: Option<String>,
    pub api_key: Option<String>,
}

// ──────────────────────────────────────────────
// Key Management (simplified)
// ──────────────────────────────────────────────

fn mask_api_key(key: &str) -> String {
    if key.len() <= 8 {
        "****".to_string()
    } else {
        format!("{}****{}", &key[..4], &key[key.len()-4..])
    }
}

fn encrypt_key(key: &str) -> Result<String> {
    // Simple base64 encoding for now - in production use proper encryption
    use base64::{Engine as _, engine::general_purpose::STANDARD};
    Ok(STANDARD.encode(key.as_bytes()))
}

fn decrypt_key(encrypted: &str) -> Result<String> {
    use base64::{Engine as _, engine::general_purpose::STANDARD};
    let bytes = STANDARD.decode(encrypted)?;
    Ok(String::from_utf8(bytes)?)
}