use notify::{RecursiveMode, Watcher};
use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::UNIX_EPOCH,
};
use tauri::{Manager, State};
type Result<T> = std::result::Result<T, String>;
fn err(e: impl ToString) -> String {
    e.to_string()
}
struct Library {
    dir: PathBuf,
    roots: Mutex<Vec<PathBuf>>,
    watch: Mutex<Option<notify::RecommendedWatcher>>,
    tick: Arc<AtomicU64>,
}
impl Library {
    fn new(dir: PathBuf) -> Self {
        let roots = fs::read(dir.join("projects.json"))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default();
        Self {
            dir,
            roots: Mutex::new(roots),
            watch: Mutex::new(None),
            tick: Arc::default(),
        }
    }
    fn root(&self, path: &Path) -> Result<PathBuf> {
        if !self.roots.lock().unwrap().contains(&path.to_owned())
            || path.canonicalize().map_err(err)? != path
        {
            return Err("Select this project again".into());
        }
        Ok(path.to_owned())
    }
    fn activate(&self, path: PathBuf, register: bool) -> Result<()> {
        if !register {
            self.root(&path)?;
        }
        let assets = match engine(&path)? {
            Engine::Unity => path.join("Assets"),
            _ => path.clone(),
        };
        let tick = self.tick.clone();
        let mut watcher = notify::recommended_watcher(move |_: notify::Result<notify::Event>| {
            tick.fetch_add(1, Ordering::Relaxed);
        })
        .map_err(err)?;
        watcher
            .watch(&assets, RecursiveMode::Recursive)
            .map_err(err)?;
        let mut list = self.roots.lock().unwrap();
        let mut next = list.clone();
        next.retain(|p| p != &path);
        next.insert(0, path);
        self.write("projects.json", &serde_json::to_vec(&next).map_err(err)?)?;
        *list = next;
        *self.watch.lock().unwrap() = Some(watcher);
        Ok(())
    }
    fn write(&self, name: &str, data: &[u8]) -> Result<()> {
        fs::create_dir_all(&self.dir).map_err(err)?;
        let temp = self.dir.join(format!("{name}.tmp"));
        fs::write(&temp, data).map_err(err)?;
        fs::rename(temp, self.dir.join(name)).map_err(err)
    }
}
#[tauri::command]
fn projects(lib: State<Library>) -> Vec<PathBuf> {
    lib.roots.lock().unwrap().clone()
}
#[tauri::command]
async fn select_project(lib: State<'_, Library>, root: Option<PathBuf>) -> Result<Option<PathBuf>> {
    let register = root.is_none();
    let path = if let Some(p) = root {
        p
    } else if let Some(f) = rfd::AsyncFileDialog::new().pick_folder().await {
        f.path().canonicalize().map_err(err)?
    } else {
        return Ok(None);
    };
    lib.activate(path.clone(), register)?;
    Ok(Some(path))
}
#[tauri::command]
fn revision(lib: State<Library>) -> u64 {
    lib.tick.load(Ordering::Relaxed)
}
#[derive(Serialize)]
struct File {
    path: String,
    size: u64,
    modified: u64,
}
fn allowed(path: &str) -> bool {
    (path.starts_with("Assets/") || path == "ProjectSettings/ProjectVersion.txt")
        && path
            .split('/')
            .all(|s| !s.starts_with('.') && !s.is_empty())
}
#[derive(Clone, Copy)]
enum Engine {
    Unity,
    Godot,
    Unreal,
}
fn engine(root: &Path) -> Result<Engine> {
    let mut unreal = false;
    for entry in fs::read_dir(root).map_err(err)? {
        let entry = entry.map_err(err)?;
        if !entry.file_type().map_err(err)?.is_file() {
            continue;
        }
        let name = entry.file_name();
        if name == "project.godot" {
            return Ok(Engine::Godot);
        }
        let name = name.to_string_lossy();
        unreal |= !name.starts_with('.') && name.to_ascii_lowercase().ends_with(".uproject");
    }
    if unreal {
        return Ok(Engine::Unreal);
    }
    let assets = root.join("Assets");
    if assets.is_dir() && assets.canonicalize().map_err(err)? == assets {
        return Ok(Engine::Unity);
    }
    Err("Choose a Unity, Godot or Unreal project root".into())
}
const KNOWLEDGE: &str = ".gameatlas/knowledge.json";
impl Engine {
    fn includes(self, rel: &str, dir: bool) -> bool {
        if (dir && rel == ".gameatlas") || (!dir && rel == KNOWLEDGE) {
            return true;
        }
        if rel.contains('\\') || rel.split('/').any(|s| s.starts_with('.') || s.is_empty()) {
            return false;
        }
        let top = rel.split('/').next().unwrap();
        match self {
            Self::Unity => allowed(rel) || dir && matches!(rel, "Assets" | "ProjectSettings"),
            Self::Unreal => {
                matches!(top, "Content" | "Source")
                    || (!dir && rel == top && rel.to_ascii_lowercase().ends_with(".uproject"))
            }
            Self::Godot => {
                if rel
                    .split('/')
                    .any(|s| matches!(s, "node_modules" | "build" | "dist" | "bin" | "obj"))
                {
                    return false;
                }
                dir || rel == "project.godot"
                    || matches!(
                        rel.rsplit_once('.')
                            .map(|(_, e)| e.to_ascii_lowercase())
                            .as_deref(),
                        Some(
                            "tscn"
                                | "scn"
                                | "tres"
                                | "res"
                                | "gd"
                                | "cs"
                                | "gdshader"
                                | "gdshaderinc"
                                | "png"
                                | "jpg"
                                | "jpeg"
                                | "webp"
                                | "gif"
                                | "bmp"
                                | "avif"
                                | "tga"
                                | "psd"
                                | "tif"
                                | "tiff"
                                | "exr"
                                | "svg"
                                | "wav"
                                | "mp3"
                                | "ogg"
                                | "aiff"
                                | "flac"
                                | "fbx"
                                | "obj"
                                | "blend"
                                | "gltf"
                                | "glb"
                                | "ttf"
                                | "otf"
                                | "gdextension"
                                | "translation"
                        )
                    )
            }
        }
    }
}
fn walk(root: &Path, path: &Path, out: &mut Vec<File>, kind: Engine) -> Result<()> {
    let rel = path
        .strip_prefix(root)
        .map_err(err)?
        .to_string_lossy()
        .to_string();
    let m = fs::symlink_metadata(path).map_err(err)?;
    if !kind.includes(&rel, m.is_dir()) {
        return Ok(());
    }
    if m.is_dir() {
        for entry in fs::read_dir(path).map_err(err)? {
            walk(root, &entry.map_err(err)?.path(), out, kind)?
        }
    } else if m.is_file() {
        out.push(File {
            path: rel,
            size: m.len(),
            modified: m
                .modified()
                .map_err(err)?
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_micros() as u64,
        })
    }
    Ok(())
}
#[tauri::command]
async fn files(lib: State<'_, Library>, root: PathBuf) -> Result<Vec<File>> {
    let root = lib.root(&root)?;
    let mut out = vec![];
    let kind = engine(&root)?;
    for entry in fs::read_dir(&root).map_err(err)? {
        walk(&root, &entry.map_err(err)?.path(), &mut out, kind)?
    }
    Ok(out)
}
fn read(root: &Path, path: &str) -> Result<Vec<u8>> {
    let p = root.join(path);
    if !engine(root)?.includes(path, false) || p.canonicalize().map_err(err)? != p {
        return Err("Outside project".into());
    }
    if path == KNOWLEDGE {
        let metadata = fs::metadata(&p).map_err(err)?;
        if !metadata.is_file() || metadata.len() > 4 * 1024 * 1024 {
            return Err("Invalid or oversized knowledge file".into());
        }
    }
    fs::read(p).map_err(err)
}
#[tauri::command]
async fn asset(
    lib: State<'_, Library>,
    root: PathBuf,
    path: String,
) -> Result<tauri::ipc::Response> {
    Ok(tauri::ipc::Response::new(read(&lib.root(&root)?, &path)?))
}
#[tauri::command]
fn archive(lib: State<Library>, root: PathBuf, data: Option<String>) -> Result<String> {
    use std::hash::{Hash, Hasher};
    lib.root(&root)?;
    let mut hash = std::collections::hash_map::DefaultHasher::new();
    root.hash(&mut hash);
    let name = format!("history-{:x}.json", hash.finish());
    if let Some(s) = data {
        lib.write(&name, s.as_bytes())?;
        return Ok(String::new());
    }
    match fs::read_to_string(lib.dir.join(name)) {
        Ok(s) => Ok(s),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
        Err(e) => Err(err(e)),
    }
}
fn git(root: &Path, args: &[&str]) -> Result<Vec<u8>> {
    let result = Command::new("/usr/bin/git")
        .current_dir(root)
        .env("GIT_OPTIONAL_LOCKS", "0")
        .env("GIT_NO_LAZY_FETCH", "1")
        .args(args)
        .output()
        .map_err(err)?;
    if !result.status.success() {
        return Err(String::from_utf8_lossy(&result.stderr).to_string());
    }
    Ok(result.stdout)
}
fn valid(id: &str) -> bool {
    matches!(id.len(), 40 | 64) && id.bytes().all(|c| c.is_ascii_hexdigit())
}
#[tauri::command]
async fn commits(lib: State<'_, Library>, root: PathBuf) -> Result<String> {
    let path = lib.root(&root)?;
    git(
        &path,
        &[
            "log",
            "--no-show-signature",
            "--first-parent",
            "-20",
            "--format=%H%x09%cI%x09%s",
            "HEAD",
            "--",
            "Assets",
        ],
    )
    .map(|v| String::from_utf8_lossy(&v).to_string())
}
#[tauri::command]
async fn tree(lib: State<'_, Library>, root: PathBuf, id: String) -> Result<String> {
    if !valid(&id) {
        return Err("Invalid commit".into());
    }
    git(&lib.root(&root)?, &["ls-tree", "-rlz", &id, "--", "Assets"])
        .map(|v| String::from_utf8_lossy(&v).to_string())
}
#[tauri::command]
async fn historical(
    lib: State<'_, Library>,
    root: PathBuf,
    id: String,
    path: String,
) -> Result<tauri::ipc::Response> {
    if !valid(&id) || !allowed(&path) {
        return Err("Invalid historical path".into());
    }
    Ok(tauri::ipc::Response::new(git(
        &lib.root(&root)?,
        &["cat-file", "blob", &format!("{id}:./{path}")],
    )?))
}
#[tauri::command]
async fn save_design(text: String) -> Result<bool> {
    save_export(text, "Markdown", "md", "Game-design.md").await
}
async fn save_export(text: String, kind: &str, extension: &str, name: &str) -> Result<bool> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title(format!("Export {kind}"))
        .add_filter(kind, &[extension])
        .set_file_name(name)
        .save_file()
        .await
    else {
        return Ok(false);
    };
    let path = file.path();
    if path.extension().and_then(|s| s.to_str()) != Some(extension) {
        return Err(format!("Choose a filename ending in .{extension}"));
    }
    fs::write(path, text).map_err(err)?;
    Ok(true)
}
mod editor;
#[tauri::command]
async fn editor_poll(
    lib: State<'_, Library>,
    root: PathBuf,
    known: String,
) -> Result<serde_json::Value> {
    editor::poll(&lib, &root, &known)
}
#[tauri::command]
async fn editor_select(
    lib: State<'_, Library>,
    root: PathBuf,
    key: String,
    path: String,
    node: i32,
) -> Result<String> {
    editor::send(&lib, &root, &key, &path, node)
}
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            app.manage(Library::new(app.path().app_data_dir()?));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            projects,
            select_project,
            revision,
            files,
            asset,
            archive,
            commits,
            tree,
            historical,
            save_design,
            editor_poll,
            editor_select
        ])
        .run(tauri::generate_context!())
        .expect("GameAtlas failed to start")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn library_reopens_and_observes_only_selected_assets() {
        let base = std::env::temp_dir().join(format!("atlas-test-{}", std::process::id()));
        let root = base.join("Game");
        fs::create_dir_all(root.join("Assets")).unwrap();
        let root = root.canonicalize().unwrap();
        let dir = base.join("Support");
        let lib = Library::new(dir.clone());
        assert!(lib.root(&root).is_err());
        lib.activate(root.clone(), true).unwrap();
        let reopened = Library::new(dir);
        assert_eq!(reopened.root(&root).unwrap(), root);
        reopened.activate(root.clone(), false).unwrap();
        fs::write(root.join("Assets/Hero.cs"), "hero").unwrap();
        for _ in 0..60 {
            if reopened.tick.load(Ordering::Relaxed) > 0 {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        assert!(reopened.tick.load(Ordering::Relaxed) > 0);
        assert_eq!(read(&root, "Assets/Hero.cs").unwrap(), b"hero");
        assert!(read(&root, "Assets/../secret").is_err());
        fs::write(root.join("secret"), "private").unwrap();
        std::os::unix::fs::symlink(root.join("secret"), root.join("Assets/link")).unwrap();
        assert!(read(&root, "Assets/link").is_err());
        let mut files = vec![];
        walk(&root, &root.join("Assets"), &mut files, Engine::Unity).unwrap();
        assert_eq!(files.len(), 1);
        drop(lib);
        drop(reopened);
        fs::remove_dir_all(base).unwrap()
    }
}

#[cfg(test)]
#[test]
fn git_reads_committed_nested_assets_without_checkout() {
    let base = std::env::temp_dir().join(format!("atlas-git-test-{}", std::process::id()));
    let root = base.join("Nested");
    fs::create_dir_all(root.join("Assets")).unwrap();
    git(&base, &["init", "-q"]).unwrap();
    let file = root.join("Assets/Test.unity");
    fs::write(&file, b"scene").unwrap();
    git(&base, &["add", "Nested"]).unwrap();
    git(
        &base,
        &[
            "-c",
            "user.name=Atlas",
            "-c",
            "user.email=test@example.org",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "-qm",
            "Scene",
        ],
    )
    .unwrap();
    fs::write(&file, b"pending").unwrap();
    let commit = String::from_utf8(
        git(&root, &["log", "-1", "--format=%H", "HEAD", "--", "Assets"]).unwrap(),
    )
    .unwrap();
    let id = commit.trim();
    assert!(valid(id));
    assert!(
        String::from_utf8(git(&root, &["ls-tree", "-rlz", id, "--", "Assets"]).unwrap())
            .unwrap()
            .contains("Assets/Test.unity")
    );
    assert_eq!(
        git(
            &root,
            &["cat-file", "blob", &format!("{id}:./Assets/Test.unity")]
        )
        .unwrap(),
        b"scene"
    );
    assert_eq!(fs::read(&file).unwrap(), b"pending");
    fs::remove_dir_all(base).unwrap()
}

#[cfg(test)]
#[test]
fn engine_scopes_exclude_caches_and_external_files() {
    let base = std::env::temp_dir().join(format!("atlas-engines-{}", std::process::id()));
    fs::create_dir_all(base.join("Content")).unwrap();
    let root = base.canonicalize().unwrap();
    fs::write(root.join("project.godot"), "").unwrap();
    fs::write(root.join("Hero.gd"), "extends Node").unwrap();
    std::os::unix::fs::symlink(root.join("Hero.gd"), root.join("Link.gd")).unwrap();
    assert!(read(&root, "Hero.gd").is_ok());
    assert!(read(&root, "Link.gd").is_err());
    assert!(!Engine::Godot.includes(".godot/cache.png", false));
    assert!(!Engine::Godot.includes("../other.gd", false));
    assert!(!Engine::Godot.includes("password.txt", false));
    fs::rename(root.join("project.godot"), root.join("Atlas.uproject")).unwrap();
    fs::write(root.join("Content/Scene.umap"), "map").unwrap();
    assert!(read(&root, "Content/Scene.umap").is_ok());
    assert!(read(&root, "Hero.gd").is_err());
    assert!(!Engine::Unreal.includes("Saved/game.png", false));
    fs::remove_dir_all(base).unwrap()
}

#[cfg(test)]
#[test]
fn knowledge_access_is_limited_to_the_published_file() {
    let dir = std::env::temp_dir().join(format!("atlas-knowledge-{}", std::process::id()));
    fs::create_dir_all(dir.join(".gameatlas/analysis")).unwrap();
    let root = dir.canonicalize().unwrap();
    fs::write(root.join("project.godot"), "").unwrap();
    fs::write(root.join(KNOWLEDGE), "{}").unwrap();
    fs::write(root.join(".gameatlas/analysis/draft.json"), "private").unwrap();
    for kind in [Engine::Unity, Engine::Godot, Engine::Unreal] {
        let mut files = vec![];
        walk(&root, &root.join(".gameatlas"), &mut files, kind).unwrap();
        assert_eq!(files.len(), 1);
        assert_eq!(files[0].path, KNOWLEDGE);
    }
    assert!(read(&root, KNOWLEDGE).is_ok());
    assert!(read(&root, ".gameatlas/analysis/draft.json").is_err());
    fs::write(root.join(KNOWLEDGE), vec![0; 4 * 1024 * 1024 + 1]).unwrap();
    assert!(read(&root, KNOWLEDGE).is_err());
    fs::remove_file(root.join(KNOWLEDGE)).unwrap();
    std::os::unix::fs::symlink(root.join("project.godot"), root.join(KNOWLEDGE)).unwrap();
    assert!(read(&root, KNOWLEDGE).is_err());
    fs::remove_dir_all(dir).unwrap();
}
