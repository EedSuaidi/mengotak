use std::borrow::Cow;
use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::PngEncoder;
use image::{ColorType, ImageEncoder, ImageFormat, Rgb, RgbImage, RgbaImage};
use tauri::{AppHandle, Manager};

use crate::models::{ExportFormat, LoadedImage, UserPreferences};

const PREFS_FILENAME: &str = "preferences.json";

fn strip_data_url_prefix(input: &str) -> &str {
    match input.find("base64,") {
        Some(idx) => &input[idx + 7..],
        None => input,
    }
}

pub fn decode_png_base64(png_base64: &str) -> Result<Vec<u8>, String> {
    let raw = strip_data_url_prefix(png_base64.trim());
    BASE64
        .decode(raw)
        .map_err(|e| format!("Gagal mendekode data gambar base64: {e}"))
}

pub fn composite_rgba_on_white(rgba: &RgbaImage) -> RgbImage {
    let (w, h) = rgba.dimensions();
    let mut rgb = RgbImage::new(w, h);
    for (x, y, px) in rgba.enumerate_pixels() {
        let a = px[3] as f32 / 255.0;
        let inv_a = 1.0 - a;
        let r = (px[0] as f32 * a + 255.0 * inv_a).round().clamp(0.0, 255.0) as u8;
        let g = (px[1] as f32 * a + 255.0 * inv_a).round().clamp(0.0, 255.0) as u8;
        let b = (px[2] as f32 * a + 255.0 * inv_a).round().clamp(0.0, 255.0) as u8;
        rgb.put_pixel(x, y, Rgb([r, g, b]));
    }
    rgb
}

pub fn transcode_png_bytes(
    png_bytes: &[u8],
    format: ExportFormat,
    quality: u8,
) -> Result<Vec<u8>, String> {
    // Validate the PNG payload regardless of target format
    let img = image::load_from_memory_with_format(png_bytes, ImageFormat::Png)
        .map_err(|e| format!("Data PNG hasil render tidak valid: {e}"))?;

    match format {
        ExportFormat::Png => Ok(png_bytes.to_vec()),
        ExportFormat::Jpeg => {
            let rgba = img.to_rgba8();
            let rgb = composite_rgba_on_white(&rgba);
            let mut out = Cursor::new(Vec::new());
            let mut encoder = JpegEncoder::new_with_quality(&mut out, quality.clamp(1, 100));
            encoder
                .encode(
                    rgb.as_raw(),
                    rgb.width(),
                    rgb.height(),
                    ColorType::Rgb8.into(),
                )
                .map_err(|e| format!("Gagal menyandikan gambar JPG: {e}"))?;
            Ok(out.into_inner())
        }
        ExportFormat::Webp => {
            let mut out = Cursor::new(Vec::new());
            img.write_to(&mut out, ImageFormat::WebP)
                .map_err(|e| format!("Gagal menyandikan gambar WebP: {e}"))?;
            Ok(out.into_inner())
        }
    }
}

pub fn rgba_to_png_bytes(rgba: &[u8], width: u32, height: u32) -> Result<Vec<u8>, String> {
    let expected = (width as usize)
        .checked_mul(height as usize)
        .and_then(|v| v.checked_mul(4))
        .ok_or_else(|| "Dimensi gambar melampaui batas".to_string())?;
    if rgba.len() != expected {
        return Err(format!(
            "Ukuran buffer RGBA tidak cocok: {} != {}",
            rgba.len(),
            expected
        ));
    }
    let mut out = Vec::new();
    let encoder = PngEncoder::new(&mut out);
    encoder
        .write_image(rgba, width, height, ColorType::Rgba8.into())
        .map_err(|e| format!("Gagal mengubah gambar clipboard ke PNG: {e}"))?;
    Ok(out)
}

pub fn decode_image_file_internal(path: &Path) -> Result<LoadedImage, String> {
    let bytes = fs::read(path).map_err(|e| format!("Gagal membaca file gambar: {e}"))?;
    let detected_format = image::guess_format(&bytes)
        .map_err(|e| format!("Format file tidak dikenali sebagai gambar: {e}"))?;

    let decoded = image::load_from_memory_with_format(&bytes, detected_format)
        .map_err(|e| format!("Gagal membuka gambar: {e}"))?;
    let width = decoded.width();
    let height = decoded.height();

    let (mime, payload_bytes): (&str, Cow<[u8]>) = match detected_format {
        ImageFormat::Png => ("image/png", Cow::Borrowed(&bytes)),
        ImageFormat::Jpeg => ("image/jpeg", Cow::Borrowed(&bytes)),
        ImageFormat::WebP => ("image/webp", Cow::Borrowed(&bytes)),
        _ => {
            // Convert BMP or other formats into PNG for reliable WebView2 display
            let rgba = decoded.to_rgba8();
            let png = rgba_to_png_bytes(rgba.as_raw(), width, height)?;
            ("image/png", Cow::Owned(png))
        }
    };

    let data_url = format!("data:{mime};base64,{}", BASE64.encode(payload_bytes.as_ref()));
    let file_name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("gambar.png")
        .to_string();

    Ok(LoadedImage {
        data_url,
        width,
        height,
        file_name,
    })
}

