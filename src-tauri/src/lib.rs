pub mod mask;
pub mod mcp;
pub mod puff;
pub mod vault;

use mask::Masker;
use notify::{RecursiveMode, Watcher};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::menu::MenuBuilder;
use tauri::tray::{TrayIconBuilder, TrayIconEvent};
use tauri::utils::platform::bundle_type;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::{Update, UpdaterExt};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};
use vault::{as_context, Access, Note, Project, Result, Section, Template, Trashed, Vault};

const TRAY: &str = "noted";
const REMEMBERED: StateFlags = StateFlags::SIZE.union(StateFlags::MAXIMIZED);

#[derive(Serialize)]
struct Handoff {
    text: String,
    masked: usize,
}

#[derive(Serialize)]
struct Setup {
    /// The program that AI apps start, with "mcp" behind it.
    program: String,
    folder: String,
    version: String,
    shortcut: Option<String>,
}

/// The quick note shortcut that works right now, if any.
struct Shortcut(Mutex<Option<String>>);

/// The newer version that was found, and its installer once it is downloaded.
#[derive(Default)]
struct NewVersion(Mutex<Option<(Update, Vec<u8>)>>);

#[tauri::command(async)]
fn list_projects(vault: State<Vault>) -> Result<Vec<Project>> {
    vault.projects()
}

#[tauri::command(async)]
fn list_sections(vault: State<Vault>) -> Result<Vec<Section>> {
    vault.sections()
}

#[tauri::command(async)]
fn save_sections(vault: State<Vault>, sections: Vec<Section>) -> Result<()> {
    vault.save_sections(sections)
}

#[tauri::command(async)]
fn create_project(vault: State<Vault>, name: String) -> Result<Project> {
    vault.create_project(&name)
}

#[tauri::command(async)]
fn set_access(vault: State<Vault>, project: String, access: Access) -> Result<()> {
    vault.set_access(&project, access)
}

#[tauri::command(async)]
fn earlier_note(vault: State<Vault>, project: String, id: String) -> Result<Note> {
    vault.earlier(&project, &id)
}

/// Settles what an assistant changed in a note.
#[tauri::command(async)]
fn settle_note(vault: State<Vault>, project: String, id: String, keep: bool) -> Result<Note> {
    if keep {
        vault.keep_changes(&project, &id)
    } else {
        vault.undo_changes(&project, &id)
    }
}

#[tauri::command(async)]
fn rename_links(vault: State<Vault>, project: String, id: String, old: String) -> Result<()> {
    vault.rename_links(&project, &id, &old)
}

#[tauri::command(async)]
fn set_color(vault: State<Vault>, project: String, color: String) -> Result<()> {
    vault.set_color(&project, &color)
}

#[tauri::command(async)]
fn list_notes(vault: State<Vault>, project: String) -> Result<Vec<Note>> {
    vault.notes(&project)
}

#[tauri::command(async)]
fn save_note(vault: State<Vault>, note: Note) -> Result<Note> {
    vault.save(note)
}

#[tauri::command(async)]
fn trash_note(vault: State<Vault>, project: String, id: String) -> Result<String> {
    vault.trash(&project, &id)
}

#[tauri::command(async)]
fn move_note(vault: State<Vault>, project: String, id: String, to: String) -> Result<Note> {
    vault.move_note(&project, &id, &to)
}

#[tauri::command(async)]
fn rename_project(vault: State<Vault>, project: String, name: String) -> Result<()> {
    vault.rename_project(&project, &name)
}

#[tauri::command(async)]
fn trash_project(vault: State<Vault>, project: String) -> Result<String> {
    vault.trash_project(&project)
}

#[tauri::command(async)]
fn list_trash(vault: State<Vault>) -> Result<Vec<Trashed>> {
    vault.trashed()
}

#[tauri::command(async)]
fn restore(vault: State<Vault>, key: String) -> Result<()> {
    vault.restore(&key)
}

