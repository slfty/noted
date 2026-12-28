//! Notes are plain Markdown files: <vault>/<project>/<note>.md.
use chrono::Local;
use regex::{Captures, Regex};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{Duration, UNIX_EPOCH};

pub type Result<T> = std::result::Result<T, String>;

const KINDS: [&str; 4] = ["note", "request", "code", "output"];
const STATUSES: [&str; 4] = ["none", "next", "worked", "dead-end"];
const REPORTS: [&str; 6] = [
    "",
    "reported",
    "confirmed",
    "fixed",
    "declined",
    "duplicate",
];
const SEVERITIES: [&str; 5] = ["", "critical", "high", "medium", "low"];
const PLANS: [&str; 4] = ["none", "todo", "doing", "done"];
const COLORS: [&str; 9] = [
    "", "red", "orange", "yellow", "green", "teal", "blue", "violet", "pink",
];
const SKETCHES: &str = ".sketches";
const HISTORY: &str = ".history";
const IMAGES: &str = ".images";
const TEMPLATES: &str = ".templates";
const SECTIONS: &str = ".sections.json";
const MAX_IMAGE: usize = 25_000_000;
const HANDOFF: &str = ".handoff.md";
const TRASHED_PROJECTS: &str = ".projects";

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Note {
    pub project: String,
    pub id: String,
    pub title: String,
    pub kind: String,
    pub status: String,
    pub author: String,
    /// Written by an assistant and not accepted by the person yet.
    pub pending: bool,
    /// The assistant that changed this note since the person last looked, or empty.
    pub changed_by: String,
    /// Stays at the top of the list.
    pub pinned: bool,
    /// Column on the planning board.
    pub plan: String,
    /// A day like 2026-12-31, or empty.
    pub due: String,
    /// The kind of vulnerability, like XSS, or empty.
    pub weakness: String,
    /// Critical, high, medium, low, or empty.
    pub severity: String,
    /// What happened to its report. Empty means not reported.
    pub report: String,
    /// Web address of the report.
    pub report_link: String,
    /// The day it was sent, like 2026-12-31, or empty.
    pub reported: String,
    pub bounty: String,
    /// The day to ask again when nobody answered.
    pub remind: String,
    pub created: String,
    pub updated: String,
    pub body: String,
    /// Changes whenever the file changes, so edits never overwrite newer text.
    pub rev: String,
    /// Frontmatter lines from other apps, kept as they are.
    #[serde(skip)]
    pub extra: Vec<String>,
}

/// What assistants may do in a project.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Access {
    Private,
    /// Read, and suggest notes.
    Read,
    /// Also write, change and trash notes.
    Edit,
}

#[derive(Clone, Debug, Serialize)]
pub struct Project {
    pub id: String,
    pub name: String,
    pub access: Access,
    pub color: String,
    pub notes: usize,
    pub pending: usize,
    pub changed: usize,
    pub updated: String,
}

/// A group of projects in the sidebar. Projects in no section are not listed anywhere.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Section {
    pub id: String,
    pub name: String,
    pub folded: bool,
    /// Ids in the order they are shown. They stay when a project is in the trash.
    pub projects: Vec<String>,
}

/// A deleted note or project that can still come back.
#[derive(Clone, Debug, Serialize)]
pub struct Trashed {
    pub key: String,
    pub title: String,
    pub project: String,
    pub is_project: bool,
}

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Meta {
    name: String,
    shared: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    editable: bool,
    #[serde(skip_serializing_if = "String::is_empty")]
    color: String,
    created: String,
}

/// Text to start a note with.
#[derive(Clone, Debug, Serialize)]
pub struct Template {
    pub name: String,
    pub body: String,
}