pub fn save_exported_image_internal(
    path: &Path,
    png_base64: &str,
    format: ExportFormat,
    quality: u8,
) -> Result<usize, String> {
    let png_bytes = decode_png_base64(png_base64)?;
    let output_bytes = transcode_png_bytes(&png_bytes, format, quality)?;
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Gagal membuat direktori tujuan: {e}"))?;
        }
    }
    fs::write(path, &output_bytes).map_err(|e| format!("Gagal menyimpan file gambar: {e}"))?;
    Ok(output_bytes.len())
}

pub fn load_preferences_from_path(path: &Path) -> UserPreferences {
    match fs::read_to_string(path) {
        Ok(content) => serde_json::from_str::<UserPreferences>(&content).unwrap_or_default(),
        Err(_) => UserPreferences::default(),
    }
}

pub fn save_preferences_to_path(path: &Path, prefs: &UserPreferences) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Gagal membuat folder preferensi: {e}"))?;
    }
    let json = serde_json::to_string_pretty(prefs)
        .map_err(|e| format!("Gagal menyandikan preferensi: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Gagal menulis file preferensi: {e}"))
}

fn preferences_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Gagal mengakses folder konfigurasi aplikasi: {e}"))?;
    Ok(dir.join(PREFS_FILENAME))
}

#[tauri::command]
pub fn read_image_file(path: String) -> Result<LoadedImage, String> {
    decode_image_file_internal(Path::new(&path))
}

#[tauri::command]
pub fn save_exported_image(
    path: String,
    png_base64: String,
    format: ExportFormat,
    quality: u8,
) -> Result<usize, String> {
    save_exported_image_internal(Path::new(&path), &png_base64, format, quality)
}

#[tauri::command]
pub fn read_clipboard_image() -> Result<Option<LoadedImage>, String> {
    let mut clipboard =
        arboard::Clipboard::new().map_err(|e| format!("Gagal mengakses clipboard sistem: {e}"))?;

    match clipboard.get_image() {
        Ok(img_data) => {
            let width = img_data.width as u32;
            let height = img_data.height as u32;
            let png = rgba_to_png_bytes(img_data.bytes.as_ref(), width, height)?;
            let data_url = format!("data:image/png;base64,{}", BASE64.encode(&png));
            Ok(Some(LoadedImage {
                data_url,
                width,
                height,
                file_name: "screenshot-clipboard.png".to_string(),
            }))
        }
        Err(arboard::Error::ContentNotAvailable) => Ok(None),
        Err(e) => Err(format!("Gagal membaca gambar dari clipboard: {e}")),
    }
}

#[tauri::command]
pub fn write_clipboard_image(png_base64: String) -> Result<(), String> {
    let png_bytes = decode_png_base64(&png_base64)?;
    let decoded = image::load_from_memory_with_format(&png_bytes, ImageFormat::Png)
        .map_err(|e| format!("Gagal mendekode gambar untuk clipboard: {e}"))?;
    let rgba = decoded.to_rgba8();
    let width = rgba.width() as usize;
    let height = rgba.height() as usize;

    let mut clipboard =
        arboard::Clipboard::new().map_err(|e| format!("Gagal mengakses clipboard sistem: {e}"))?;
    clipboard
        .set_image(arboard::ImageData {
            width,
            height,
            bytes: Cow::Owned(rgba.into_raw()),
        })
        .map_err(|e| format!("Gagal menyalin gambar ke clipboard: {e}"))
}

#[tauri::command]
pub fn load_preferences(app: AppHandle) -> Result<UserPreferences, String> {
    let path = preferences_file_path(&app)?;
    Ok(load_preferences_from_path(&path))
}

