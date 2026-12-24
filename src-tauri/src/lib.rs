pub mod commands;
pub mod models;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::read_image_file,
            commands::save_exported_image,
            commands::read_clipboard_image,
            commands::write_clipboard_image,
            commands::load_preferences,
            commands::save_preferences,
        ])
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan aplikasi Mengotak");
}
