use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LoadedImage {
    pub data_url: String,
    pub width: u32,
    pub height: u32,
    pub file_name: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    Png,
    Jpeg,
    Webp,
}

impl Default for ExportFormat {
    fn default() -> Self {
        Self::Png
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct BoxStylePrefs {
    pub color: String,
    pub stroke_width: f64,
    pub border_radius: f64,
    pub badge_font_size: f64,
    pub badge_anchor: String,
    pub badge_placement: String,
    pub badge_shape: String,
    pub text_color_mode: String,
    pub custom_text_color: String,
}

impl Default for BoxStylePrefs {
    fn default() -> Self {
        Self {
            color: "#E51919".to_string(),
            stroke_width: 3.0,
            border_radius: 0.0,
            badge_font_size: 20.0,
            badge_anchor: "top-right".to_string(),
            badge_placement: "outside".to_string(),
            badge_shape: "square".to_string(),
            text_color_mode: "auto".to_string(),
            custom_text_color: "#FFFFFF".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct UserPreferences {
    pub theme: String,
    pub default_style: BoxStylePrefs,
    pub start_number: u32,
    pub auto_expand_export: bool,
    pub last_export_format: ExportFormat,
    pub last_export_quality: u8,
}

impl Default for UserPreferences {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            default_style: BoxStylePrefs::default(),
            start_number: 1,
            auto_expand_export: true,
            last_export_format: ExportFormat::Png,
            last_export_quality: 92,
        }
    }
}