#[tauri::command]
pub fn save_preferences(app: AppHandle, prefs: UserPreferences) -> Result<(), String> {
    let path = preferences_file_path(&app)?;
    save_preferences_to_path(&path, &prefs)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    fn make_sample_png_base64(width: u32, height: u32) -> String {
        let mut img = RgbaImage::new(width, height);
        for y in 0..height {
            for x in 0..width {
                // Top half semi-transparent red, bottom half opaque blue
                if y < height / 2 {
                    img.put_pixel(x, y, Rgba([229, 25, 25, 128]));
                } else {
                    img.put_pixel(x, y, Rgba([20, 80, 220, 255]));
                }
            }
        }
        let png = rgba_to_png_bytes(img.as_raw(), width, height).expect("encode sample png");
        format!("data:image/png;base64,{}", BASE64.encode(png))
    }

    #[test]
    fn transcodes_png_jpeg_and_webp_cleanly() {
        let data_url = make_sample_png_base64(16, 12);
        let png_bytes = decode_png_base64(&data_url).unwrap();

        let out_png = transcode_png_bytes(&png_bytes, ExportFormat::Png, 90).unwrap();
        assert_eq!(image::guess_format(&out_png).unwrap(), ImageFormat::Png);

        let out_jpg = transcode_png_bytes(&png_bytes, ExportFormat::Jpeg, 92).unwrap();
        assert_eq!(image::guess_format(&out_jpg).unwrap(), ImageFormat::Jpeg);
        let jpg_img = image::load_from_memory(&out_jpg).unwrap();
        assert_eq!((jpg_img.width(), jpg_img.height()), (16, 12));

        let out_webp = transcode_png_bytes(&png_bytes, ExportFormat::Webp, 90).unwrap();
        assert_eq!(image::guess_format(&out_webp).unwrap(), ImageFormat::WebP);
        let webp_img = image::load_from_memory(&out_webp).unwrap();
        assert_eq!((webp_img.width(), webp_img.height()), (16, 12));
    }

    #[test]
    fn jpeg_alpha_compositing_uses_white_background() {
        let mut rgba = RgbaImage::new(2, 1);
        rgba.put_pixel(0, 0, Rgba([0, 0, 0, 0])); // fully transparent -> white
        rgba.put_pixel(1, 0, Rgba([200, 100, 50, 255])); // opaque -> unchanged

        let rgb = composite_rgba_on_white(&rgba);
        assert_eq!(rgb.get_pixel(0, 0), &Rgb([255, 255, 255]));
        assert_eq!(rgb.get_pixel(1, 0), &Rgb([200, 100, 50]));
    }

    #[test]
    fn saves_and_reloads_image_files() {
        let tmp_dir = std::env::temp_dir().join("mengotak_rust_unit_tests");
        fs::create_dir_all(&tmp_dir).unwrap();
        let png_path = tmp_dir.join("test_export.png");
        let jpg_path = tmp_dir.join("test_export.jpg");
        let data_url = make_sample_png_base64(32, 24);

        let png_size =
            save_exported_image_internal(&png_path, &data_url, ExportFormat::Png, 100).unwrap();
        assert!(png_size > 0);
        let loaded_png = decode_image_file_internal(&png_path).unwrap();
        assert_eq!(loaded_png.width, 32);
        assert_eq!(loaded_png.height, 24);
        assert_eq!(loaded_png.file_name, "test_export.png");
        assert!(loaded_png.data_url.starts_with("data:image/png;base64,"));

        let jpg_size =
            save_exported_image_internal(&jpg_path, &data_url, ExportFormat::Jpeg, 88).unwrap();
        assert!(jpg_size > 0);
        let loaded_jpg = decode_image_file_internal(&jpg_path).unwrap();
        assert_eq!(loaded_jpg.width, 32);
        assert_eq!(loaded_jpg.height, 24);
        assert!(loaded_jpg.data_url.starts_with("data:image/jpeg;base64,"));

        let _ = fs::remove_dir_all(&tmp_dir);
    }

    #[test]
    fn preferences_round_trip_and_fallback_default() {
        let tmp_dir = std::env::temp_dir().join("mengotak_prefs_unit_test");
        let _ = fs::remove_dir_all(&tmp_dir);
        let prefs_path = tmp_dir.join("preferences.json");

        // Missing file returns default
        let default_prefs = load_preferences_from_path(&prefs_path);
        assert_eq!(default_prefs.theme, "dark");
        assert_eq!(default_prefs.default_style.color, "#E51919");
        assert_eq!(default_prefs.default_style.badge_anchor, "top-right");

        let mut custom = default_prefs.clone();
        custom.theme = "light".to_string();
        custom.start_number = 5;
        custom.default_style.stroke_width = 6.0;
        save_preferences_to_path(&prefs_path, &custom).unwrap();

        let reloaded = load_preferences_from_path(&prefs_path);
        assert_eq!(reloaded, custom);

        let _ = fs::remove_dir_all(&tmp_dir);
    }
}