impl Meta {
    fn access(&self) -> Access {
        match (self.shared, self.editable) {
            (false, _) => Access::Private,
            (true, false) => Access::Read,
            (true, true) => Access::Edit,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct Brief {
    pub last: Vec<Note>,
    pub next: Vec<Note>,
    pub worked: Vec<Note>,
    pub dead_ends: Vec<Note>,
}

#[derive(Clone)]
pub struct Vault {
    root: PathBuf,
}

fn io(e: std::io::Error) -> String {
    e.to_string()
}

fn now() -> String {
    Local::now().format("%Y-%m-%dT%H:%M:%S%:z").to_string()
}

/// A single file or folder name that cannot leave the vault.
pub fn safe_name(name: &str) -> Result<&str> {
    let stem = name
        .split('.')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_uppercase();
    let device = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.as_bytes()[3].is_ascii_digit());
    let bad = name.is_empty()
        || name.chars().count() > 120
        || name.starts_with('.')
        || name.ends_with(['.', ' '])
        || name
            .chars()
            .any(|c| c.is_control() || r#"/\:*?"<>|"#.contains(c));
    if bad || device {
        return Err(format!("Not a valid name: {name}"));
    }
    Ok(name)
}

fn slug(text: &str) -> String {
    let mut out = String::new();
    for c in text.chars().flat_map(char::to_lowercase) {
        if c.is_alphanumeric() {
            out.push(c);
        } else if !out.ends_with('-') && !out.is_empty() {
            out.push('-');
        }
        if out.chars().count() >= 48 {
            break;
        }
    }
    out.trim_end_matches('-').to_string()
}

fn one_line(text: &str, longest: usize) -> String {
    let words = text.split_whitespace().collect::<Vec<_>>().join(" ");
    words.chars().take(longest).collect()
}

fn allowed(value: &str, list: &[&str]) -> String {
    if list.contains(&value) {
        value
    } else {
        list[0]
    }
    .to_string()
}

/// Keeps a real date and drops anything else.
fn day(value: &str) -> String {
    chrono::NaiveDate::parse_from_str(value, "%Y-%m-%d")
        .map(|date| date.to_string())
        .unwrap_or_default()
}

fn web_link(value: &str) -> String {
    let link = one_line(value, 500);
    let known = link.starts_with("https://") || link.starts_with("http://");
    if known {
        link
    } else {
        String::new()
    }
}

/// Links find a note even when marks or capitals in its title differ.
fn link_key(title: &str) -> String {
    title
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
}

/// A title without the characters that mean something in Markdown or in a link.
fn link_name(title: &str) -> String {
    let plain = title.replace("://", " ").replace("www.", "www ");
    let marks = |c: char| r"[]|*_`~<>\@".contains(c);
    one_line(&plain.replace(marks, " "), 160)
}

fn first_line(body: &str) -> String {
    let line = body
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty() && !l.starts_with("```") && !l.starts_with("!["))
        .unwrap_or("Untitled");
    line.trim_start_matches('#')
        .trim()
        .chars()
        .take(90)
        .collect()
}

fn unquote(value: &str) -> String {
    let value = value.trim();
    if value.starts_with('"') {
        if let Ok(text) = serde_json::from_str::<String>(value) {
            return text;
        }
    }
    value.trim_matches('\'').to_string()
}

fn parse(raw: &str) -> Note {
    let text = raw.trim_start_matches('\u{feff}').replace("\r\n", "\n");
    let mut note = Note {
        author: "me".into(),
        ..Default::default()
    };
    let front = text.strip_prefix("---\n").and_then(|rest| {
        rest.split_once("\n---\n")
            .or_else(|| rest.strip_suffix("\n---").map(|f| (f, "")))
    });
    let Some((front, body)) = front else {
        note.body = text;
        note.kind = allowed("", &KINDS);
        note.status = allowed("", &STATUSES);
        note.plan = allowed("", &PLANS);
        return note;
    };
    for line in front.lines() {
        let (key, value) = line.split_once(':').unwrap_or((line, ""));
        match key {
            "title" => note.title = unquote(value),
            "kind" => note.kind = unquote(value),
            "status" => note.status = unquote(value),
            "author" => note.author = unquote(value),
            "pending" => note.pending = value.trim() == "true",
            "changed_by" => note.changed_by = unquote(value),
            "pinned" => note.pinned = value.trim() == "true",
            "plan" => note.plan = unquote(value),
            "due" => note.due = day(&unquote(value)),
            "weakness" => note.weakness = one_line(&unquote(value), 40),
            "severity" => note.severity = unquote(value).to_lowercase(),
            "report" => note.report = unquote(value),
            "report_link" => note.report_link = web_link(&unquote(value)),
            "reported" => note.reported = day(&unquote(value)),
            "bounty" => note.bounty = one_line(&unquote(value), 40),
            "remind" => note.remind = day(&unquote(value)),
            "created" => note.created = unquote(value),
            "updated" => note.updated = unquote(value),
            _ => note.extra.push(line.to_string()),
        }
    }
    note.kind = allowed(&note.kind, &KINDS);
    note.status = allowed(&note.status, &STATUSES);
    note.plan = allowed(&note.plan, &PLANS);
    note.severity = allowed(&note.severity, &SEVERITIES);
    note.report = allowed(&note.report, &REPORTS);
    note.body = body.strip_prefix('\n').unwrap_or(body).to_string();
    note
}

fn render(note: &Note) -> String {
    let quoted = |s: &str| serde_json::to_string(s).unwrap_or_default();
    let mut out = format!(
        "---\ntitle: {}\nkind: {}\nstatus: {}\nauthor: {}\n",
        quoted(&note.title),
        note.kind,
        note.status,
        quoted(&note.author)
    );
    if note.pending {
        out.push_str("pending: true\n");
    }
    if !note.changed_by.is_empty() {
        out.push_str(&format!("changed_by: {}\n", quoted(&note.changed_by)));
    }
    if note.pinned {
        out.push_str("pinned: true\n");
    }
    if note.plan != "none" {
        out.push_str(&format!("plan: {}\n", note.plan));
    }
    if !note.due.is_empty() {
        out.push_str(&format!("due: {}\n", note.due));
    }
    if !note.weakness.is_empty() {
        out.push_str(&format!("weakness: {}\n", quoted(&note.weakness)));
    }
    for (key, value) in [
        ("severity", &note.severity),
        ("report", &note.report),
        ("reported", &note.reported),
        ("remind", &note.remind),
    ] {
        if !value.is_empty() {
            out.push_str(&format!("{key}: {value}\n"));
        }
    }
    for (key, value) in [("report_link", &note.report_link), ("bounty", &note.bounty)] {
        if !value.is_empty() {
            out.push_str(&format!("{key}: {}\n", quoted(value)));
        }
    }
    out.push_str(&format!(
        "created: {}\nupdated: {}\n",
        quoted(&note.created),
        quoted(&note.updated)
    ));
    for line in &note.extra {
        out.push_str(line);
        out.push('\n');
    }
    out.push_str("---\n\n");
    out.push_str(note.body.trim_end());
    out.push('\n');
    out
}

/// Writes next to the target and renames, so a crash never leaves half a note.
fn write_atomic(path: &Path, content: impl AsRef<[u8]>) -> Result<()> {
    static SEQ: AtomicU32 = AtomicU32::new(0);
    let dir = path.parent().ok_or("No parent folder")?;
    let tmp = dir.join(format!(
        ".tmp-{}-{}",
        std::process::id(),
        SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    let written = fs::File::create(&tmp).and_then(|mut f| {
        f.write_all(content.as_ref())?;
        f.sync_all()
    });
    written.and_then(|_| fs::rename(&tmp, path)).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        io(e)
    })
}

/// The file ending for a picture, found by its first bytes. Its name could lie.
fn image_ending(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [0x89, b'P', b'N', b'G', ..] => Some(".png"),
        [0xff, 0xd8, 0xff, ..] => Some(".jpg"),
        [b'G', b'I', b'F', b'8', ..] => Some(".gif"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => Some(".webp"),
        _ => None,
    }
}

fn read_note(path: &Path, project: &str, id: &str) -> Result<Note> {
    let info = fs::symlink_metadata(path).map_err(|_| format!("No note called {id}"))?;
    if !info.is_file() {
        return Err(format!("No note called {id}"));
    }
    let raw = String::from_utf8_lossy(&fs::read(path).map_err(io)?).into_owned();
    let stamp = info
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .unwrap_or_default();
    let mut note = parse(&raw);
    note.project = project.to_string();
    note.id = id.to_string();
    note.rev = format!("{}-{}", stamp.as_nanos(), info.len());
    if note.title.is_empty() {
        note.title = if note.created.is_empty() {
            id.to_string()
        } else {
            first_line(&note.body)
        };
    }
    if note.updated.is_empty() {
        note.updated = chrono::DateTime::<Local>::from(UNIX_EPOCH + stamp)
            .format("%Y-%m-%dT%H:%M:%S%:z")
            .to_string();
    }
    if note.created.is_empty() {
        note.created = note.updated.clone();
    }
    Ok(note)
}

/// Finds a free name by adding a number.
fn free_path(dir: &Path, name: &str, ending: &str) -> PathBuf {
    let mut path = dir.join(format!("{name}{ending}"));
    let mut n = 2;
    while path.exists() {
        path = dir.join(format!("{name}-{n}{ending}"));
        n += 1;
    }
    path
}

fn file_name(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}

impl Vault {
    pub fn new(root: PathBuf) -> Result<Self> {
        fs::create_dir_all(&root).map_err(io)?;
        Ok(Self { root })
    }

    /// NOTED_DIR overrides the default Documents/Noted.
    pub fn open_default() -> Result<Self> {
        let root = match std::env::var_os("NOTED_DIR") {
            Some(dir) => PathBuf::from(dir),
            None => dirs::document_dir()
                .or_else(dirs::home_dir)
                .ok_or("No documents folder found")?
                .join("Noted"),
        };
        Self::new(root)
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn project_dir(&self, project: &str) -> Result<PathBuf> {
        let dir = self.root.join(safe_name(project)?);
        let kind =
            fs::symlink_metadata(&dir).map_err(|_| format!("No project called {project}"))?;
        if !kind.is_dir() {
            return Err(format!("No project called {project}"));
        }
        Ok(dir)
    }

    fn note_path(&self, project: &str, id: &str) -> Result<PathBuf> {
        Ok(self
            .project_dir(project)?
            .join(format!("{}.md", safe_name(id)?)))
    }

    fn meta(&self, project: &str) -> Result<Meta> {
        let path = self.project_dir(project)?.join("project.json");
        let mut meta: Meta = match fs::read_to_string(path) {
            Ok(text) => serde_json::from_str(&text)
                .map_err(|e| format!("project.json in {project} is damaged: {e}"))?,
            Err(_) => Meta::default(),
        };
        if meta.name.is_empty() {
            meta.name = project.to_string();
        }
        Ok(meta)
    }

    fn write_meta(&self, project: &str, meta: &Meta) -> Result<()> {
        let text = serde_json::to_string_pretty(meta).map_err(|e| e.to_string())?;
        write_atomic(&self.project_dir(project)?.join("project.json"), text)
    }

    /// A project with damaged settings stays private.
    pub fn access(&self, project: &str) -> Access {
        self.meta(project)
            .map(|meta| meta.access())
            .unwrap_or(Access::Private)
    }

    pub fn projects(&self) -> Result<Vec<Project>> {
        let mut out = Vec::new();
        for entry in fs::read_dir(&self.root).map_err(io)?.flatten() {
            let id = entry.file_name().to_string_lossy().into_owned();
            if !entry.file_type().is_ok_and(|t| t.is_dir()) || safe_name(&id).is_err() {
                continue;
            }
            // A damaged settings file must not hide the project or share it.
            let meta = self.meta(&id).unwrap_or_else(|_| Meta {
                name: id.clone(),
                ..Default::default()
            });
            let notes = self.notes(&id)?;
            out.push(Project {
                access: meta.access(),
                name: meta.name,
                color: allowed(&meta.color, &COLORS),
                notes: notes.len(),
                pending: notes.iter().filter(|n| n.pending).count(),
                changed: notes.iter().filter(|n| !n.changed_by.is_empty()).count(),
                updated: notes
                    .iter()
                    .map(|n| n.updated.clone())
                    .max()
                    .unwrap_or(meta.created),
                id,
            });
        }
        out.sort_by(|a, b| b.updated.cmp(&a.updated).then(a.name.cmp(&b.name)));
        Ok(out)
    }

    /// The sections of the sidebar, from top to bottom.
    pub fn sections(&self) -> Result<Vec<Section>> {
        match fs::read_to_string(self.root.join(SECTIONS)) {
            Ok(text) => {
                serde_json::from_str(&text).map_err(|e| format!("{SECTIONS} is damaged: {e}"))
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
            Err(e) => Err(io(e)),
        }
    }

    pub fn save_sections(&self, mut sections: Vec<Section>) -> Result<()> {
        // a damaged file may still be worth repairing by hand
        self.sections()?;
        for section in &mut sections {
            section.name = section.name.trim().chars().take(80).collect();
            if section.name.is_empty() {
                return Err("Give the section a name.".into());
            }
        }
        let text = serde_json::to_string_pretty(&sections).map_err(|e| e.to_string())?;
        write_atomic(&self.root.join(SECTIONS), text)
    }

    pub fn create_project(&self, name: &str) -> Result<Project> {
        let name = name.trim();
        let base = slug(name);
        safe_name(&base)
            .map_err(|_| "Give the project a name with letters or numbers.".to_string())?;
        for n in 1..1000 {
            let id = if n == 1 {
                base.clone()
            } else {
                format!("{base}-{n}")
            };
            // notes in the trash return to the project with their id, so it must not be another one
            let trash = self.trash_dir();
            if trash.join(&id).exists() || trash.join(TRASHED_PROJECTS).join(&id).exists() {
                continue;
            }
            match fs::create_dir(self.root.join(&id)) {
                Ok(()) => {
                    let meta = Meta {
                        name: name.chars().take(80).collect(),
                        created: now(),
                        ..Default::default()
                    };
                    self.write_meta(&id, &meta)?;
                    return Ok(Project {
                        id,
                        name: meta.name,
                        access: Access::Private,
                        color: String::new(),
                        notes: 0,
                        pending: 0,
                        changed: 0,
                        updated: meta.created,
                    });
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(e) => return Err(io(e)),
            }
        }
        Err("Too many projects with this name.".into())
    }

    pub fn set_access(&self, project: &str, access: Access) -> Result<()> {
        let mut meta = self.meta(project)?;
        meta.shared = access != Access::Private;
        meta.editable = access == Access::Edit;
        self.write_meta(project, &meta)?;
        if access == Access::Private {
            self.remove_handoff_of(project)?;
        }
        Ok(())
    }

    pub fn set_color(&self, project: &str, color: &str) -> Result<()> {
        let mut meta = self.meta(project)?;
        meta.color = allowed(color, &COLORS);
        self.write_meta(project, &meta)
    }

    pub fn rename_project(&self, project: &str, name: &str) -> Result<()> {
        let name = name.trim();
        if name.is_empty() {
            return Err("Give the project a name.".into());
        }
        let mut meta = self.meta(project)?;
        meta.name = name.chars().take(80).collect();
        self.write_meta(project, &meta)
    }

    pub fn note(&self, project: &str, id: &str) -> Result<Note> {
        read_note(&self.note_path(project, id)?, project, id)
    }

    /// Oldest first, like a log.
    pub fn notes(&self, project: &str) -> Result<Vec<Note>> {
        let mut out = Vec::new();
        for entry in fs::read_dir(self.project_dir(project)?)
            .map_err(io)?
            .flatten()
        {
            let name = entry.file_name().to_string_lossy().into_owned();
            let Some(id) = name.strip_suffix(".md") else {
                continue;
            };
            // A file can disappear or be locked while another app saves it.
            if let Ok(note) = self.note(project, id) {
                out.push(note);
            }
        }
        out.sort_by(|a, b| a.created.cmp(&b.created).then(a.id.cmp(&b.id)));
        Ok(out)
    }

    /// Creates a note when `id` is empty, otherwise updates it. `rev` must match the file.
    pub fn save(&self, mut note: Note) -> Result<Note> {
        note.changed_by = if note.id.is_empty() {
            String::new()
        } else {
            self.note(&note.project, &note.id)?.changed_by
        };
        self.store(note)
    }

    fn history_path(&self, project: &str, id: &str) -> Result<PathBuf> {
        Ok(self
            .root
            .join(HISTORY)
            .join(safe_name(project)?)
            .join(format!("{}.md", safe_name(id)?)))
    }

    /// Saves a change by an assistant. The text from before its first change is kept,
    /// until the person has looked at it.
    pub fn save_as(&self, who: &str, mut note: Note) -> Result<Note> {
        let current = self.note(&note.project, &note.id)?;
        let earlier = self.history_path(&note.project, &note.id)?;
        if current.changed_by.is_empty() || !earlier.exists() {
            fs::create_dir_all(earlier.parent().ok_or("No parent folder")?).map_err(io)?;
            write_atomic(&earlier, render(&current))?;
        }
        note.changed_by = who.to_string();
        self.store(note)
    }

    /// The note from before an assistant changed it.
    pub fn earlier(&self, project: &str, id: &str) -> Result<Note> {
        read_note(&self.history_path(project, id)?, project, id)
            .map_err(|_| "The earlier version is missing.".into())
    }

    /// Accepts what an assistant changed.
    pub fn keep_changes(&self, project: &str, id: &str) -> Result<Note> {
        let mut note = self.note(project, id)?;
        note.changed_by = String::new();
        let note = self.store(note)?;
        let _ = fs::remove_file(self.history_path(project, id)?);
        Ok(note)
    }

    /// Goes back to the earlier version. The changed one goes to the trash as a copy.
    pub fn undo_changes(&self, project: &str, id: &str) -> Result<Note> {
        let mut earlier = self.earlier(project, id)?;
        let dir = self.trash_dir().join(project);
        fs::create_dir_all(&dir).map_err(io)?;
        let mut changed = self.note(project, id)?;
        earlier.rev = changed.rev.clone();
        changed.changed_by = String::new();
        write_atomic(&free_path(&dir, id, ".md"), render(&changed))?;
        earlier.changed_by = String::new();
        let note = self.store(earlier)?;
        let _ = fs::remove_file(self.history_path(project, id)?);
        Ok(note)
    }

    fn store(&self, mut note: Note) -> Result<Note> {
        if note.body.trim().is_empty() && note.title.trim().is_empty() {
            return Err("Write something first.".into());
        }
        note.title = if note.title.trim().is_empty() {
            first_line(&note.body)
        } else {
            one_line(&note.title, 160)
        };
        note.kind = allowed(&note.kind, &KINDS);
        note.status = allowed(&note.status, &STATUSES);
        note.plan = allowed(&note.plan, &PLANS);
        note.due = day(&note.due);
        note.weakness = one_line(&note.weakness, 40);
        note.severity = allowed(&note.severity.to_lowercase(), &SEVERITIES);
        note.report = allowed(&note.report, &REPORTS);
        note.report_link = web_link(&note.report_link);
        note.reported = day(&note.reported);
        note.bounty = one_line(&note.bounty, 40);
        note.remind = day(&note.remind);
        note.updated = now();
        if note.author.is_empty() {
            note.author = "me".into();
        }
        if note.id.is_empty() {
            static SEQ: AtomicU32 = AtomicU32::new(0);
            note.created = note.updated.clone();
            let name = slug(&note.title);
            let stamp = Local::now().format("%Y%m%d-%H%M%S%3f");
            note.id = format!(
                "{stamp}-{}{}-{}",
                std::process::id() % 1000,
                SEQ.fetch_add(1, Ordering::Relaxed),
                if name.is_empty() { "note" } else { &name }
            );
        } else {
            let current = self.note(&note.project, &note.id)?;
            if current.rev != note.rev {
                return Err("conflict".into());
            }
            note.created = current.created;
            note.author = current.author;
            note.extra = current.extra;
        }
        write_atomic(&self.note_path(&note.project, &note.id)?, &render(&note))?;
        self.note(&note.project, &note.id)
    }

    /// Changes [[old title]] in the other notes after a note got a new title.
    pub fn rename_links(&self, project: &str, id: &str, old: &str) -> Result<()> {
        let title = self.note(project, id)?.title;
        let old = link_key(old);
        if old.is_empty() || old == link_key(&title) || link_key(&title).is_empty() {
            return Ok(());
        }
        let notes = self.notes(project)?;
        // the links may belong to another note with the old title
        if notes
            .iter()
            .any(|n| n.id != id && link_key(&n.title) == old)
        {
            return Ok(());
        }
        let links = Regex::new(r"\[\[([^\[\]|\n]+)\]\]").map_err(|e| e.to_string())?;
        for mut note in notes.into_iter().filter(|n| n.id != id) {
            let body = links.replace_all(&note.body, |found: &Captures| {
                if link_key(&found[1]) == old {
                    format!("[[{}]]", link_name(&title))
                } else {
                    found[0].to_string()
                }
            });
            if body != note.body {
                note.body = body.into_owned();
                write_atomic(&self.note_path(project, &note.id)?, render(&note))?;
            }
        }
        Ok(())
    }

    /// Moves a note to another project and returns it with its new id.
    pub fn move_note(&self, project: &str, id: &str, to: &str) -> Result<Note> {
        let from = self.note_path(project, id)?;
        if project == to {
            return self.note(project, id);
        }
        let target = free_path(&self.project_dir(to)?, id, ".md");
        fs::rename(from, &target).map_err(io)?;
        let new_id = file_name(&target).trim_end_matches(".md").to_string();
        let earlier = self.history_path(project, id)?;
        if earlier.exists() {
            let moved = self.history_path(to, &new_id)?;
            fs::create_dir_all(moved.parent().ok_or("No parent folder")?).map_err(io)?;
            fs::rename(earlier, moved).map_err(io)?;
        }
        self.note(to, &new_id)
    }

    fn trash_dir(&self) -> PathBuf {
        self.root.join(".trash")
    }

    /// Moves the note to the vault's .trash folder. The key brings it back.
    pub fn trash(&self, project: &str, id: &str) -> Result<String> {
        let from = self.note_path(project, id)?;
        let dir = self.trash_dir().join(project);
        fs::create_dir_all(&dir).map_err(io)?;
        let to = free_path(&dir, id, ".md");
        fs::rename(from, &to).map_err(io)?;
        Ok(format!("{project}/{}", file_name(&to)))
    }

    pub fn trash_project(&self, project: &str) -> Result<String> {
        let from = self.project_dir(project)?;
        let dir = self.trash_dir().join(TRASHED_PROJECTS);
        fs::create_dir_all(&dir).map_err(io)?;
        let to = free_path(&dir, project, "");
        fs::rename(from, &to).map_err(io)?;
        self.remove_handoff_of(project)?;
        Ok(format!("{TRASHED_PROJECTS}/{}", file_name(&to)))
    }

    pub fn trashed(&self) -> Result<Vec<Trashed>> {
        let mut out = Vec::new();
        let Ok(folders) = fs::read_dir(self.trash_dir()) else {
            return Ok(out);
        };
        for folder in folders.flatten() {
            let project = file_name(&folder.path());
            let is_project = project == TRASHED_PROJECTS;
            for entry in fs::read_dir(folder.path()).into_iter().flatten().flatten() {
                let name = file_name(&entry.path());
                let title = if is_project {
                    fs::read_to_string(entry.path().join("project.json"))
                        .ok()
                        .and_then(|text| serde_json::from_str::<Meta>(&text).ok())
                        .map(|meta| meta.name)
                        .unwrap_or_else(|| name.clone())
                } else {
                    let Some(id) = name.strip_suffix(".md") else {
                        continue;
                    };
                    match read_note(&entry.path(), &project, id) {
                        Ok(note) => note.title,
                        Err(_) => continue,
                    }
                };
                out.push(Trashed {
                    key: format!("{project}/{name}"),
                    title,
                    project: if is_project { name } else { project.clone() },
                    is_project,
                });
            }
        }
        out.sort_by(|a, b| b.is_project.cmp(&a.is_project).then(b.key.cmp(&a.key)));
        Ok(out)
    }

    pub fn restore(&self, key: &str) -> Result<()> {
        let (folder, name) = key.split_once('/').ok_or("Not in the trash.")?;
        let from = if folder == TRASHED_PROJECTS {
            self.trash_dir().join(folder)
        } else {
            self.trash_dir().join(safe_name(folder)?)
        }
        .join(safe_name(name)?);
        let to = if folder == TRASHED_PROJECTS {
            free_path(&self.root, name, "")
        } else {
            let id = name.strip_suffix(".md").ok_or("Not in the trash.")?;
            // the project may be gone by now
            let dir = self.root.join(folder);
            fs::create_dir_all(&dir).map_err(io)?;
            free_path(&dir, id, ".md")
        };
        fs::rename(from, to).map_err(io)
    }

    /// Deletes everything in the trash for good, and pictures that no note shows any more.
    pub fn empty_trash(&self) -> Result<()> {
        match fs::remove_dir_all(self.trash_dir()) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(io(e)),
            _ => {}
        }
        self.remove_old_history()?;
        self.remove_unused_pictures(Duration::from_secs(24 * 60 * 60))
    }

    /// Earlier versions go for good together with their note.
    fn remove_old_history(&self) -> Result<()> {
        for folder in fs::read_dir(self.root.join(HISTORY))
            .into_iter()
            .flatten()
            .flatten()
        {
            let project = file_name(&folder.path());
            for file in fs::read_dir(folder.path()).map_err(io)?.flatten() {
                if !self
                    .root
                    .join(&project)
                    .join(file_name(&file.path()))
                    .exists()
                {
                    fs::remove_file(file.path()).map_err(io)?;
                }
            }
        }
        Ok(())
    }

    /// Pictures stay a while, because a note that is being edited may not be saved yet.
    fn remove_unused_pictures(&self, older_than: Duration) -> Result<()> {
        let folders = [SKETCHES, IMAGES];
        let files: Vec<_> = folders
            .iter()
            .filter_map(|folder| fs::read_dir(self.root.join(folder)).ok())
            .flat_map(|files| files.flatten())
            .collect();
        if files.is_empty() {
            return Ok(());
        }
        let mut text = String::new();
        let earlier = fs::read_dir(self.root.join(HISTORY)).into_iter().flatten();
        for folder in fs::read_dir(&self.root)
            .map_err(io)?
            .chain(earlier)
            .flatten()
        {
            if !folder.path().is_dir() || folders.contains(&file_name(&folder.path()).as_str()) {
                continue;
            }
            for note in fs::read_dir(folder.path()).map_err(io)?.flatten() {
                if note.path().extension().is_some_and(|ending| ending == "md") {
                    // when a note cannot be read, no picture may go
                    text.push_str(&String::from_utf8_lossy(
                        &fs::read(note.path()).map_err(io)?,
                    ));
                }
            }
        }
        for file in files {
            let age = file
                .metadata()
                .and_then(|info| info.modified())
                .ok()
                .and_then(|time| time.elapsed().ok())
                .unwrap_or_default();
            if age >= older_than && !text.contains(&file_name(&file.path())) {
                fs::remove_file(file.path()).map_err(io)?;
            }
        }
        Ok(())
    }

    /// Every version gets its own file, so copies of a note never change each other.
    pub fn save_sketch(&self, svg: &str) -> Result<String> {
        if !svg.starts_with("<svg") || svg.len() > 4_000_000 {
            return Err("This sketch cannot be saved.".into());
        }
        let dir = self.root.join(SKETCHES);
        fs::create_dir_all(&dir).map_err(io)?;
        let stamp = Local::now().format("%Y%m%d-%H%M%S%3f").to_string();
        let path = free_path(&dir, &stamp, ".svg");
        write_atomic(&path, svg)?;
        Ok(file_name(&path).trim_end_matches(".svg").to_string())
    }

    pub fn sketch(&self, id: &str) -> Result<String> {
        let path = self
            .root
            .join(SKETCHES)
            .join(format!("{}.svg", safe_name(id)?));
        fs::read_to_string(path).map_err(|_| "This sketch is missing.".into())
    }

    /// Returns the file name of the saved picture.
    pub fn save_image(&self, bytes: &[u8]) -> Result<String> {
        let ending =
            image_ending(bytes).ok_or("Only PNG, JPEG, GIF and WebP pictures can be added.")?;
        if bytes.len() > MAX_IMAGE {
            return Err("This picture is larger than 25 MB.".into());
        }
        let dir = self.root.join(IMAGES);
        fs::create_dir_all(&dir).map_err(io)?;
        static SEQ: AtomicU32 = AtomicU32::new(0);
        let name = format!(
            "{}-{}",
            Local::now().format("%Y%m%d-%H%M%S%3f"),
            SEQ.fetch_add(1, Ordering::Relaxed)
        );
        let path = free_path(&dir, &name, ending);
        write_atomic(&path, bytes)?;
        Ok(file_name(&path))
    }

    pub fn image(&self, name: &str) -> Result<Vec<u8>> {
        let bytes = fs::read(self.root.join(IMAGES).join(safe_name(name)?))
            .map_err(|_| "This picture is missing.")?;
        image_ending(&bytes).ok_or("This file is not a picture.")?;
        Ok(bytes)
    }

    fn template_path(&self, name: &str) -> Result<PathBuf> {
        Ok(self
            .root
            .join(TEMPLATES)
            .join(format!("{}.md", safe_name(name)?)))
    }

    /// Templates the person saved, by name.
    pub fn templates(&self) -> Result<Vec<Template>> {
        let mut out = Vec::new();
        let Ok(files) = fs::read_dir(self.root.join(TEMPLATES)) else {
            return Ok(out);
        };
        for file in files.flatten() {
            let name = file_name(&file.path());
            if let (Some(name), Ok(body)) =
                (name.strip_suffix(".md"), fs::read_to_string(file.path()))
            {
                out.push(Template {
                    name: name.to_string(),
                    body: body.replace("\r\n", "\n"),
                });
            }
        }
        out.sort_by_key(|template| template.name.to_lowercase());
        Ok(out)
    }

    /// Saves a template, or replaces the one with the same name. Returns the name it got.
    pub fn save_template(&self, name: &str, body: &str) -> Result<String> {
        let letters: String = name
            .chars()
            .map(|c| {
                if c.is_control() || r#"/\:*?"<>|"#.contains(c) {
                    ' '
                } else {
                    c
                }
            })
            .collect();
        let short: String = letters
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(60)
            .collect();
        let name = short.trim_matches(['.', ' ']);
        if body.trim().is_empty() {
            return Err("Write something first.".into());
        }
        let path = self
            .template_path(name)
            .map_err(|_| "Give the note a title first.")?;
        fs::create_dir_all(self.root.join(TEMPLATES)).map_err(io)?;
        write_atomic(&path, format!("{}\n", body.trim_end()))?;
        Ok(name.to_string())
    }

    pub fn delete_template(&self, name: &str) -> Result<()> {
        fs::remove_file(self.template_path(name)?).map_err(io)
    }

    /// Writes a report and its pictures into a new folder in `dir`. Returns the folder's name.
    pub fn export_report(&self, dir: &Path, text: &str) -> Result<String> {
        let title = slug(&first_line(text));
        let folder = free_path(dir, if title.is_empty() { "report" } else { &title }, "");
        fs::create_dir_all(&folder).map_err(io)?;
        let link = regex::Regex::new(r"\(\.\./(\.images|\.sketches)/([\w.-]+)\)")
            .map_err(|e| e.to_string())?;
        for found in link.captures_iter(text) {
            if safe_name(&found[2]).is_ok() {
                // a missing picture should not stop the report
                let _ = fs::copy(
                    self.root.join(&found[1]).join(&found[2]),
                    folder.join(&found[2]),
                );
            }
        }
        write_atomic(&folder.join("report.md"), &*link.replace_all(text, "($2)"))?;
        Ok(file_name(&folder))
    }

    pub fn search(
        &self,
        query: &str,
        project: Option<&str>,
        shared_only: bool,
    ) -> Result<Vec<Note>> {
        let terms: Vec<String> = query.split_whitespace().map(str::to_lowercase).collect();
        if terms.is_empty() {
            return Ok(Vec::new());
        }
        let mut out = Vec::new();
        for p in self.projects()? {
            if project.is_some_and(|id| id != p.id) || (shared_only && p.access == Access::Private)
            {
                continue;
            }
            for note in self.notes(&p.id)? {
                let text = format!("{}\n{}", note.title, note.body).to_lowercase();
                if terms.iter().all(|t| text.contains(t)) {
                    out.push(note);
                }
            }
        }
        out.sort_by(|a, b| b.updated.cmp(&a.updated));
        out.truncate(50);
        Ok(out)
    }

    pub fn brief(&self, project: &str) -> Result<Brief> {
        let mut notes: Vec<Note> = self
            .notes(project)?
            .into_iter()
            .filter(|n| !n.pending)
            .collect();
        notes.sort_by(|a, b| b.updated.cmp(&a.updated));
        let with = |status: &str| {
            notes
                .iter()
                .filter(|n| n.status == status)
                .cloned()
                .collect::<Vec<_>>()
        };
        Ok(Brief {
            next: with("next"),
            worked: with("worked"),
            dead_ends: with("dead-end"),
            last: notes.iter().take(3).cloned().collect(),
        })
    }

    /// Keeps the text for connected AIs. Nothing is kept for a private project.
    /// The first line of the file says which project it is from.
    pub fn write_handoff(&self, project: &str, text: &str) -> Result<()> {
        self.project_dir(project)?;
        if self.access(project) == Access::Private {
            return self.remove_handoff();
        }
        write_atomic(&self.root.join(HANDOFF), format!("{project}\n{text}"))
    }

    fn read_handoff(&self) -> Option<(String, String)> {
        let file = fs::read_to_string(self.root.join(HANDOFF)).ok()?;
        let (project, text) = file.split_once('\n')?;
        Some((project.to_string(), text.to_string()))
    }

    /// What the user sent last, while its project is still shared. Files from
    /// older versions do not name their project, so they are never shown.
    pub fn handoff(&self) -> Option<String> {
        let (project, text) = self.read_handoff()?;
        (self.access(&project) != Access::Private).then_some(text)
    }

    fn remove_handoff(&self) -> Result<()> {
        match fs::remove_file(self.root.join(HANDOFF)) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(io(e)),
            _ => Ok(()),
        }
    }

    fn remove_handoff_of(&self, project: &str) -> Result<()> {
        match self.read_handoff() {
            Some((from, _)) if from == project => self.remove_handoff(),
            _ => Ok(()),
        }
    }
}

/// Markdown for one note, as an assistant should read it. Not masked.
pub fn as_context(note: &Note) -> String {
    let mut facts = vec![
        format!("type: {}", note.kind),
        format!("written by: {}", note.author),
        format!("updated: {}", note.updated),
    ];
    if note.status != "none" {
        facts.insert(0, format!("status: {}", note.status));
    }
    if note.plan != "none" && !note.plan.is_empty() {
        facts.push(format!("plan: {}", note.plan));
    }
    if !note.due.is_empty() {
        facts.push(format!("due: {}", note.due));
    }
    if !note.weakness.is_empty() || !note.severity.is_empty() || !note.report.is_empty() {
        let report = match note.report.as_str() {
            "" => "not reported",
            report => report,
        };
        for (name, value) in [
            ("vulnerability", note.weakness.as_str()),
            ("severity", &note.severity),
            ("report", report),
            ("report link", &note.report_link),
            ("reported on", &note.reported),
            ("bounty", &note.bounty),
            ("ask again on", &note.remind),
        ] {
            if !value.is_empty() {
                facts.push(format!("{name}: {value}"));
            }
        }
    }
    if note.pending {
        facts.push("not reviewed by the user".into());
    }
    format!(
        "## {}\n({})\n\n{}\n",
        note.title,
        facts.join(", "),
        note.body.trim()
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vault() -> (tempfile::TempDir, Vault) {
        let dir = tempfile::tempdir().unwrap();
        let vault = Vault::new(dir.path().join("v")).unwrap();
        (dir, vault)
    }

    #[test]
    fn a_new_project_never_gets_the_trash_of_another() {
        let (_d, v) = vault();
        v.create_project("Acme").unwrap();
        let note = v.save(draft("acme", "private text")).unwrap();
        let key = v.trash("acme", &note.id).unwrap();
        v.trash_project("acme").unwrap();
        let new = v.create_project("Acme").unwrap();
        assert_eq!(new.id, "acme-2");
        v.set_access(&new.id, Access::Edit).unwrap();
        v.restore(&key).unwrap();
        assert!(v.notes(&new.id).unwrap().is_empty());
        assert_eq!(v.notes("acme").unwrap().len(), 1);
        assert!(v.access("acme") == Access::Private);
    }

    fn draft(project: &str, body: &str) -> Note {
        Note {
            project: project.into(),
            body: body.into(),
            ..Default::default()
        }
    }

    /// Adds a note to a project called Work.
    fn add(vault: &Vault, body: &str) -> Note {
        if vault.projects().unwrap().is_empty() {
            vault.create_project("Work").unwrap();
        }
        vault.save(draft("work", body)).unwrap()
    }

    #[test]
    fn round_trips_a_note() {
        let (_d, v) = vault();
        let p = v.create_project("Döner & Co: test").unwrap();
        let body = "```http\nPOST /x HTTP/1.1\n\n---\n\n{\"a\":1}\n```\n\n---\nend";
        let mut n = draft(&p.id, body);
        n.title = "A \"quoted\": title".into();
        n.status = "dead-end".into();
        let saved = v.save(n).unwrap();
        let read = v.note(&p.id, &saved.id).unwrap();
        assert_eq!(read.body.trim_end(), body);
        assert_eq!(read.title, "A \"quoted\": title");
        assert_eq!(read.status, "dead-end");
        assert_eq!(read.author, "me");
    }

    #[test]
    fn refuses_to_overwrite_newer_text() {
        let (_d, v) = vault();
        let p = v.create_project("p").unwrap();
        let first = v.save(draft(&p.id, "one")).unwrap();
        let mut a = first.clone();
        a.body = "one, changed".into();
        v.save(a).unwrap();
        let mut b = first;
        b.body = "stale".into();
        assert_eq!(v.save(b).unwrap_err(), "conflict");
    }

    #[test]
    fn keeps_frontmatter_from_other_apps() {
        let (_d, v) = vault();
        let p = v.create_project("p").unwrap();
        let path = v.project_dir(&p.id).unwrap().join("From Obsidian.md");
        fs::write(
            &path,
            "---\r\ntags:\r\n  - web\r\nstatus: next\r\n---\r\nHello",
        )
        .unwrap();
        let mut n = v.note(&p.id, "From Obsidian").unwrap();
        assert_eq!(
            (n.title.as_str(), n.status.as_str(), n.body.as_str()),
            ("From Obsidian", "next", "Hello")
        );
        n.body = "Changed".into();
        v.save(n).unwrap();
        let raw = fs::read_to_string(path).unwrap();
        assert!(
            raw.contains("tags:\n  - web\n") && raw.contains("Changed"),
            "{raw}"
        );
    }

    #[test]
    fn names_cannot_leave_the_vault() {
        let (_d, v) = vault();
        v.create_project("p").unwrap();
        for bad in [
            "..", "../x", "a/b", "a\\b", "C:", ".trash", "nul", "com1.x", "x.", "",
        ] {
            assert!(v.project_dir(bad).is_err(), "{bad}");
            assert!(v.note("p", bad).is_err(), "{bad}");
            assert!(v.trash("p", bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn brief_groups_by_status_and_skips_pending() {
        let (_d, v) = vault();
        let p = v.create_project("p").unwrap();
        for (body, status, pending) in [
            ("a", "next", false),
            ("b", "dead-end", false),
            ("c", "worked", false),
            ("d", "next", true),
        ] {
            v.save(Note {
                status: status.into(),
                pending,
                ..draft(&p.id, body)
            })
            .unwrap();
        }
        let b = v.brief(&p.id).unwrap();
        assert_eq!(
            (
                b.next.len(),
                b.dead_ends.len(),
                b.worked.len(),
                b.last.len()
            ),
            (1, 1, 1, 3)
        );
    }

    #[test]
    fn trash_keeps_the_file() {
        let (_d, v) = vault();
        let p = v.create_project("p").unwrap();
        let n = v.save(draft(&p.id, "bye")).unwrap();
        v.trash(&p.id, &n.id).unwrap();
        assert!(v.notes(&p.id).unwrap().is_empty());
        assert!(v
            .root()
            .join(".trash/p")
            .join(format!("{}.md", n.id))
            .exists());
        assert_eq!(v.projects().unwrap().len(), 1);
    }

    #[test]
    fn search_needs_every_word_and_respects_sharing() {
        let (_d, v) = vault();
        let p = v.create_project("p").unwrap();
        v.save(draft(&p.id, "Team invite is broken")).unwrap();
        assert_eq!(v.search("INVITE team", None, false).unwrap().len(), 1);
        assert!(v.search("invite missing", None, false).unwrap().is_empty());
        assert!(v.search("invite", None, true).unwrap().is_empty());
        v.set_access(&p.id, Access::Read).unwrap();
        assert_eq!(v.search("invite", None, true).unwrap().len(), 1);
    }

    #[test]
    fn pinned_notes_stay_pinned() {
        let (_dir, vault) = vault();
        let mut note = add(&vault, "first");
        note.pinned = true;
        let note = vault.save(note).unwrap();
        assert!(vault.note(&note.project, &note.id).unwrap().pinned);
    }

    #[test]
    fn notes_move_between_projects() {
        let (_dir, vault) = vault();
        let note = add(&vault, "first");
        let other = vault.create_project("Other").unwrap();
        let moved = vault.move_note(&note.project, &note.id, &other.id).unwrap();
        assert_eq!(moved.project, other.id);
        assert!(vault.notes(&note.project).unwrap().is_empty());
        assert!(vault.move_note(&other.id, &moved.id, "../out").is_err());
    }

    #[test]
    fn trash_gives_everything_back() {
        let (_dir, vault) = vault();
        let note = add(&vault, "first");
        let key = vault.trash(&note.project, &note.id).unwrap();
        assert_eq!(vault.trashed().unwrap()[0].title, note.title);
        vault.restore(&key).unwrap();
        assert_eq!(vault.notes(&note.project).unwrap().len(), 1);

        let key = vault.trash_project(&note.project).unwrap();
        assert!(vault.projects().unwrap().is_empty());
        vault.restore(&key).unwrap();
        assert_eq!(vault.notes(&note.project).unwrap().len(), 1);

        assert!(vault.restore("../outside.md").is_err());
        assert!(vault.restore(".projects/../../outside").is_err());
    }

    #[test]
    fn emptying_the_trash_keeps_the_notes() {
        let (_dir, vault) = vault();
        let gone = add(&vault, "first");
        add(&vault, "second");
        vault.trash(&gone.project, &gone.id).unwrap();
        vault.empty_trash().unwrap();
        vault.empty_trash().unwrap();
        assert!(vault.trashed().unwrap().is_empty());
        assert_eq!(vault.notes(&gone.project).unwrap().len(), 1);
    }

    #[test]
    fn findings_are_kept() {
        let (_dir, vault) = vault();
        let mut note = add(&vault, "first");
        note.weakness = "Broken access\ncontrol".into();
        note.report = "reported".into();
        let note = vault.save(note).unwrap();
        let mut note = vault.note(&note.project, &note.id).unwrap();
        assert_eq!(note.weakness, "Broken access control");
        assert!(as_context(&note).contains("report: reported"));

        note.severity = "High".into();
        note.report_link = "https://bugs.test/1".into();
        note.reported = "2026-12-20".into();
        note.bounty = "500 \"euro\"".into();
        note.remind = "soon".into();
        let mut note = vault.save(note).unwrap();
        assert_eq!((note.severity.as_str(), note.remind.as_str()), ("high", ""));
        assert_eq!(note.bounty, "500 \"euro\"");
        assert_eq!(note.reported, "2026-12-20");
        assert_eq!(note.report_link, "https://bugs.test/1");

        note.report_link = "javascript:alert(1)".into();
        let mut note = vault.save(note).unwrap();
        assert_eq!(note.report_link, "");

        note.report = "sold".into();
        assert_eq!(vault.save(note).unwrap().report, "");
    }

    #[test]
    fn links_follow_a_new_title() {
        let (_dir, vault) = vault();
        let mut target = add(&vault, "Login `token` leak");
        let body = "see [[login token leak]] and [[Other]]";
        let other = add(&vault, body);
        target.title = "Token *leak*".into();
        let target = vault.save(target).unwrap();
        vault
            .rename_links("work", &target.id, "Login `token` leak")
            .unwrap();
        let changed = vault.note("work", &other.id).unwrap();
        assert_eq!(changed.body.trim(), "see [[Token leak]] and [[Other]]");
        assert_eq!(changed.updated, other.updated);

        // two notes with one title, so nobody knows which one was meant
        add(&vault, "Double");
        let mut double = add(&vault, "Double");
        let link = add(&vault, "x [[Double]]");
        double.title = "Single".into();
        let double = vault.save(double).unwrap();
        vault.rename_links("work", &double.id, "Double").unwrap();
        assert_eq!(vault.note("work", &link.id).unwrap().body, link.body);
    }

    #[test]
    fn plans_and_due_days_are_kept() {
        let (_dir, vault) = vault();
        let mut note = add(&vault, "first");
        note.plan = "doing".into();
        note.due = "2026-12-31".into();
        let mut note = vault.save(note).unwrap();
        assert_eq!(
            (note.plan.as_str(), note.due.as_str()),
            ("doing", "2026-12-31")
        );
        assert!(as_context(&note).contains("due: 2026-12-31"));

        note.plan = "later".into();
        note.due = "2026-02-31\nstatus: worked".into();
        let note = vault.save(note).unwrap();
        assert_eq!((note.plan.as_str(), note.due.as_str()), ("none", ""));
    }

    #[test]
    fn only_unused_sketches_go() {
        let (_dir, vault) = vault();
        let used = vault.save_sketch("<svg>1</svg>").unwrap();
        let unused = vault.save_sketch("<svg>2</svg>").unwrap();
        add(&vault, &format!("![Sketch](../.sketches/{used}.svg)"));
        vault.empty_trash().unwrap();
        assert!(vault.sketch(&unused).is_ok());
        vault.remove_unused_pictures(Duration::ZERO).unwrap();
        assert_eq!(vault.sketch(&used).unwrap(), "<svg>1</svg>");
        assert!(vault.sketch(&unused).is_err());
        assert!(vault.sketch("../work/project").is_err());
        assert!(vault.save_sketch("<script>").is_err());
    }

    #[test]
    fn changes_by_an_assistant_can_be_kept_or_undone() {
        let (_dir, vault) = vault();
        let change = |note: &Note, body: &str| {
            let current = vault.note(&note.project, &note.id).unwrap();
            let body = body.to_string();
            vault.save_as("Codex", Note { body, ..current }).unwrap()
        };
        let note = add(&vault, "mine");
        change(&note, "first");
        let changed = change(&note, "second");
        assert_eq!(changed.changed_by, "Codex");
        assert_eq!(vault.projects().unwrap()[0].changed, 1);

        // the person keeps writing, and the mark stays
        let body = "second and mine".to_string();
        let typed = vault
            .save(Note {
                body,
                changed_by: String::new(),
                ..changed
            })
            .unwrap();
        assert_eq!(typed.changed_by, "Codex");
        let undone = vault.undo_changes("work", &note.id).unwrap();
        assert_eq!(
            (undone.body.trim(), undone.changed_by.as_str()),
            ("mine", "")
        );
        assert_eq!(vault.trashed().unwrap().len(), 1);
        assert!(vault.earlier("work", &note.id).is_err());

        change(&note, "third");
        let kept = vault.keep_changes("work", &note.id).unwrap();
        assert_eq!((kept.body.trim(), kept.changed_by.as_str()), ("third", ""));

        change(&note, "fourth");
        let other = vault.create_project("Other").unwrap().id;
        let moved = vault.move_note("work", &note.id, &other).unwrap();
        assert_eq!(
            vault.earlier(&other, &moved.id).unwrap().body.trim(),
            "third"
        );
        vault.trash(&other, &moved.id).unwrap();
        vault.empty_trash().unwrap();
        assert!(vault.earlier(&other, &moved.id).is_err());
    }

    #[test]
    fn old_projects_keep_their_sharing() {
        let (_dir, vault) = vault();
        let id = vault.create_project("Work").unwrap().id;
        let file = vault.project_dir(&id).unwrap().join("project.json");
        for (text, access) in [
            (r#"{"name":"Work","shared":true}"#, Access::Read),
            (
                r#"{"name":"Work","shared":false,"editable":true}"#,
                Access::Private,
            ),
            ("{", Access::Private),
        ] {
            fs::write(&file, text).unwrap();
            assert_eq!(vault.access(&id), access, "{text}");
        }
    }

    const PNG: &[u8] = b"\x89PNG\r\n\x1a\npixels";

    #[test]
    fn pictures_are_checked_kept_and_cleaned_up() {
        let (_dir, vault) = vault();
        let used = vault.save_image(PNG).unwrap();
        let unused = vault.save_image(PNG).unwrap();
        assert!(used.ends_with(".png") && used != unused);
        assert_eq!(vault.image(&used).unwrap(), PNG);
        let note = add(&vault, &format!("![Screenshot](../.images/{used})"));
        assert_eq!(note.title, "Untitled");
        vault.remove_unused_pictures(Duration::ZERO).unwrap();
        assert!(vault.image(&used).is_ok() && vault.image(&unused).is_err());

        assert!(vault.save_image(b"<svg onload=alert(1)>").is_err());
        assert!(vault.image("../work/project.json").is_err());
        fs::write(vault.root.join(IMAGES).join("a.png"), "text").unwrap();
        assert!(vault.image("a.png").is_err());
    }

    #[test]
    fn templates_are_saved_replaced_and_deleted() {
        let (_dir, vault) = vault();
        assert!(vault.templates().unwrap().is_empty());
        assert_eq!(
            vault.save_template("Login: a/b", "one").unwrap(),
            "Login a b"
        );
        vault.save_template("Login a b", "two").unwrap();
        let saved = vault.templates().unwrap();
        assert_eq!((saved.len(), saved[0].body.as_str()), (1, "two\n"));
        assert!(vault.save_template("  ", "x").is_err());
        assert!(vault.save_template("Empty", " ").is_err());
        assert!(vault.delete_template("../work/project").is_err());
        vault.delete_template("Login a b").unwrap();
        assert!(vault.templates().unwrap().is_empty());
        assert!(vault.projects().unwrap().is_empty());
    }

    #[test]
    fn sections_keep_their_order() {
        let (_d, v) = vault();
        assert!(v.sections().unwrap().is_empty());
        let section = |id: &str, name: &str| Section {
            id: id.into(),
            name: name.into(),
            projects: vec!["b".into(), "a".into()],
            ..Default::default()
        };
        v.save_sections(vec![section("2", " Work "), section("1", "Home")])
            .unwrap();
        let saved = v.sections().unwrap();
        assert_eq!(saved, vec![section("2", "Work"), section("1", "Home")]);
        assert!(v.save_sections(vec![section("1", " ")]).is_err());
        // it is no project, and a damaged file is not overwritten
        assert!(v.projects().unwrap().iter().all(|p| p.id != SECTIONS));
        fs::write(v.root().join(SECTIONS), "{").unwrap();
        assert!(v.sections().is_err() && v.save_sections(Vec::new()).is_err());
        assert_eq!(fs::read_to_string(v.root().join(SECTIONS)).unwrap(), "{");
    }

    #[test]
    fn colors_stay_with_the_project() {
        let (_dir, vault) = vault();
        let id = vault.create_project("Work").unwrap().id;
        vault.set_color(&id, "teal").unwrap();
        vault.rename_project(&id, "Home").unwrap();
        vault.set_access(&id, Access::Edit).unwrap();
        assert_eq!(vault.projects().unwrap()[0].color, "teal");
        vault.set_color(&id, "url(x)").unwrap();
        assert_eq!(vault.projects().unwrap()[0].color, "");
    }

    #[test]
    fn reports_take_their_pictures_along() {
        let (dir, vault) = vault();
        let image = vault.save_image(PNG).unwrap();
        let text =
            format!("# My bug!\n\n![Screenshot](../.images/{image})\n![Gone](../.images/no.png)");
        let first = vault.export_report(dir.path(), &text).unwrap();
        let second = vault.export_report(dir.path(), &text).unwrap();
        assert_eq!((first.as_str(), second.as_str()), ("my-bug", "my-bug-2"));
        let folder = dir.path().join(first);
        assert_eq!(fs::read(folder.join(&image)).unwrap(), PNG);
        let report = fs::read_to_string(folder.join("report.md")).unwrap();
        assert!(
            report.contains(&format!("![Screenshot]({image})")),
            "{report}"
        );
    }
}
