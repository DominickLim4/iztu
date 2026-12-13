//! The other vault folders the person keeps on this computer: `workspaces.json`, beside
//! `vault-folder.json` in the app's data folder. `vault-folder.json` stays the folder in use (the
//! only one in the file system scope, and the only file the MCP server reads); this list only
//! remembers the others, so the person can switch back to one.
//!
//! A folder enters the list only from the system's dialog in this run of the app, or as the
//! folder in use before a switch; never because the page named it. A folder on the list reaches
//! the scope only once it is the folder in use again, after the app starts again. Forgetting takes
//! a folder off the list: nothing here ever deletes a folder or writes inside one (a vault folder
//! is an ordinary folder of the person's, maybe inside Google Drive).
//!
//! Strict, like the browser's registry of vaults: a file this version cannot read whole (not JSON,
//! another version, a field it does not know, a folder listed twice, a path that is not plain) is
//! never written over, and every change is refused until it reads well again ("when in doubt,
//! nothing"). Two folders holding one vaultId are never both kept: the app keeps device state by
//! vaultId (index cache, recent files, drafts not saved yet), and a vault.json is never rewritten.

use std::fs;
use std::io::{ErrorKind, Read};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::folder_checks::{check_folder, contents, plain_path, Refusal};

pub const REGISTRY_FILE: &str = "workspaces.json";
pub const POINTER_FILE: &str = "vault-folder.json";
/// The list holds short paths; a file far larger is not one.
const MAX_REGISTRY_BYTES: u64 = 1024 * 1024;
/// Far more vault folders than a person keeps.
pub const MAX_FOLDERS: usize = 1000;
/// As MAX_VAULT_INFO_BYTES in src/vault/vault.ts.
const MAX_VAULT_INFO_BYTES: u64 = 64 * 1024;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Entry {
    /// The folder, as the dialog (or the pointer) gave it.
    pub path: PathBuf,
    /// The vaultId of its vault.json when it was put on the list.
    pub vault_id: String,
    /// When it was put on the list (ms since the epoch); informative only.
    pub since: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Registry {
    pub v: u32,
    pub folders: Vec<Entry>,
}

impl Registry {
    fn empty() -> Self {
        Registry {
            v: 1,
            folders: Vec::new(),
        }
    }
}

/// The list as read, with the bytes it had (to put them back when a switch stops halfway).
struct Loaded {
    registry: Registry,
    /// None: there was no file.
    original: Option<Vec<u8>>,
}

/// Why a change to the list (or a switch) was refused; nothing changed when it is returned. The
/// page turns the first four into WorkspacesError and the others into VaultFsError.
#[derive(Serialize, Debug, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "kebab-case")]
pub enum FailureKind {
    /// The folder, or another folder of the same vault (vaultId), is already kept.
    AlreadyKept,
    /// The folder in use cannot be forgotten.
    Active,
    /// The folder is not on the list.
    NotKept,
    /// workspaces.json does not read well: nothing is written over it.
    RegistryUnreadable,
    /// The folder is not there now.
    NotFound,
    /// Not a folder the app may keep: not picked in this run, a link, a file, a whole drive, a
    /// system folder, or no vault.json that reads well.
    Unusable,
    /// The app's data folder could not be written.
    Io,
}

#[derive(Serialize, Debug, PartialEq, Eq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Failure {
    pub kind: FailureKind,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub folder: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub vault_id: Option<String>,
}

impl Failure {
    pub fn of(kind: FailureKind) -> Self {
        Failure {
            kind,
            folder: None,
            vault_id: None,
        }
    }

    fn already_kept(folder: &Path, vault_id: &str) -> Self {
        Failure {
            kind: FailureKind::AlreadyKept,
            folder: Some(folder.to_string_lossy().into_owned()),
            vault_id: Some(vault_id.to_owned()),
        }
    }
}

/// A vault folder, as the page lists it.
#[derive(Serialize, Debug, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct KeptFolder {
    pub path: String,
    pub name: String,
    /// From its vault.json now; None when the folder is not there or that file does not read well.
    pub vault_id: Option<String>,
    pub created_at: Option<String>,
}

#[derive(Serialize, Debug, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Listing {
    /// The folder in use; None before one is chosen.
    pub active: Option<KeptFolder>,
    /// The others, in the order they were put on the list.
    pub others: Vec<KeptFolder>,
}

/// A vaultId: a ULID, as the app makes them (src/vault/vault.ts).
pub fn is_vault_id(text: &str) -> bool {
    let mut chars = text.chars();
    text.len() == 26
        && chars
            .next()
            .is_some_and(|first| ('0'..='7').contains(&first))
        && chars.all(|c| c.is_ascii_digit() || (c.is_ascii_uppercase() && !"ILOU".contains(c)))
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| u64::try_from(elapsed.as_millis()).unwrap_or(u64::MAX))
        .unwrap_or(0)
}

fn folder_name(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned())
}

