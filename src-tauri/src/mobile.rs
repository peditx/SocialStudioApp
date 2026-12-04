use tauri::{command, AppHandle, Manager, Runtime, State};
use serde::{Deserialize, Serialize};

use crate::types::{DeviceInfo, PermissionStatus, SafeArea};

// ──────────────────────────────────────────────
// Device Info & Safe Area
// ──────────────────────────────────────────────

#[command]
pub async fn get_device_info(app: AppHandle) -> Result<DeviceInfo, String> {
    #[cfg(target_os = "android")]
    {
        // Get Android device info via JNI
        let model = std::env::var("ANDROID_DEVICE_MODEL").unwrap_or_else(|_| "Unknown".to_string());
        let os_version = std::env::var("ANDROID_VERSION").unwrap_or_else(|_| "Unknown".to_string());

        let package_info = app.package_info();

        Ok(DeviceInfo {
            platform: "android".to_string(),
            model,
            os_version,
            app_version: package_info.version.to_string(),
            is_tablet: false, // Would need JNI to detect properly
            has_notch: false, // Would need JNI to detect properly
            safe_area: SafeArea { top: 0., bottom: 0., left: 0., right: 0. },
        })
    }

    #[cfg(not(target_os = "android"))]
    {
        let package_info = app.package_info();
        Ok(DeviceInfo {
            platform: "desktop".to_string(),
            model: "Desktop".to_string(),
            os_version: std::env::consts::OS.to_string(),
            app_version: package_info.version.to_string(),
            is_tablet: false,
            has_notch: false,
            safe_area: SafeArea { top: 0., bottom: 0., left: 0., right: 0. },
        })
    }
}

// ──────────────────────────────────────────────
// Permissions (Runtime)
// ──────────────────────────────────────────────

#[command]
pub async fn check_permission(
    permission: String,
    app: AppHandle,
) -> Result<PermissionStatus, String> {
    #[cfg(target_os = "android")]
    {
        use tauri::plugin::{PermissionState, PermissionsPluginExt};

        let plugin = app.permissions();
        let state = plugin.check_permission(&permission).await
            .map_err(|e| e.to_string())?;

        Ok(PermissionStatus {
            granted: matches!(state, PermissionState::Granted),
            can_request: matches!(state, PermissionState::Prompt | PermissionState::PromptWithRationale),
        })
    }

    #[cfg(not(target_os = "android"))]
    {
        // Desktop: permissions are generally granted
        Ok(PermissionStatus {
            granted: true,
            can_request: false,
        })
    }
}

#[command]
pub async fn request_permission(
    permission: String,
    app: AppHandle,
) -> Result<PermissionStatus, String> {
    #[cfg(target_os = "android")]
    {
        use tauri::plugin::{PermissionState, PermissionsPluginExt};

        let plugin = app.permissions();
        let state = plugin.check_permission(&permission).await
            .map_err(|e| e.to_string())?;

        match state {
            PermissionState::Granted => Ok(PermissionStatus { granted: true, can_request: false }),
            PermissionState::Denied => Ok(PermissionStatus { granted: false, can_request: false }),
            PermissionState::Prompt | PermissionState::PromptWithRationale => {
                let result = plugin.request_permission(&permission).await
                    .map_err(|e| e.to_string())?;
                Ok(PermissionStatus {
                    granted: matches!(result, PermissionState::Granted),
                    can_request: true
                })
            }
        }
    }

    #[cfg(not(target_os = "android"))]
    {
        Ok(PermissionStatus {
            granted: true,
            can_request: false,
        })
    }
}

// ──────────────────────────────────────────────
// Haptics (Mobile Only)
// ──────────────────────────────────────────────

#[command]
pub async fn haptic_feedback(style: String) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        use tauri::Manager;
        // Use Tauri's vibration plugin or direct JNI
        // For now, return success
        Ok(())
    }

    #[cfg(target_os = "ios")]
    {
        // Use UIImpactFeedbackGenerator via JNI
        Ok(())
    }

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        // Desktop: no haptics
        Ok(())
    }
}

// ──────────────────────────────────────────────
// Biometric Auth (Mobile Only)
// ──────────────────────────────────────────────

#[command]
pub async fn authenticate_biometric(
    reason: String,
    app: AppHandle,
) -> Result<bool, String> {
    #[cfg(target_os = "android")]
    {
        use tauri_plugin_biometric::BiometricExt;

        match app.authenticate_biometric(&reason).await {
            Ok(_) => Ok(true),
            Err(e) => Err(e.to_string()),
        }
    }

    #[cfg(target_os = "ios")]
    {
        use tauri_plugin_biometric::BiometricExt;

        match app.authenticate_biometric(&reason).await {
            Ok(_) => Ok(true),
            Err(e) => Err(e.to_string()),
        }
    }

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        Err("Biometric authentication only available on mobile".to_string())
    }
}