#[tauri::command(async)]
fn empty_trash(vault: State<Vault>) -> Result<()> {
    vault.empty_trash()
}

#[tauri::command(async)]
fn save_sketch(vault: State<Vault>, svg: String) -> Result<String> {
    vault.save_sketch(&svg)
}

#[tauri::command(async)]
fn read_sketch(vault: State<Vault>, id: String) -> Result<String> {
    vault.sketch(&id)
}

/// Gets the picture as raw bytes, because JSON would make it several times larger.
#[tauri::command(async)]
fn save_image(vault: State<Vault>, request: Request) -> Result<String> {
    match request.body() {
        InvokeBody::Raw(bytes) => vault.save_image(bytes),
        _ => Err("This picture could not be read.".into()),
    }
}

#[tauri::command(async)]
fn read_image(vault: State<Vault>, name: String) -> Result<Response> {
    vault.image(&name).map(Response::new)
}

#[tauri::command(async)]
fn list_templates(vault: State<Vault>) -> Result<Vec<Template>> {
    vault.templates()
}

#[tauri::command(async)]
fn save_template(vault: State<Vault>, name: String, body: String) -> Result<String> {
    vault.save_template(&name, &body)
}

#[tauri::command(async)]
fn delete_template(vault: State<Vault>, name: String) -> Result<()> {
    vault.delete_template(&name)
}

#[tauri::command(async)]
fn search(vault: State<Vault>, query: String) -> Result<Vec<Note>> {
    vault.search(&query, None, false)
}

fn build_handoff(vault: &Vault, project: &str, ids: &[String]) -> Result<Handoff> {
    let notes = ids
        .iter()
        .map(|id| vault.note(project, id).map(|n| as_context(&n)))
        .collect::<Result<Vec<_>>>()?;
    if notes.is_empty() {
        return Err("Select at least one note.".into());
    }
    let mut masker = Masker::default();
    let text = masker.mask(&format!("# Notes from {project}\n\n{}", notes.join("\n")));
    Ok(Handoff {
        text,
        masked: masker.count(),
    })
}

#[tauri::command(async)]
fn preview_handoff(vault: State<Vault>, project: String, ids: Vec<String>) -> Result<Handoff> {
    build_handoff(&vault, &project, &ids)
}

/// Sends exactly the text the user saw in the preview.
#[tauri::command(async)]
fn send_handoff(app: AppHandle, vault: State<Vault>, project: String, text: String) -> Result<()> {
    vault.write_handoff(&project, &text)?;
    app.clipboard().write_text(text).map_err(|e| e.to_string())
}

/// Whether Claude Code is on this computer, so Puff can answer with it.
#[tauri::command(async)]
fn puff_ready() -> bool {
    puff::find().is_some()
}

#[tauri::command(async)]
fn ask_puff(
    vault: State<Vault>,
    project: String,
    question: String,
    ids: Vec<String>,
    earlier: Vec<puff::Earlier>,
    options: puff::Options,
) -> Result<puff::Reply> {
    puff::ask(&vault, &project, &question, &ids, &earlier, &options)
}

#[tauri::command(async)]
fn mask_text(text: String) -> Handoff {
    let mut masker = Masker::default();
    let text = masker.mask(&text);
    Handoff {
        text,
        masked: masker.count(),
    }
}

/// NOTED_REPORT_DIR overrides the Downloads folder.
fn report_dir() -> Result<PathBuf> {
    std::env::var_os("NOTED_REPORT_DIR")
        .map(PathBuf::from)
        .or_else(dirs::download_dir)
        .ok_or("No Downloads folder found.".into())
}

#[tauri::command(async)]
fn export_report(vault: State<Vault>, text: String) -> Result<String> {
    vault.export_report(&report_dir()?, &text)
}