/// A file read whole, refused (None) above `max` bytes or when it is not a plain file.
fn read_small(path: &Path, max: u64) -> Option<Vec<u8>> {
    let meta = fs::symlink_metadata(path).ok()?;
    if !meta.is_file() || meta.len() > max {
        return None;
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .ok()?
        .take(max + 1)
        .read_to_end(&mut bytes)
        .ok()?;
    (bytes.len() as u64 <= max).then_some(bytes)
}

/// The vaultId and creation time in the folder's `.studydom/vault.json`; None when it is missing,
/// reached through a link, too large, or without a vaultId the app could have written.
pub fn vault_info(folder: &Path) -> Option<(String, Option<String>)> {
    let meta = fs::symlink_metadata(folder.join(".studydom")).ok()?;
    if !meta.is_dir() {
        return None;
    }
    let bytes = read_small(
        &folder.join(".studydom").join("vault.json"),
        MAX_VAULT_INFO_BYTES,
    )?;
    let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    let vault_id = value.get("vaultId")?.as_str()?;
    if !is_vault_id(vault_id) {
        return None;
    }
    let created_at = value
        .get("createdAt")
        .and_then(serde_json::Value::as_str)
        .filter(|text| text.len() <= 64)
        .map(str::to_owned);
    Some((vault_id.to_owned(), created_at))
}

fn kept_folder(path: &Path) -> KeptFolder {
    let info = check_folder(path).ok().and_then(|()| vault_info(path));
    KeptFolder {
        path: path.to_string_lossy().into_owned(),
        name: folder_name(path),
        vault_id: info.as_ref().map(|(id, _)| id.clone()),
        created_at: info.and_then(|(_, created)| created),
    }
}

/// Whether two paths name one folder: the same text, or the same real folder behind them.
pub fn same_folder(a: &Path, b: &Path) -> bool {
    if a == b {
        return true;
    }
    match (fs::canonicalize(a), fs::canonicalize(b)) {
        (Ok(a), Ok(b)) => a == b,
        _ => false,
    }
}

fn parse(bytes: &[u8]) -> Option<Registry> {
    let registry: Registry = serde_json::from_slice(bytes).ok()?;
    if registry.v != 1 || registry.folders.len() > MAX_FOLDERS {
        return None;
    }
    for (index, entry) in registry.folders.iter().enumerate() {
        if plain_path(&entry.path).is_err() || !is_vault_id(&entry.vault_id) {
            return None;
        }
        if registry.folders[..index]
            .iter()
            .any(|before| before.path == entry.path)
        {
            return None;
        }
    }
    Some(registry)
}

/// The list, or RegistryUnreadable. No file is an empty list.
fn load(dir: &Path) -> Result<Loaded, Failure> {
    let path = dir.join(REGISTRY_FILE);
    match fs::symlink_metadata(&path) {
        Err(error) if error.kind() == ErrorKind::NotFound => {
            return Ok(Loaded {
                registry: Registry::empty(),
                original: None,
            })
        }
        Err(_) => return Err(Failure::of(FailureKind::RegistryUnreadable)),
        Ok(_) => {}
    }
    let bytes = read_small(&path, MAX_REGISTRY_BYTES)
        .ok_or_else(|| Failure::of(FailureKind::RegistryUnreadable))?;
    let registry = parse(&bytes).ok_or_else(|| Failure::of(FailureKind::RegistryUnreadable))?;
    Ok(Loaded {
        registry,
        original: Some(bytes),
    })
}

/// Written beside and moved over the old file: a crash leaves one version or the other, whole.
pub fn write_atomically(dir: &Path, name: &str, bytes: &[u8]) -> Result<(), Failure> {
    let io = |_| Failure::of(FailureKind::Io);
    fs::create_dir_all(dir).map_err(io)?;
    let temp = dir.join(format!("{name}.tmp"));
    fs::write(&temp, bytes).map_err(io)?;
    fs::rename(&temp, dir.join(name)).map_err(|_| {
        let _ = fs::remove_file(&temp);
        Failure::of(FailureKind::Io)
    })
}

fn save(dir: &Path, registry: &Registry) -> Result<(), Failure> {
    let mut text = serde_json::to_vec_pretty(registry).map_err(|_| Failure::of(FailureKind::Io))?;
    text.push(b'\n');
    write_atomically(dir, REGISTRY_FILE, &text)
}

/// Puts the list back as it was before a change that did not go through.
fn put_back(dir: &Path, original: Option<&[u8]>) {
    let _ = match original {
        Some(bytes) => write_atomically(dir, REGISTRY_FILE, bytes),
        None => fs::remove_file(dir.join(REGISTRY_FILE)).map_err(|_| Failure::of(FailureKind::Io)),
    };
}

#[derive(Serialize, Deserialize)]
struct Pointer {
    v: u32,
    path: PathBuf,
}

/// The pointer the app (and the MCP server, src/platform/node/vault-location.ts) reads.
pub fn write_pointer(dir: &Path, folder: &Path) -> Result<(), Failure> {
    let text = serde_json::to_vec(&Pointer {
        v: 1,
        path: folder.to_path_buf(),
    })
    .map_err(|_| Failure::of(FailureKind::Io))?;
    write_atomically(dir, POINTER_FILE, &text)
}

pub fn read_pointer(dir: &Path) -> Option<PathBuf> {
    let bytes = read_small(&dir.join(POINTER_FILE), MAX_REGISTRY_BYTES)?;
    let pointer: Pointer = serde_json::from_slice(&bytes).ok()?;
    (pointer.v == 1).then_some(pointer.path)
}

/// The vaultId a listed folder holds now, or the one it held when it was listed.
fn listed_vault_id(entry: &Entry) -> String {
    vault_info(&entry.path).map_or_else(|| entry.vault_id.clone(), |(id, _)| id)
}

/// The folder in use and the others on the list (a folder on the list that is the one in use is
/// shown once, as the one in use).
pub fn list(dir: &Path, active: Option<&Path>) -> Result<Listing, Failure> {
    let loaded = load(dir)?;
    let others = loaded
        .registry
        .folders
        .iter()
        .filter(|entry| active.is_none_or(|active| !same_folder(&entry.path, active)))
        .map(|entry| kept_folder(&entry.path))
        .collect();
    Ok(Listing {
        active: active.map(kept_folder),
        others,
    })
}

/// A plain folder holding a vault, and its vaultId.
fn vault_folder(path: &Path) -> Result<String, Failure> {
    match check_folder(path) {
        Ok(()) => {}
        Err(Refusal::Missing) => return Err(Failure::of(FailureKind::NotFound)),
        Err(_) => return Err(Failure::of(FailureKind::Unusable)),
    }
    if contents(path) != Ok("vault") {
        return Err(Failure::of(FailureKind::Unusable));
    }
    vault_info(path)
        .map(|(id, _)| id)
        .ok_or_else(|| Failure::of(FailureKind::Unusable))
}

/// Puts a folder on the list: one the person `picked` in the dialog in this run, holding a vault
/// that is not kept yet (neither the folder in use, nor a folder on the list, nor another folder
/// of the same vault).
pub fn keep(
    dir: &Path,
    active: Option<&Path>,
    picked: bool,
    path: &Path,
    now: u64,
) -> Result<KeptFolder, Failure> {
    if !picked {
        return Err(Failure::of(FailureKind::Unusable));
    }
    let vault_id = vault_folder(path)?;
    let mut loaded = load(dir)?;
    if let Some(active) = active {
        if same_folder(path, active) {
            return Err(Failure::already_kept(active, &vault_id));
        }
        if vault_info(active).is_some_and(|(id, _)| id == vault_id) {
            return Err(Failure::already_kept(active, &vault_id));
        }
    }
    let folders = &loaded.registry.folders;
    if let Some(entry) = folders.iter().find(|entry| same_folder(&entry.path, path)) {
        return Err(Failure::already_kept(&entry.path, &vault_id));
    }
    if let Some(entry) = folders
        .iter()
        .find(|entry| listed_vault_id(entry) == vault_id)
    {
        return Err(Failure::already_kept(&entry.path, &vault_id));
    }
    if folders.len() >= MAX_FOLDERS {
        return Err(Failure::of(FailureKind::Io));
    }
    loaded.registry.folders.push(Entry {
        path: path.to_path_buf(),
        vault_id,
        since: now,
    });
    save(dir, &loaded.registry)?;
    Ok(kept_folder(path))
}

/// Takes a folder off the list; the folder itself stays exactly as it is. The folder in use is
/// refused. A folder not on the list (forgotten before) is nothing to do.
pub fn forget(dir: &Path, active: Option<&Path>, path: &Path) -> Result<(), Failure> {
    if plain_path(path).is_err() {
        return Err(Failure::of(FailureKind::NotKept));
    }
    if active.is_some_and(|active| same_folder(path, active)) {
        return Err(Failure::of(FailureKind::Active));
    }
    let mut loaded = load(dir)?;
    let before = loaded.registry.folders.len();
    loaded
        .registry
        .folders
        .retain(|entry| !same_folder(&entry.path, path));
    if loaded.registry.folders.len() == before {
        return Ok(());
    }
    save(dir, &loaded.registry)
}

/// The entry for the folder in use before a switch, when it should stay kept: a vault folder now,
/// of another vault than `target_id`'s, not kept already.
fn previous_entry(
    registry: &Registry,
    previous: Option<&Path>,
    target: &Path,
    target_id: &str,
    now: u64,
) -> Option<Entry> {
    let previous = previous?;
    if same_folder(previous, target) || registry.folders.len() >= MAX_FOLDERS {
        return None;
    }
    let vault_id = vault_folder(previous).ok()?;
    let kept = registry
        .folders
        .iter()
        .any(|entry| same_folder(&entry.path, previous) || listed_vault_id(entry) == vault_id);
    (vault_id != target_id && !kept).then(|| Entry {
        path: previous.to_path_buf(),
        vault_id,
        since: now,
    })
}

/// Makes `target` (a vault folder of `target_id`) the folder in use. The list gains the folder in
/// use before and loses `target` and any other folder of its vault. The list is written first
/// with both folders on it, then the pointer, then the list without `target`: if the pointer
/// cannot be written, the list is put back and nothing changed; a stop in between loses nothing
/// (a folder on the list that is the one in use is shown once).
fn move_active(
    dir: &Path,
    loaded: Loaded,
    previous: Option<&Path>,
    target: &Path,
    target_id: &str,
    now: u64,
) -> Result<(), Failure> {
    let mut during = loaded.registry.clone();
    if let Some(entry) = previous_entry(&during, previous, target, target_id, now) {
        during.folders.push(entry);
    }
    let wrote_during = during != loaded.registry;
    if wrote_during {
        save(dir, &during)?;
    }
    if let Err(failure) = write_pointer(dir, target) {
        if wrote_during {
            put_back(dir, loaded.original.as_deref());
        }
        return Err(failure);
    }
    let mut after = during.clone();
    after
        .folders
        .retain(|entry| !same_folder(&entry.path, target) && listed_vault_id(entry) != target_id);
    if after != during {
        // Not written: the folder in use is shown once, and the next change writes it.
        let _ = save(dir, &after);
    }
    Ok(())
}

/// Switches to a folder on the list. Resolves the folder now in use, as the list names it, or None
/// when it already was (the app then starts again, so that only the new folder is in the scope). Refused: a folder not on the list,
/// not there now, not holding a vault, or holding the vault of the folder in use or of another
/// folder on the list (two folders of one vault are never both kept).
pub fn switch(
    dir: &Path,
    active: Option<&Path>,
    path: &Path,
    now: u64,
) -> Result<Option<PathBuf>, Failure> {
    if plain_path(path).is_err() {
        return Err(Failure::of(FailureKind::NotKept));
    }
    if active.is_some_and(|active| same_folder(path, active)) {
        return Ok(None);
    }
    let loaded = load(dir)?;
    let Some(listed) = loaded
        .registry
        .folders
        .iter()
        .find(|entry| same_folder(&entry.path, path))
    else {
        return Err(Failure::of(FailureKind::NotKept));
    };
    let target = listed.path.clone();
    let target_id = vault_folder(&target)?;
    if let Some(active) = active {
        if vault_info(active).is_some_and(|(id, _)| id == target_id) {
            return Err(Failure::already_kept(active, &target_id));
        }
    }
    if let Some(twin) = loaded
        .registry
        .folders
        .iter()
        .find(|entry| !same_folder(&entry.path, &target) && listed_vault_id(entry) == target_id)
    {
        return Err(Failure::already_kept(&twin.path, &target_id));
    }
    move_active(dir, loaded, active, &target, &target_id, now)?;
    Ok(Some(target))
}

/// Makes a folder picked in the dialog the folder in use ("Trocar pasta…", the first choice, an
/// import into an empty folder). The folder used before stays on the list when it holds another
/// vault; a folder on the list holding the picked folder's vault leaves it (the picked folder takes
/// its place: a vault moved or copied elsewhere). With a list that does not read well, or a picked
/// folder whose vault.json does not, the list is left alone and only the pointer is written.
pub fn use_folder(
    dir: &Path,
    previous: Option<&Path>,
    target: &Path,
    now: u64,
) -> Result<(), Failure> {
    match (load(dir), vault_info(target)) {
        (Ok(loaded), Some((target_id, _))) => {
            move_active(dir, loaded, previous, target, &target_id, now)
        }
        _ => write_pointer(dir, target),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::folder_checks::tests::{fresh_dir, TempDir};

    const A: &str = "01JF0000000000000000000AAA";
    const B: &str = "01JF0000000000000000000BBB";
    const C: &str = "01JF0000000000000000000CCC";

    fn make_vault(dir: &Path, vault_id: &str) {
        fs::create_dir_all(dir.join(".studydom")).unwrap();
        fs::write(
            dir.join(".studydom").join("vault.json"),
            format!(
                r#"{{"schemaVersion":1,"vaultId":"{vault_id}","createdAt":"2026-12-13T10:00:00.000Z"}}"#
            ),
        )
        .unwrap();
        fs::write(dir.join("nota.md"), "minha nota").unwrap();
    }

    /// The app's data folder and three vault folders (A in use, B and C picked) of one test.
    struct World {
        root: TempDir,
        data: PathBuf,
        a: PathBuf,
        b: PathBuf,
        c: PathBuf,
    }

    fn world(label: &str) -> World {
        let root = fresh_dir(label);
        let data = root.join("data");
        fs::create_dir(&data).unwrap();
        let [a, b, c] = ["a", "b", "c"].map(|name| root.join(name));
        for (folder, id) in [(&a, A), (&b, B), (&c, C)] {
            fs::create_dir(folder).unwrap();
            make_vault(folder, id);
        }
        write_pointer(&data, &a).unwrap();
        World {
            root,
            data,
            a,
            b,
            c,
        }
    }

    fn registry_bytes(w: &World) -> Option<Vec<u8>> {
        fs::read(w.data.join(REGISTRY_FILE)).ok()
    }

    fn listed(w: &World) -> Vec<PathBuf> {
        list(&w.data, Some(&w.a))
            .unwrap()
            .others
            .into_iter()
            .map(|folder| PathBuf::from(folder.path))
            .collect()
    }

    fn kind(result: Result<impl std::fmt::Debug, Failure>) -> FailureKind {
        result.expect_err("refused").kind
    }

    #[test]
    fn tells_a_vault_id_the_app_makes() {
        assert!(is_vault_id(A));
        assert!(is_vault_id("7ZZZZZZZZZZZZZZZZZZZZZZZZZ"));
        assert!(!is_vault_id("8ZZZZZZZZZZZZZZZZZZZZZZZZZ"));
        assert!(!is_vault_id("01JF0000000000000000000AA"));
        assert!(!is_vault_id("01jf0000000000000000000aaa"));
        assert!(!is_vault_id("01JF000000000000000000IAAA"));
        assert!(!is_vault_id("../../../../../../../../.."));
    }

    #[test]
    fn lists_the_folder_in_use_and_nothing_else_at_first() {
        let w = world("ws-list");
        let listing = list(&w.data, Some(&w.a)).unwrap();
        let active = listing.active.unwrap();
        assert_eq!(active.vault_id.as_deref(), Some(A));
        assert_eq!(
            active.created_at.as_deref(),
            Some("2026-12-13T10:00:00.000Z")
        );
        assert_eq!(active.name, "a");
        assert!(listing.others.is_empty());
        assert_eq!(registry_bytes(&w), None);
        assert_eq!(list(&w.data, None).unwrap().active, None);
    }

    #[test]
    fn keeps_a_picked_vault_folder_and_lists_it_after_the_one_in_use() {
        let w = world("ws-keep");
        let kept = keep(&w.data, Some(&w.a), true, &w.b, 7).unwrap();
        assert_eq!(kept.vault_id.as_deref(), Some(B));
        keep(&w.data, Some(&w.a), true, &w.c, 8).unwrap();
        assert_eq!(listed(&w), vec![w.b.clone(), w.c.clone()]);
        let text = String::from_utf8(registry_bytes(&w).unwrap()).unwrap();
        assert!(text.contains(r#""v": 1"#), "{text}");
        assert!(text.contains(B) && text.contains(C), "{text}");
        // The pointer the MCP server reads still names the folder in use.
        assert_eq!(read_pointer(&w.data), Some(w.a.clone()));
    }

    #[test]
    fn refuses_to_keep_what_it_should_not_and_changes_nothing() {
        let w = world("ws-keep-refuse");
        keep(&w.data, Some(&w.a), true, &w.b, 1).unwrap();
        let before = registry_bytes(&w);

        // Not picked in the dialog in this run.
        assert_eq!(
            kind(keep(&w.data, Some(&w.a), false, &w.c, 2)),
            FailureKind::Unusable
        );
        // Missing, a file, a folder without vault.json, a vault.json that does not read well.
        assert_eq!(
            kind(keep(&w.data, Some(&w.a), true, &w.root.join("gone"), 2)),
            FailureKind::NotFound
        );
        fs::write(w.root.join("file"), "x").unwrap();
        assert_eq!(
            kind(keep(&w.data, Some(&w.a), true, &w.root.join("file"), 2)),
            FailureKind::Unusable
        );
        let plain = w.root.join("plain");
        fs::create_dir(&plain).unwrap();
        fs::write(plain.join("a.txt"), "x").unwrap();
        assert_eq!(
            kind(keep(&w.data, Some(&w.a), true, &plain, 2)),
            FailureKind::Unusable
        );
        let broken = w.root.join("broken");
        make_vault(&broken, "not-a-vault-id");
        assert_eq!(
            kind(keep(&w.data, Some(&w.a), true, &broken, 2)),
            FailureKind::Unusable
        );
        assert_eq!(
            kind(keep(&w.data, Some(&w.a), true, Path::new("relative"), 2)),
            FailureKind::Unusable
        );
        // The folder in use, a folder kept twice, a folder of a vault already kept.
        let in_use = keep(&w.data, Some(&w.a), true, &w.a, 2).unwrap_err();
        assert_eq!(in_use.kind, FailureKind::AlreadyKept);
        assert_eq!(in_use.vault_id.as_deref(), Some(A));
        assert_eq!(
            kind(keep(&w.data, Some(&w.a), true, &w.b, 2)),
            FailureKind::AlreadyKept
        );
        let copy_of_a = w.root.join("copy-of-a");
        make_vault(&copy_of_a, A);
        let twin = keep(&w.data, Some(&w.a), true, &copy_of_a, 2).unwrap_err();
        assert_eq!(twin.kind, FailureKind::AlreadyKept);
        assert_eq!(twin.folder, Some(w.a.to_string_lossy().into_owned()));
        let copy_of_b = w.root.join("copy-of-b");
        make_vault(&copy_of_b, B);
        let twin = keep(&w.data, Some(&w.a), true, &copy_of_b, 2).unwrap_err();
        assert_eq!(twin.folder, Some(w.b.to_string_lossy().into_owned()));

        assert_eq!(registry_bytes(&w), before);
    }

    #[cfg(unix)]
    #[test]
    fn refuses_to_keep_a_link_to_a_vault_folder() {
        let w = world("ws-keep-link");
        let link = w.root.join("link");
        std::os::unix::fs::symlink(&w.b, &link).unwrap();
        assert_eq!(
            kind(keep(&w.data, Some(&w.a), true, &link, 1)),
            FailureKind::Unusable
        );
        // A vault.json reached through a link is not read either.
        let linked = w.root.join("linked-info");
        fs::create_dir(&linked).unwrap();
        std::os::unix::fs::symlink(w.b.join(".studydom"), linked.join(".studydom")).unwrap();
        assert_eq!(vault_info(&linked), None);
        assert_eq!(registry_bytes(&w), None);
    }

    #[test]
    fn writes_nothing_over_a_list_that_does_not_read_well() {
        let unreadable = [
            "not json".to_owned(),
            String::new(),
            r#"{"v":2,"folders":[]}"#.to_owned(),
            r#"{"v":1,"folders":[],"extra":true}"#.to_owned(),
            format!(
                r#"{{"v":1,"folders":[{{"path":"/x","vaultId":"{A}","since":1,"name":"x"}}]}}"#
            ),
            format!(r#"{{"v":1,"folders":[{{"path":"relative","vaultId":"{A}","since":1}}]}}"#),
            format!(r#"{{"v":1,"folders":[{{"path":"/x/../y","vaultId":"{A}","since":1}}]}}"#),
            r#"{"v":1,"folders":[{"path":"/x","vaultId":"nope","since":1}]}"#.to_owned(),
            format!(
                r#"{{"v":1,"folders":[{{"path":"/x","vaultId":"{A}","since":1}},{{"path":"/x","vaultId":"{B}","since":2}}]}}"#
            ),
        ];
        for text in unreadable {
            let w = world("ws-unreadable");
            fs::write(w.data.join(REGISTRY_FILE), &text).unwrap();

            assert_eq!(
                kind(list(&w.data, Some(&w.a))),
                FailureKind::RegistryUnreadable,
                "{text}"
            );
            assert_eq!(
                kind(keep(&w.data, Some(&w.a), true, &w.b, 1)),
                FailureKind::RegistryUnreadable
            );
            assert_eq!(
                kind(forget(&w.data, Some(&w.a), &w.b)),
                FailureKind::RegistryUnreadable
            );
            assert_eq!(
                kind(switch(&w.data, Some(&w.a), &w.b, 1)),
                FailureKind::RegistryUnreadable
            );
            // Choosing a folder in the dialog still works; the list is left alone.
            use_folder(&w.data, Some(&w.a), &w.c, 1).unwrap();
            assert_eq!(read_pointer(&w.data), Some(w.c.clone()));
            assert_eq!(registry_bytes(&w), Some(text.into_bytes()));
        }
    }

    #[test]
    fn refuses_a_list_too_large_to_be_one() {
        let w = world("ws-large");
        fs::write(
            w.data.join(REGISTRY_FILE),
            vec![b' '; (MAX_REGISTRY_BYTES + 1) as usize],
        )
        .unwrap();
        assert_eq!(
            kind(list(&w.data, Some(&w.a))),
            FailureKind::RegistryUnreadable
        );
    }

    #[test]
    fn forgets_a_folder_and_leaves_it_on_the_disk() {
        let w = world("ws-forget");
        keep(&w.data, Some(&w.a), true, &w.b, 1).unwrap();
        keep(&w.data, Some(&w.a), true, &w.c, 2).unwrap();

        forget(&w.data, Some(&w.a), &w.b).unwrap();

        assert_eq!(listed(&w), vec![w.c.clone()]);
        assert_eq!(
            fs::read_to_string(w.b.join("nota.md")).unwrap(),
            "minha nota"
        );
        assert_eq!(vault_info(&w.b).map(|(id, _)| id).as_deref(), Some(B));
        // Forgotten before: nothing to do.
        let before = registry_bytes(&w);
        forget(&w.data, Some(&w.a), &w.b).unwrap();
        assert_eq!(registry_bytes(&w), before);
        // A folder on the list that is not there now is forgotten too.
        fs::remove_dir_all(&w.c).unwrap();
        forget(&w.data, Some(&w.a), &w.c).unwrap();
        assert!(listed(&w).is_empty());
    }

    #[test]
    fn refuses_to_forget_the_folder_in_use() {
        let w = world("ws-forget-active");
        keep(&w.data, Some(&w.a), true, &w.b, 1).unwrap();
        let before = registry_bytes(&w);
        assert_eq!(kind(forget(&w.data, Some(&w.a), &w.a)), FailureKind::Active);
        assert_eq!(
            kind(forget(&w.data, Some(&w.a), Path::new("../a"))),
            FailureKind::NotKept
        );
        assert_eq!(registry_bytes(&w), before);
        assert!(w.a.join("nota.md").is_file());
    }

    #[test]
    fn switches_to_a_folder_on_the_list_and_keeps_the_one_in_use_before() {
        let w = world("ws-switch");
        keep(&w.data, Some(&w.a), true, &w.b, 1).unwrap();

        assert_eq!(switch(&w.data, Some(&w.a), &w.b, 2), Ok(Some(w.b.clone())));

        assert_eq!(read_pointer(&w.data), Some(w.b.clone()));
        let listing = list(&w.data, Some(&w.b)).unwrap();
        assert_eq!(listing.active.unwrap().vault_id.as_deref(), Some(B));
        let others: Vec<_> = listing.others.iter().map(|f| f.path.clone()).collect();
        assert_eq!(others, vec![w.a.to_string_lossy().into_owned()]);
        // And back.
        assert_eq!(switch(&w.data, Some(&w.b), &w.a, 3), Ok(Some(w.a.clone())));
        assert_eq!(read_pointer(&w.data), Some(w.a.clone()));
        assert_eq!(listed(&w), vec![w.b.clone()]);
    }

    #[test]
    fn does_nothing_when_switching_to_the_folder_in_use() {
        let w = world("ws-switch-same");
        let pointer = fs::read(w.data.join(POINTER_FILE)).unwrap();
        assert_eq!(switch(&w.data, Some(&w.a), &w.a, 1), Ok(None));
        assert_eq!(fs::read(w.data.join(POINTER_FILE)).unwrap(), pointer);
        assert_eq!(registry_bytes(&w), None);
    }

    #[test]
    fn refuses_to_switch_to_what_it_should_not_and_changes_nothing() {
        let w = world("ws-switch-refuse");
        keep(&w.data, Some(&w.a), true, &w.b, 1).unwrap();
        keep(&w.data, Some(&w.a), true, &w.c, 2).unwrap();
        let before = registry_bytes(&w);
        let pointer = fs::read(w.data.join(POINTER_FILE)).unwrap();

        // Not on the list.
        let other = w.root.join("other");
        make_vault(&other, "01JF0000000000000000000DDD");
        assert_eq!(
            kind(switch(&w.data, Some(&w.a), &other, 3)),
            FailureKind::NotKept
        );
        assert_eq!(
            kind(switch(&w.data, Some(&w.a), Path::new("relative"), 3)),
            FailureKind::NotKept
        );
        // On the list, but its vault became the vault in use, or another listed folder's.
        make_vault(&w.b, A);
        let twin = switch(&w.data, Some(&w.a), &w.b, 3).unwrap_err();
        assert_eq!(twin.kind, FailureKind::AlreadyKept);
        assert_eq!(twin.folder, Some(w.a.to_string_lossy().into_owned()));
        make_vault(&w.b, C);
        let twin = switch(&w.data, Some(&w.a), &w.b, 3).unwrap_err();
        assert_eq!(twin.folder, Some(w.c.to_string_lossy().into_owned()));
        // Not a vault any more, or not there now.
        fs::remove_dir_all(w.b.join(".studydom")).unwrap();
        assert_eq!(
            kind(switch(&w.data, Some(&w.a), &w.b, 3)),
            FailureKind::Unusable
        );
        fs::remove_dir_all(&w.b).unwrap();
        assert_eq!(
            kind(switch(&w.data, Some(&w.a), &w.b, 3)),
            FailureKind::NotFound
        );

        assert_eq!(registry_bytes(&w), before);
        assert_eq!(fs::read(w.data.join(POINTER_FILE)).unwrap(), pointer);
    }

    #[test]
    fn changes_nothing_when_the_pointer_cannot_be_written() {
        let w = world("ws-switch-pointer");
        keep(&w.data, Some(&w.a), true, &w.b, 1).unwrap();
        let before = registry_bytes(&w);
        let pointer = fs::read(w.data.join(POINTER_FILE)).unwrap();
        // The pointer is written beside itself first: a folder in that place makes it fail.
        fs::create_dir(w.data.join(format!("{POINTER_FILE}.tmp"))).unwrap();

        assert_eq!(kind(switch(&w.data, Some(&w.a), &w.b, 2)), FailureKind::Io);

        assert_eq!(registry_bytes(&w), before);
        assert_eq!(fs::read(w.data.join(POINTER_FILE)).unwrap(), pointer);
        assert_eq!(listed(&w), vec![w.b.clone()]);
    }

    #[test]
    fn puts_back_no_list_when_there_was_none_and_the_pointer_cannot_be_written() {
        let w = world("ws-use-pointer");
        fs::create_dir(w.data.join(format!("{POINTER_FILE}.tmp"))).unwrap();
        assert_eq!(
            kind(use_folder(&w.data, Some(&w.a), &w.b, 1)),
            FailureKind::Io
        );
        assert_eq!(registry_bytes(&w), None);
        assert_eq!(read_pointer(&w.data), Some(w.a.clone()));
    }

    #[test]
    fn keeps_the_folder_used_before_when_another_folder_is_chosen() {
        let w = world("ws-use");
        use_folder(&w.data, Some(&w.a), &w.b, 1).unwrap();
        assert_eq!(read_pointer(&w.data), Some(w.b.clone()));
        let others: Vec<_> = list(&w.data, Some(&w.b))
            .unwrap()
            .others
            .into_iter()
            .map(|f| PathBuf::from(f.path))
            .collect();
        assert_eq!(others, vec![w.a.clone()]);
        // Choosing a folder on the list takes it off; the folder before goes on.
        use_folder(&w.data, Some(&w.b), &w.a, 2).unwrap();
        assert_eq!(listed(&w), vec![w.b.clone()]);
    }

    #[test]
    fn treats_a_folder_of_the_same_vault_as_the_vault_moved() {
        let w = world("ws-use-moved");
        keep(&w.data, Some(&w.a), true, &w.b, 1).unwrap();
        // The folder in use, copied or moved elsewhere: the folder before is not kept beside it.
        let moved_a = w.root.join("moved-a");
        make_vault(&moved_a, A);
        use_folder(&w.data, Some(&w.a), &moved_a, 2).unwrap();
        let others: Vec<_> = list(&w.data, Some(&moved_a))
            .unwrap()
            .others
            .into_iter()
            .map(|f| PathBuf::from(f.path))
            .collect();
        assert_eq!(others, vec![w.b.clone()]);
        // A listed folder's vault chosen elsewhere takes that folder's place on the list.
        let moved_b = w.root.join("moved-b");
        make_vault(&moved_b, B);
        use_folder(&w.data, Some(&moved_a), &moved_b, 3).unwrap();
        let others: Vec<_> = list(&w.data, Some(&moved_b))
            .unwrap()
            .others
            .into_iter()
            .map(|f| PathBuf::from(f.path))
            .collect();
        assert_eq!(others, vec![moved_a.clone()]);
        // Nothing in any folder was touched.
        assert!(w.a.join("nota.md").is_file() && w.b.join("nota.md").is_file());
    }

    #[test]
    fn does_not_keep_a_folder_used_before_that_is_gone() {
        let w = world("ws-use-gone");
        fs::remove_dir_all(&w.a).unwrap();
        use_folder(&w.data, Some(&w.a), &w.b, 1).unwrap();
        assert_eq!(registry_bytes(&w), None);
        assert_eq!(read_pointer(&w.data), Some(w.b.clone()));
    }

    #[test]
    fn shows_a_folder_on_the_list_that_is_in_use_once() {
        let w = world("ws-dedup");
        keep(&w.data, Some(&w.c), true, &w.a, 1).unwrap();
        keep(&w.data, Some(&w.c), true, &w.b, 1).unwrap();
        // As a switch stopped between the pointer and the last write of the list leaves it.
        let listing = list(&w.data, Some(&w.a)).unwrap();
        let others: Vec<_> = listing.others.iter().map(|f| f.path.clone()).collect();
        assert_eq!(others, vec![w.b.to_string_lossy().into_owned()]);
        assert_eq!(kind(forget(&w.data, Some(&w.a), &w.a)), FailureKind::Active);
    }

    #[test]
    fn reports_a_folder_on_the_list_that_is_gone_without_its_vault() {
        let w = world("ws-gone");
        keep(&w.data, Some(&w.a), true, &w.b, 1).unwrap();
        fs::remove_dir_all(&w.b).unwrap();
        let listing = list(&w.data, Some(&w.a)).unwrap();
        assert_eq!(listing.others.len(), 1);
        assert_eq!(listing.others[0].vault_id, None);
        assert_eq!(listing.others[0].name, "b");
    }

    #[test]
    fn serializes_failures_for_the_page() {
        let failure = Failure::already_kept(Path::new("/x"), A);
        assert_eq!(
            serde_json::to_value(&failure).unwrap(),
            serde_json::json!({ "kind": "already-kept", "folder": "/x", "vaultId": A })
        );
        assert_eq!(
            serde_json::to_value(Failure::of(FailureKind::RegistryUnreadable)).unwrap(),
            serde_json::json!({ "kind": "registry-unreadable" })
        );
    }
}
