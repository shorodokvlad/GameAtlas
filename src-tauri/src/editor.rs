use super::{allowed, err, Library, Result};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    time::Duration,
};

fn key(root: &str) -> String {
    Sha256::digest(root.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
fn directory(lib: &Library, root: &Path) -> Result<PathBuf> {
    let root = lib.root(root)?;
    let dir = lib
        .dir
        .join("bridge")
        .join(key(root.to_str().ok_or("Unsupported project path")?));
    if dir
        .canonicalize()
        .map_err(|_| "Enable Live connection in Unity")?
        != dir
    {
        return Err("Invalid bridge folder".into());
    }
    Ok(dir)
}
fn read(dir: &Path, file: &str, max: u64) -> Result<Value> {
    let path = dir.join(file);
    let meta = fs::symlink_metadata(&path).map_err(|_| "Waiting for Unity")?;
    if !meta.is_file() || meta.len() > max {
        return Err("Invalid Unity response".into());
    }
    if file == "pulse.json"
        && meta.modified().map_err(err)?.elapsed().unwrap_or_default() > Duration::from_secs(8)
    {
        return Err("Unity stopped responding".into());
    }
    serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)
}
pub(super) fn playtest(lib: &Library, root: &Path) -> Result<Value> {
    let dir = directory(lib, root)?;
    let pulse = read(&dir, "pulse.json", 65536)?;
    let run = read(&dir, "playtest.json", 2 * 1024 * 1024)?;
    if !pulse["session"].is_string() || run["session"] != pulse["session"] {
        return Err("No recording in this Unity session".into());
    }
    Ok(run)
}
pub(super) fn poll(lib: &Library, root: &Path, known: &str) -> Result<Value> {
    let dir = directory(lib, root)?;
    let pulse = read(&dir, "pulse.json", 65536)?;
    let session = pulse["session"].as_str().ok_or("Missing session")?;
    let revision = pulse["revision"].as_i64().ok_or("Missing revision")?;
    let key = format!("{session}/{revision}");
    let snapshot = if key == known {
        Value::Null
    } else {
        let data = read(&dir, "snapshot.json", 16 * 1024 * 1024)?;
        if data["session"] != session || data["revision"] != revision || !data["nodes"].is_array() {
            return Err("Waiting for a consistent Unity snapshot".into());
        }
        data
    };
    Ok(json!({"key":key,"pulse":pulse,"snapshot":snapshot}))
}
pub(super) fn send(lib: &Library, root: &Path, key: &str, path: &str, node: i32) -> Result<String> {
    let dir = directory(lib, root)?;
    let pulse = read(&dir, "pulse.json", 65536)?;
    let session = pulse["session"].as_str().ok_or("Missing session")?;
    let revision = pulse["revision"].as_i64().ok_or("Missing revision")?;
    if format!("{session}/{revision}") != key {
        return Err("Editor changed. Select again.".into());
    }
    if node == -1 {
        if !allowed(path)
            || !path.starts_with("Assets/")
            || path.contains('\\')
            || path.len() > 4096
        {
            return Err("Invalid asset path".into());
        }
        let file = root.join(path);
        if !file.is_file() || file.canonicalize().map_err(err)? != file {
            return Err("Asset unavailable".into());
        }
    } else if !(0..1500).contains(&node) || !path.is_empty() {
        return Err("Invalid scene object".into());
    }
    let id = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(err)?
        .as_nanos()
        .to_string();
    let data = json!({"session":session,"revision":revision,"id":id,"path":path,"node":node});
    let tmp = dir.join(format!("request-{id}.tmp"));
    fs::write(&tmp, serde_json::to_vec(&data).map_err(err)?).map_err(err)?;
    fs::rename(tmp, dir.join("request.json")).map_err(err)?;
    Ok(id)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_stale_sessions_paths_and_unregistered_projects() {
        let base = std::env::temp_dir().join(format!("gameatlas-editor-{}", std::process::id()));
        fs::create_dir_all(base.join("Assets")).unwrap();
        let root = base.canonicalize().unwrap();
        let lib = Library::new(root.join("Support"));
        let dir = lib.dir.join("bridge").join(key(root.to_str().unwrap()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("pulse.json"), r#"{"session":"abc","revision":4}"#).unwrap();
        fs::write(
            dir.join("snapshot.json"),
            r#"{"session":"abc","revision":4,"nodes":[]}"#,
        )
        .unwrap();
        assert!(poll(&lib, &root, "").is_err());
        lib.roots.lock().unwrap().push(root.clone());
        assert!(poll(&lib, &root, "").unwrap()["snapshot"].is_object());
        assert!(poll(&lib, &root, "abc/4").unwrap()["snapshot"].is_null());
        fs::write(dir.join("playtest.json"), r#"{"session":"old"}"#).unwrap();
        assert!(playtest(&lib, &root).is_err());
        fs::write(dir.join("playtest.json"), r#"{"session":"abc"}"#).unwrap();
        assert!(playtest(&lib, &root).is_ok());
        assert!(send(&lib, &root, "abc/3", "", 0).is_err());
        assert!(send(&lib, &root, "abc/4", "Assets/../secret", -1).is_err());
        assert!(send(&lib, &root, "abc/4", "", 0).is_ok());
        assert_eq!(read(&dir, "request.json", 4096).unwrap()["node"], 0);
        fs::remove_dir_all(base).unwrap()
    }
}
