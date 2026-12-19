use crate::{AiError, ProviderId};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs::{self, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
};
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct AiSettings {
    pub provider: Option<ProviderId>,
    pub model: Option<String>,
    pub base_url: Option<String>,
}
fn storage_error() -> AiError {
    AiError::Config("Unable to access AI settings or secret storage".into())
}
fn read<T: serde::de::DeserializeOwned + Default>(path: &Path) -> Result<T, AiError> {
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map_err(|_| AiError::Config("Corrupt AI settings or secret storage".into())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(T::default()),
        Err(_) => Err(storage_error()),
    }
}
impl AiSettings {
    pub fn load(path: impl AsRef<Path>) -> Result<Self, AiError> {
        read(path.as_ref())
    }
    pub fn save(&self, path: impl AsRef<Path>) -> Result<(), AiError> {
        atomic_save(path.as_ref(), self)
    }
}
static NEXT_TMP: AtomicU64 = AtomicU64::new(0);
fn atomic_save(path: &Path, value: &impl Serialize) -> Result<(), AiError> {
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    fs::create_dir_all(parent).map_err(|_| storage_error())?;
    let bytes = serde_json::to_vec_pretty(value).map_err(|_| storage_error())?;
    let (tmp, mut file) = loop {
        let tmp = parent.join(format!(
            ".ai-{}-{}.tmp",
            std::process::id(),
            NEXT_TMP.fetch_add(1, Ordering::Relaxed)
        ));
        let mut opts = OpenOptions::new();
        opts.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        match opts.open(&tmp) {
            Ok(file) => break (tmp, file),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return Err(storage_error()),
        }
    };
    let result = (|| {
        file.write_all(&bytes)?;
        file.sync_all()?;
        drop(file);
        match fs::rename(&tmp, path) {
            // Virtualised or redirected app-data folders can refuse an in-place rename
            // ("cannot move the file to a different disk drive"); copy over instead.
            Err(e) if e.kind() == std::io::ErrorKind::CrossesDevices => {
                fs::copy(&tmp, path).map(|_| ())?;
                fs::remove_file(&tmp)
            }
            other => other,
        }
    })();
    if result.is_err() {
        let _ = fs::remove_file(tmp);
    }
    result.map_err(|_| storage_error())
}
pub fn validate_key(key: &str) -> Result<String, AiError> {
    let key = key.trim();
    if key.is_empty()
        || key.chars().count() > 512
        || key.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err(AiError::Config(
            "API key must contain 1-512 characters with no whitespace or control characters".into(),
        ));
    }
    Ok(key.into())
}
pub trait SecretStore: Send + Sync {
    fn get(&self, p: ProviderId) -> Result<Option<String>, AiError>;
    fn set(&self, p: ProviderId, key: &str) -> Result<(), AiError>;
    fn delete(&self, p: ProviderId) -> Result<(), AiError>;
}
#[derive(Default)]
pub struct MemorySecretStore {
    keys: Mutex<HashMap<ProviderId, String>>,
}
impl MemorySecretStore {
    pub fn new() -> Self {
        Self::default()
    }
}
impl SecretStore for MemorySecretStore {
    fn get(&self, p: ProviderId) -> Result<Option<String>, AiError> {
        Ok(self
            .keys
            .lock()
            .map_err(|_| storage_error())?
            .get(&p)
            .cloned())
    }
    fn set(&self, p: ProviderId, key: &str) -> Result<(), AiError> {
        let key = validate_key(key)?;
        self.keys
            .lock()
            .map_err(|_| storage_error())?
            .insert(p, key);
        Ok(())
    }
    fn delete(&self, p: ProviderId) -> Result<(), AiError> {
        self.keys.lock().map_err(|_| storage_error())?.remove(&p);
        Ok(())
    }
}
pub struct FileSecretStore {
    path: PathBuf,
    lock: Mutex<()>,
}
impl FileSecretStore {
    pub fn new(dir: impl AsRef<Path>) -> Self {
        Self {
            path: dir.as_ref().join("ai-keys.json"),
            lock: Mutex::new(()),
        }
    }
}
impl SecretStore for FileSecretStore {
    fn get(&self, p: ProviderId) -> Result<Option<String>, AiError> {
        let _guard = self.lock.lock().map_err(|_| storage_error())?;
        let keys: HashMap<ProviderId, String> = read(&self.path)?;
        keys.get(&p).map(|k| validate_key(k)).transpose()
    }
    fn set(&self, p: ProviderId, key: &str) -> Result<(), AiError> {
        let key = validate_key(key)?;
        let _guard = self.lock.lock().map_err(|_| storage_error())?;
        let mut keys: HashMap<ProviderId, String> = read(&self.path)?;
        keys.insert(p, key);
        atomic_save(&self.path, &keys)
    }
    fn delete(&self, p: ProviderId) -> Result<(), AiError> {
        let _guard = self.lock.lock().map_err(|_| storage_error())?;
        let mut keys: HashMap<ProviderId, String> = read(&self.path)?;
        keys.remove(&p);
        atomic_save(&self.path, &keys)
    }
}