#[tauri::command(async)]
fn open_report(app: AppHandle, name: String) -> Result<()> {
    let folder = report_dir()?.join(vault::safe_name(&name)?);
    if !folder.join("report.md").is_file() {
        return Err("This report is gone.".into());
    }
    app.opener()
        .open_path(folder.display().to_string(), None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn copy_text(app: AppHandle, text: String) -> Result<()> {
    app.clipboard().write_text(text).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn setup_info(app: AppHandle, vault: State<Vault>, shortcut: State<Shortcut>) -> Result<Setup> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(Setup {
        program: exe.display().to_string(),
        folder: vault.root().display().to_string(),
        version: app.package_info().version.to_string(),
        shortcut: shortcut.0.lock().unwrap().clone(),
    })
}

/// Switches the quick note shortcut. The old one stays when the new one is taken.
#[tauri::command(async)]
fn set_shortcut(app: AppHandle, current: State<Shortcut>, shortcut: String) -> Result<()> {
    let mut current = current.0.lock().unwrap();
    if current.as_deref() == Some(shortcut.as_str()) {
        return Ok(());
    }
    let keys = app.global_shortcut();
    keys.register(shortcut.as_str())
        .map_err(|_| format!("{shortcut} is already used by another app."))?;
    if let Some(old) = current.replace(shortcut) {
        let _ = keys.unregister(old.as_str());
    }
    Ok(())
}

#[tauri::command(async)]
fn starts_with_windows(app: AppHandle) -> Result<bool> {
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn set_start_with_windows(app: AppHandle, enabled: bool) -> Result<()> {
    let startup = app.autolaunch();
    if enabled {
        startup.enable()
    } else {
        startup.disable()
    }
    .map_err(|e| e.to_string())
}

/// The tray icon only shows while Noted may run without a window.
#[tauri::command(async)]
fn set_background(app: AppHandle, enabled: bool) -> Result<()> {
    app.tray_by_id(TRAY)
        .ok_or("The tray icon is missing.")?
        .set_visible(enabled)
        .map_err(|e| e.to_string())
}

/// Returns the version that can be installed, if there is a newer one.
#[tauri::command]
async fn check_update(app: AppHandle, found: State<'_, NewVersion>) -> Result<Option<String>> {
    // the installer replaces an installed copy, and this is not one
    if bundle_type().is_none() {
        return Err("This copy was built from source, so it cannot update itself.".into());
    }
    let handle = app.clone();
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(20))
        .on_before_exit(move || {
            let _ = handle.save_window_state(REMEMBERED);
            handle.cleanup_before_exit();
        })
        .build()
        .map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?;
    let version = update.as_ref().map(|u| u.version.clone());
    *found.0.lock().unwrap() = update.map(|u| (u, Vec::new()));
    Ok(version)
}

#[tauri::command]
async fn download_update(found: State<'_, NewVersion>) -> Result<()> {
    let update = found.0.lock().unwrap().as_ref().map(|(u, _)| u.clone());
    let update = update.ok_or("There is no update.")?;
    // this also checks the signature
    let installer = update
        .download(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())?;
    *found.0.lock().unwrap() = Some((update, installer));
    Ok(())
}

/// Starts the installer, which closes Noted and opens it again.
#[tauri::command(async)]
fn install_update(found: State<NewVersion>) -> Result<()> {
    match found.0.lock().unwrap().take() {
        Some((update, installer)) if !installer.is_empty() => {
            update.install(installer).map_err(|e| e.to_string())
        }
        _ => Err("The update is not downloaded yet.".into()),
    }
}

fn open_capture(app: &AppHandle) {
    show(app, "capture");
    let _ = app.emit_to("capture", "capture-opened", ());
}

fn add_tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = MenuBuilder::new(app)
        .text("open", "Open Noted")
        .text("capture", "Quick note")
        .separator()
        .text("quit", "Quit")
        .build()?;
    let mut tray = TrayIconBuilder::with_id(TRAY)
        .tooltip("Noted")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show(app, "main"),
            "capture" => open_capture(app),
            // the window saves the open note before it closes
            _ => {
                let _ = app.emit_to("main", "quit", ());
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::DoubleClick { .. } = event {
                show(tray.app_handle(), "main");
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?.set_visible(false)
}

#[tauri::command(async)]
fn open_folder(app: AppHandle, vault: State<Vault>) -> Result<()> {
    app.opener()
        .open_path(vault.root().display().to_string(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Only files on a drive. Asking for a network share would send the user's login to it.
fn on_a_drive(path: &str) -> bool {
    let bytes = path.as_bytes();
    bytes.len() > 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && matches!(bytes[2], b'\\' | b'/')
        && !path[3..].contains(':')
}

/// Selects the file in Explorer. It is never opened, because that would run scripts.
#[tauri::command(async)]
fn show_file(app: AppHandle, path: String) -> Result<()> {
    if !on_a_drive(&path) {
        return Err("Only files on this computer can be shown.".into());
    }
    let path = PathBuf::from(path.replace('/', "\\"));
    if !path.exists() {
        return Err("This file does not exist any more.".into());
    }
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|e| e.to_string())
}

fn show(app: &AppHandle, label: &str) {
    if let Some(window) = app.get_webview_window(label) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn watch(app: AppHandle, vault: &Vault) -> notify::Result<()> {
    let (tx, rx) = std::sync::mpsc::channel();
    let mut watcher = notify::recommended_watcher(tx)?;
    watcher.watch(vault.root(), RecursiveMode::Recursive)?;
    std::thread::spawn(move || {
        let _watcher = watcher;
        while let Ok(first) = rx.recv() {
            let mut changed = !matches!(first, Ok(ref e) if e.kind.is_access());
            // One save causes several events, so wait until they stop.
            while let Ok(event) = rx.recv_timeout(Duration::from_millis(150)) {
                changed |= !matches!(event, Ok(ref e) if e.kind.is_access());
            }
            if changed {
                let _ = app.emit("vault-changed", ());
            }
        }
    });
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            show(app, "main")
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(REMEMBERED)
                .build(),
        )
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _, event| {
                    if event.state() == ShortcutState::Pressed {
                        open_capture(app);
                    }
                })
                .build(),
        )
        .setup(|app| {
            let vault = Vault::open_default()?;
            if let Err(e) = watch(app.handle().clone(), &vault) {
                eprintln!("Changes from other apps will not show live: {e}");
            }
            app.manage(vault);
            // the window sets the shortcut from its settings
            app.manage(Shortcut(Mutex::new(None)));
            app.manage(NewVersion::default());
            add_tray(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "capture" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            if matches!(event, WindowEvent::Destroyed) && window.label() == "main" {
                window.app_handle().exit(0);
            }
        })
        .invoke_handler(tauri::generate_handler![
            list_projects,
            list_sections,
            save_sections,
            create_project,
            set_access,
            earlier_note,
            settle_note,
            rename_links,
            list_notes,
            save_note,
            trash_note,
            move_note,
            rename_project,
            trash_project,
            list_trash,
            restore,
            empty_trash,
            save_sketch,
            read_sketch,
            save_image,
            read_image,
            list_templates,
            save_template,
            delete_template,
            set_color,
            mask_text,
            puff_ready,
            ask_puff,
            export_report,
            open_report,
            set_shortcut,
            starts_with_windows,
            set_start_with_windows,
            set_background,
            search,
            preview_handoff,
            send_handoff,
            copy_text,
            setup_info,
            check_update,
            download_update,
            install_update,
            open_folder,
            show_file
        ])
        .run(tauri::generate_context!())
        .expect("Noted could not start");
}

#[cfg(test)]
mod tests {
    use super::on_a_drive;

    #[test]
    fn only_files_on_a_drive_can_be_shown() {
        assert!(on_a_drive(r"C:\Users\Me\poc.js") && on_a_drive("d:/x"));
        for path in [
            r"\\server\share\x",
            "//server/share",
            r"\\?\C:\x",
            "C:x",
            "C:\\",
            "https://a.test",
            r"C:\x:stream",
            "é:\\x",
        ] {
            assert!(!on_a_drive(path), "{path}");
        }
    }
}
