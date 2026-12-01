use std::future::Future;
use std::path::PathBuf;
use std::time::Duration;

use tauri::{Emitter, Manager};
use tauri_plugin_updater::UpdaterExt;

pub const MANIFEST_FILE: &str = "deltas.json";
pub const EVENT_PROGRESS: &str = "update-progress";
const ARTIFACT_FILE: &str = "artifact.bin";
const VERSION_FILE: &str = "version";
const CACHE_DIR: &str = "updates";
const USER_AGENT: &str = "purerequest-updater";
const CONNECT_TIMEOUT: Duration = Duration::from_secs(30);
const READ_TIMEOUT: Duration = Duration::from_secs(60);
const NOT_FOUND: u16 = 404;

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct DeltaEntry {
    pub from_version: String,
    pub to_version: String,
    pub artifact: String,
    pub platforms: Vec<String>,
    pub patch: String,
    pub sha256: String,
    pub artifact_sha256: String,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DeltaManifest {
    pub version: String,
    pub patches: Vec<DeltaEntry>,
}

impl DeltaManifest {
    pub fn from_json(bytes: &[u8]) -> Result<Self, String> {
        serde_json::from_slice(bytes).map_err(|error| error.to_string())
    }

    pub fn select(&self, offered: &str, running: &str, artifact: &str) -> Option<&DeltaEntry> {
        if self.version != offered {
            return None;
        }
        self.patches.iter().find(|entry| {
            entry.from_version == running && entry.to_version == offered && entry.artifact == artifact
        })
    }
}

pub struct CacheLayout {
    dir: PathBuf,
}

impl CacheLayout {
    pub fn new(dir: impl Into<PathBuf>) -> Self {
        Self { dir: dir.into() }
    }

    pub fn base(&self, version: &str) -> Option<Vec<u8>> {
        let recorded = std::fs::read_to_string(self.dir.join(VERSION_FILE)).ok()?;
        if recorded.trim() != version.trim() {
            return None;
        }
        std::fs::read(self.dir.join(ARTIFACT_FILE)).ok()
    }

    pub fn store(&self, version: &str, bytes: &[u8]) -> std::io::Result<()> {
        std::fs::create_dir_all(&self.dir)?;
        let version_path = self.dir.join(VERSION_FILE);
        if version_path.exists() {
            std::fs::remove_file(&version_path)?;
        }
        std::fs::write(self.dir.join(ARTIFACT_FILE), bytes)?;
        std::fs::write(version_path, version.trim())
    }
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

pub fn apply_patch(base: &[u8], patch: &[u8]) -> Result<Vec<u8>, String> {
    let patcher = qbsdiff::Bspatch::new(patch).map_err(|error| error.to_string())?;
    let mut target = Vec::new();
    patcher
        .apply(base, std::io::Cursor::new(&mut target))
        .map_err(|error| error.to_string())?;
    Ok(target)
}

pub fn artifact_name(url: &str) -> String {
    url.split(['?', '#'])
        .next()
        .unwrap_or(url)
        .rsplit('/')
        .next()
        .unwrap_or_default()
        .to_string()
}

pub fn sibling_url(url: &str, name: &str) -> String {
    match url.rfind('/') {
        Some(index) => format!("{}/{name}", &url[..index]),
        None => name.to_string(),
    }
}

fn decode_base64_text(encoded: &str, what: &str) -> Result<String, String> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    STANDARD
        .decode(encoded.trim())
        .ok()
        .and_then(|raw| String::from_utf8(raw).ok())
        .ok_or_else(|| format!("{what} is not base64 text"))
}

pub fn verify_artifact(bytes: &[u8], signature: &str, pubkey: &str) -> Result<(), String> {
    let public_key = minisign_verify::PublicKey::decode(&decode_base64_text(pubkey, "public key")?)
        .map_err(|_| "public key is not a minisign key".to_string())?;
    let parsed = minisign_verify::Signature::decode(&decode_base64_text(signature, "signature")?)
        .map_err(|_| "signature is not a minisign signature".to_string())?;
    public_key
        .verify(bytes, &parsed, true)
        .map_err(|_| "signature does not match the patched artifact".to_string())
}

pub struct UpdateOffer {
    pub running: String,
    pub offered: String,
    pub download_url: String,
    pub signature: String,
}

enum Fallback {
    Miss(String),
    Failed(String),
}

fn failed(reason: &str, detail: impl std::fmt::Display) -> Fallback {
    Fallback::Failed(format!("{reason} error={:?}", detail.to_string()))
}

async fn download_bytes(
    client: &reqwest::Client,
    url: &str,
    progress: &(dyn Fn(u64, Option<u64>) + Send + Sync),
) -> Result<Vec<u8>, String> {
    let mut response = client.get(url).send().await.map_err(|error| error.to_string())?;
    if !response.status().is_success() {
        return Err(format!("status {}", response.status().as_u16()));
    }
    let total = response.content_length();
    let mut bytes = Vec::with_capacity(usize::try_from(total.unwrap_or(0)).unwrap_or(0));
    while let Some(chunk) = response.chunk().await.map_err(|error| error.to_string())? {
        bytes.extend_from_slice(&chunk);
        progress(bytes.len() as u64, total);
    }
    Ok(bytes)
}

async fn fetch_manifest(client: &reqwest::Client, url: &str) -> Result<DeltaManifest, Fallback> {
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|error| failed("manifest_unreachable", error))?;
    let status = response.status().as_u16();
    if status == NOT_FOUND {
        return Err(Fallback::Miss(format!("manifest_missing status={status}")));
    }
    if !response.status().is_success() {
        return Err(Fallback::Failed(format!("manifest_status status={status}")));
    }
    let body = response
        .bytes()
        .await
        .map_err(|error| failed("manifest_unreachable", error))?;
    DeltaManifest::from_json(&body).map_err(|error| failed("manifest_invalid", error))
}

async fn try_delta(
    offer: &UpdateOffer,
    pubkey: &str,
    cache: &CacheLayout,
    client: &reqwest::Client,
    progress: &(dyn Fn(u64, Option<u64>) + Send + Sync),
) -> Result<Vec<u8>, Fallback> {
    let base = cache
        .base(&offer.running)
        .ok_or_else(|| Fallback::Miss("no_base".to_string()))?;
    let manifest = fetch_manifest(client, &sibling_url(&offer.download_url, MANIFEST_FILE)).await?;
    if manifest.version != offer.offered {
        return Err(Fallback::Miss(format!("manifest_version version={}", manifest.version)));
    }
    let artifact = artifact_name(&offer.download_url);
    let entry = manifest
        .select(&offer.offered, &offer.running, &artifact)
        .cloned()
        .ok_or_else(|| Fallback::Miss(format!("no_entry artifact={artifact}")))?;
    let patch = download_bytes(client, &sibling_url(&offer.download_url, &entry.patch), progress)
        .await
        .map_err(|error| failed("patch_download", error))?;
    if sha256_hex(&patch) != entry.sha256 {
        return Err(Fallback::Failed(format!("patch_sha256 patch={}", entry.patch)));
    }
    let patch_bytes = patch.len();
    let patched = tokio::task::spawn_blocking(move || apply_patch(&base, &patch))
        .await
        .map_err(|error| failed("patch_apply", error))?
        .map_err(|error| failed("patch_apply", error))?;
    if sha256_hex(&patched) != entry.artifact_sha256 {
        return Err(Fallback::Failed(format!("artifact_sha256 artifact={artifact}")));
    }
    verify_artifact(&patched, &offer.signature, pubkey).map_err(|error| failed("signature", error))?;
    log::info!(
        "[update] delta from={} to={} patch_bytes={patch_bytes} artifact_bytes={}",
        offer.running,
        offer.offered,
        patched.len()
    );
    Ok(patched)
}

pub async fn obtain_artifact<F, Fut>(
    offer: &UpdateOffer,
    pubkey: &str,
    cache: &CacheLayout,
    client: &reqwest::Client,
    progress: &(dyn Fn(u64, Option<u64>) + Send + Sync),
    full: F,
) -> Result<Vec<u8>, String>
where
    F: FnOnce() -> Fut,
    Fut: Future<Output = Result<Vec<u8>, String>>,
{
    match try_delta(offer, pubkey, cache, client, progress).await {
        Ok(bytes) => return Ok(bytes),
        Err(Fallback::Miss(reason)) => log::info!(
            "[update] delta skipped reason={reason} running={} offered={}",
            offer.running,
            offer.offered
        ),
        Err(Fallback::Failed(reason)) => log::warn!(
            "[update] delta failed reason={reason} running={} offered={}",
            offer.running,
            offer.offered
        ),
    }
    full()
        .await
        .inspect(|bytes| {
            log::info!("[update] full download bytes={} offered={}", bytes.len(), offer.offered)
        })
        .inspect_err(|error| {
            log::error!("[update] full download failed reason={error:?} offered={}", offer.offered)
        })
}

pub fn cache_then_install(
    cache: &CacheLayout,
    version: &str,
    bytes: Vec<u8>,
    install: impl FnOnce(Vec<u8>) -> Result<(), String>,
) -> Result<(), String> {
    if let Err(error) = cache.store(version, &bytes) {
        log::warn!("[update] cache write failed reason={:?} version={version}", error.to_string());
    }
    log::info!("[update] install version={version} bytes={}", bytes.len());
    install(bytes)
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct UpdateSummary {
    pub version: String,
}

#[derive(Debug, Clone, serde::Serialize)]
struct UpdateProgress {
    downloaded: u64,
    total: Option<u64>,
}

fn updater_pubkey(app: &tauri::AppHandle) -> Result<String, String> {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|config| config.get("pubkey"))
        .and_then(|value| value.as_str())
        .map(str::to_owned)
        .ok_or_else(|| "no plugins.updater.pubkey in the app config".to_string())
}

async fn find_update(app: &tauri::AppHandle) -> Result<Option<tauri_plugin_updater::Update>, String> {
    app.updater()
        .map_err(|error| error.to_string())?
        .check()
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn update_check(app: tauri::AppHandle) -> Result<Option<UpdateSummary>, String> {
    log::info!("[update] check");
    let found = find_update(&app)
        .await
        .inspect_err(|error| log::error!("[update] check failed reason={error:?}"))?;
    match &found {
        Some(update) => log::info!("[update] check result=available version={}", update.version),
        None => log::info!("[update] check result=none"),
    }
    Ok(found.map(|update| UpdateSummary {
        version: update.version,
    }))
}

async fn install_update(app: &tauri::AppHandle) -> Result<(), String> {
    log::info!("[update] install requested");
    let update = find_update(app)
        .await?
        .ok_or_else(|| "no update available".to_string())?;
    let offer = UpdateOffer {
        running: update.current_version.clone(),
        offered: update.version.clone(),
        download_url: update.download_url.to_string(),
        signature: update.signature.clone(),
    };
    log::info!(
        "[update] install start running={} offered={} artifact={}",
        offer.running,
        offer.offered,
        artifact_name(&offer.download_url)
    );
    let cache_dir = app.path().app_data_dir().map_err(|error| error.to_string())?;
    let cache = CacheLayout::new(cache_dir.join(CACHE_DIR));
    let client = reqwest::Client::builder()
        .user_agent(USER_AGENT)
        .connect_timeout(CONNECT_TIMEOUT)
        .read_timeout(READ_TIMEOUT)
        .build()
        .map_err(|error| error.to_string())?;
    let emit = |downloaded: u64, total: Option<u64>| {
        let _ = app.emit(EVENT_PROGRESS, UpdateProgress { downloaded, total });
    };
    let full = || {
        let update = &update;
        let emit = &emit;
        async move {
            let mut downloaded = 0u64;
            update
                .download(
                    |chunk, total| {
                        downloaded += chunk as u64;
                        emit(downloaded, total);
                    },
                    || {},
                )
                .await
                .map_err(|error| error.to_string())
        }
    };
    let bytes = obtain_artifact(&offer, &updater_pubkey(app)?, &cache, &client, &emit, full).await?;
    cache_then_install(&cache, &offer.offered, bytes, |bytes| {
        update.install(bytes).map_err(|error| error.to_string())
    })
}

#[tauri::command]
pub async fn update_install(app: tauri::AppHandle) -> Result<(), String> {
    install_update(&app)
        .await
        .inspect(|_| log::info!("[update] install done"))
        .inspect_err(|error| log::error!("[update] install failed reason={error:?}"))
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::{Arc, Mutex};

    use log::Level;
    use sha2::{Digest, Sha256};
    use wiremock::matchers::{method, path};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    use super::*;
    use crate::command_logging_tests::{capture, records, unique};

    const FIXTURES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/test-fixtures/delta");
    const MSI: &str = "purerequest_0.1.4_x64_en-US.msi";
    const NSIS: &str = "purerequest_0.1.4_x64-setup.exe";
    const FULL: &[u8] = b"bytes of the full download";

    fn fixture(name: &str) -> Vec<u8> {
        std::fs::read(format!("{FIXTURES}/{name}")).unwrap()
    }

    fn fixture_text(name: &str) -> String {
        String::from_utf8(fixture(name)).unwrap().trim().to_string()
    }

    fn hex_sha256(bytes: &[u8]) -> String {
        Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
    }

    fn bsdiff(old: &[u8], new: &[u8]) -> Vec<u8> {
        let mut patch = Vec::new();
        qbsdiff::Bsdiff::new(old, new).compare(&mut patch).unwrap();
        patch
    }

    fn manifest(version: &str, from: &str, to: &str, artifact: &str) -> DeltaManifest {
        let json = serde_json::json!({
            "version": version,
            "patches": [{
                "from_version": from,
                "to_version": to,
                "artifact": artifact,
                "platforms": ["windows-x86_64", "windows-x86_64-msi"],
                "patch": format!("{artifact}.from-{from}.patch"),
                "sha256": "00",
                "artifact_sha256": "00"
            }]
        });
        DeltaManifest::from_json(&serde_json::to_vec(&json).unwrap()).expect("manifest should parse")
    }

    fn resolved(name: &str) -> String {
        format!("https://github.com/piotrzielinski1994/purerequest/releases/download/v0.1.4/{name}")
    }

    enum Base {
        Running,
        Tagged(&'static str),
        Empty,
    }

    struct Scenario {
        marker: String,
        server: MockServer,
        offer: UpdateOffer,
        pubkey: String,
        _cache_dir: tempfile::TempDir,
        cache: CacheLayout,
        new: Vec<u8>,
        patch: Vec<u8>,
    }

    impl Scenario {
        async fn new(label: &str, base: Base) -> Self {
            capture();
            let marker = unique(label);
            let server = MockServer::start().await;
            let running = format!("0.1.3-{marker}");
            let offered = format!("0.1.4-{marker}");
            let old = fixture("artifact-old.bin");
            let new = fixture("artifact-new.bin");
            let cache_dir = tempfile::tempdir().unwrap();
            let cache = CacheLayout::new(cache_dir.path().join("updates"));
            match base {
                Base::Running => cache.store(&running, &old).unwrap(),
                Base::Tagged(version) => cache.store(&format!("{version}-{marker}"), &old).unwrap(),
                Base::Empty => {}
            }
            let offer = UpdateOffer {
                running,
                download_url: format!("{}/releases/download/v{offered}/{NSIS}", server.uri()),
                offered,
                signature: fixture_text("artifact-new.bin.sig"),
            };
            let patch = bsdiff(&old, &new);
            Scenario {
                marker,
                server,
                offer,
                pubkey: fixture_text("test.pub"),
                _cache_dir: cache_dir,
                cache,
                new,
                patch,
            }
        }

        fn patch_name(&self) -> String {
            format!("{NSIS}.from-{}.patch", self.offer.running)
        }

        fn manifest_bytes(&self, patch: &[u8], artifact_sha256: &str) -> Vec<u8> {
            serde_json::to_vec(&serde_json::json!({
                "version": self.offer.offered,
                "patches": [{
                    "from_version": self.offer.running,
                    "to_version": self.offer.offered,
                    "artifact": NSIS,
                    "platforms": ["windows-x86_64-nsis"],
                    "patch": self.patch_name(),
                    "sha256": hex_sha256(patch),
                    "artifact_sha256": artifact_sha256
                }]
            }))
            .unwrap()
        }

        async fn serve(&self, name: &str, response: ResponseTemplate, times: u64) {
            Mock::given(method("GET"))
                .and(path(format!("/releases/download/v{}/{name}", self.offer.offered)))
                .respond_with(response)
                .expect(times)
                .mount(&self.server)
                .await;
        }

        async fn serve_manifest(&self, body: Vec<u8>) {
            self.serve("deltas.json", ResponseTemplate::new(200).set_body_bytes(body), 1)
                .await;
        }

        async fn serve_patch(&self, body: Vec<u8>) {
            let name = self.patch_name();
            self.serve(&name, ResponseTemplate::new(200).set_body_bytes(body), 1)
                .await;
        }

        async fn serve_valid_delta(&self) {
            self.serve_manifest(self.manifest_bytes(&self.patch, &hex_sha256(&self.new)))
                .await;
            self.serve_patch(self.patch.clone()).await;
        }

        async fn obtain(&self) -> (Result<Vec<u8>, String>, usize) {
            let calls = Arc::new(AtomicUsize::new(0));
            let counter = calls.clone();
            let progress = |_: u64, _: Option<u64>| {};
            let result = obtain_artifact(
                &self.offer,
                &self.pubkey,
                &self.cache,
                &reqwest::Client::new(),
                &progress,
                move || {
                    counter.fetch_add(1, Ordering::SeqCst);
                    async { Ok::<Vec<u8>, String>(FULL.to_vec()) }
                },
            )
            .await;
            (result, calls.load(Ordering::SeqCst))
        }

        fn lines(&self) -> Vec<(Level, String)> {
            records()
                .into_iter()
                .filter(|(_, message)| message.contains(&self.marker))
                .collect()
        }

        fn assert_full_download_with_one_reason(
            &self,
            outcome: (Result<Vec<u8>, String>, usize),
            level: Level,
            reason: &str,
        ) {
            let (result, full_calls) = outcome;
            assert_eq!(result.expect("the update should still get its bytes"), FULL.to_vec());
            assert_eq!(full_calls, 1, "the full download should run once");
            let reasons: Vec<(Level, String)> = self
                .lines()
                .into_iter()
                .filter(|(_, message)| message.starts_with("[update]") && message.contains("reason="))
                .collect();
            assert_eq!(reasons.len(), 1, "expected exactly one reason line, got {reasons:?}");
            assert_eq!(reasons[0].0, level, "wrong level for {reasons:?}");
            assert!(
                reasons[0].1.contains(&format!("reason={reason}")),
                "expected reason={reason}, got {reasons:?}"
            );
        }
    }

    // TC-006, AC-005 - behavior: an MSI entry is used only by an install whose resolved artifact is that MSI.
    #[test]
    fn should_select_the_msi_entry_only_if_the_resolved_url_names_the_msi() {
        let deltas = manifest("0.1.4", "0.1.3", "0.1.4", MSI);

        let for_nsis = deltas.select("0.1.4", "0.1.3", &artifact_name(&resolved(NSIS)));
        let for_msi = deltas.select("0.1.4", "0.1.3", &artifact_name(&resolved(MSI)));

        assert!(for_nsis.is_none(), "an NSIS install must not get the MSI patch");
        assert_eq!(for_msi.map(|entry| entry.artifact.as_str()), Some(MSI));
    }

    // TC-007, AC-005, AC-008 - behavior: an entry for another running version or a manifest for another offered version is not used.
    #[test]
    fn should_select_no_entry_if_the_running_or_offered_version_does_not_match() {
        let from_other_base = manifest("0.1.4", "0.1.3", "0.1.4", MSI);
        let for_other_release = manifest("0.1.5", "0.1.3", "0.1.5", MSI);

        assert!(from_other_base.select("0.1.4", "0.1.2", MSI).is_none());
        assert!(for_other_release.select("0.1.4", "0.1.3", MSI).is_none());
    }

    // TC-011, AC-009 - behavior: the cache keeps one base, tagged with the last stored version.
    #[test]
    fn should_return_only_the_latest_stored_base_if_two_versions_are_stored() {
        let dir = tempfile::tempdir().unwrap();
        let updates = dir.path().join("updates");
        let cache = CacheLayout::new(&updates);

        cache.store("0.1.3", b"bytes of 0.1.3").unwrap();
        cache.store("0.1.4", b"bytes of 0.1.4").unwrap();

        assert_eq!(cache.base("0.1.4"), Some(b"bytes of 0.1.4".to_vec()));
        assert_eq!(cache.base("0.1.3"), None);
        let mut files: Vec<String> = std::fs::read_dir(&updates)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().to_string_lossy().to_string())
            .collect();
        files.sort();
        assert_eq!(files, vec!["artifact.bin".to_string(), "version".to_string()]);
    }

    // TC-011, AC-009 - behavior: a version tag without its artifact is a miss.
    #[test]
    fn should_miss_if_the_version_file_exists_but_artifact_bin_is_missing() {
        let dir = tempfile::tempdir().unwrap();
        let updates = dir.path().join("updates");
        let cache = CacheLayout::new(&updates);
        cache.store("0.1.3", b"bytes of 0.1.3").unwrap();

        std::fs::remove_file(updates.join("artifact.bin")).unwrap();

        assert_eq!(cache.base("0.1.3"), None);
    }

    // TC-011, AC-009 - behavior: an artifact without its version tag (interrupted write) is a miss.
    #[test]
    fn should_miss_if_artifact_bin_exists_but_the_version_file_is_missing() {
        let dir = tempfile::tempdir().unwrap();
        let updates = dir.path().join("updates");
        let cache = CacheLayout::new(&updates);
        cache.store("0.1.3", b"bytes of 0.1.3").unwrap();

        std::fs::remove_file(updates.join("version")).unwrap();

        assert_eq!(cache.base("0.1.3"), None);
    }

    // AC-009 - behavior: the bytes about to be installed are already the cached base, tagged with the offered version, when the installer runs.
    #[test]
    fn should_hold_the_install_bytes_tagged_with_the_offered_version_if_the_installer_runs() {
        capture();
        let dir = tempfile::tempdir().unwrap();
        let cache = CacheLayout::new(dir.path().join("updates"));
        cache.store("0.1.3", b"bytes of 0.1.3").unwrap();
        let seen_in_cache = Mutex::new(None);

        let result = cache_then_install(&cache, "0.1.4", b"bytes of 0.1.4".to_vec(), |bytes| {
            *seen_in_cache.lock().unwrap() = Some((cache.base("0.1.4"), bytes));
            Ok(())
        });

        assert_eq!(result, Ok(()));
        let (cached, installed) = seen_in_cache.into_inner().unwrap().expect("install should run");
        assert_eq!(installed, b"bytes of 0.1.4".to_vec());
        assert_eq!(cached, Some(b"bytes of 0.1.4".to_vec()));
        assert_eq!(cache.base("0.1.3"), None);
    }

    // TC-012, AC-009 - behavior + side-effect-contract: a cache that cannot be written logs a warn line and the install still gets the bytes.
    #[test]
    fn should_warn_and_still_install_the_bytes_if_the_cache_dir_is_not_writable() {
        capture();
        let dir = tempfile::tempdir().unwrap();
        let blocked = dir.path().join("updates");
        std::fs::write(&blocked, b"a file where the cache dir should be").unwrap();
        let cache = CacheLayout::new(&blocked);
        let installed = Mutex::new(None);

        let result = cache_then_install(&cache, "0.1.4", b"bytes of 0.1.4".to_vec(), |bytes| {
            *installed.lock().unwrap() = Some(bytes);
            Ok(())
        });

        assert_eq!(result, Ok(()));
        assert_eq!(installed.into_inner().unwrap(), Some(b"bytes of 0.1.4".to_vec()));
        assert!(
            records().iter().any(|(level, message)| *level == Level::Warn
                && message.starts_with("[update]")
                && message.contains("cache")),
            "expected a warn [update] cache line, got {:?}",
            records()
        );
    }

    // TC-008, AC-006, AC-013 - behavior + side-effect-contract: a cached base and a usable entry give the new bytes from the patch alone, with one [update] delta line.
    #[tokio::test]
    async fn should_return_the_patched_artifact_without_the_full_download_if_base_and_entry_match() {
        let s = Scenario::new("tc008", Base::Running).await;
        s.serve_valid_delta().await;
        s.serve(NSIS, ResponseTemplate::new(200).set_body_bytes(FULL), 0).await;

        let (result, full_calls) = s.obtain().await;

        assert_eq!(result.expect("the delta path should succeed"), s.new);
        assert_eq!(full_calls, 0, "the full download must not run");
        let delta_lines: Vec<(Level, String)> = s
            .lines()
            .into_iter()
            .filter(|(_, message)| message.starts_with("[update] delta from="))
            .collect();
        assert_eq!(delta_lines.len(), 1, "expected one delta line, got {delta_lines:?}");
        let (level, line) = &delta_lines[0];
        assert_eq!(*level, Level::Info);
        for token in [
            format!("from={}", s.offer.running),
            format!("to={}", s.offer.offered),
            format!("patch_bytes={}", s.patch.len()),
            format!("artifact_bytes={}", s.new.len()),
        ] {
            assert!(line.contains(&token), "expected {token} in {line}");
        }
    }

    // TC-009, AC-007 - behavior + side-effect-contract: a patch whose sha256 differs from the entry is rejected with a warn and the full download runs.
    #[tokio::test]
    async fn should_warn_patch_sha256_and_use_the_full_download_if_the_patch_is_altered_by_one_byte() {
        let s = Scenario::new("tc009-patch", Base::Running).await;
        s.serve_manifest(s.manifest_bytes(&s.patch, &hex_sha256(&s.new))).await;
        let mut altered = s.patch.clone();
        let last = altered.len() - 1;
        altered[last] ^= 0x01;
        s.serve_patch(altered).await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Warn, "patch_sha256");
    }

    // TC-009, AC-007 - behavior + side-effect-contract: patched bytes whose sha256 differs from artifact_sha256 are not used.
    #[tokio::test]
    async fn should_warn_artifact_sha256_and_use_the_full_download_if_artifact_sha256_is_altered() {
        let s = Scenario::new("tc009-artifact", Base::Running).await;
        s.serve_manifest(s.manifest_bytes(&s.patch, &hex_sha256(b"some other artifact")))
            .await;
        s.serve_patch(s.patch.clone()).await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Warn, "artifact_sha256");
    }

    // TC-009, AC-007 - behavior + side-effect-contract: patched bytes signed by another key are not used.
    #[tokio::test]
    async fn should_warn_signature_and_use_the_full_download_if_the_signature_is_from_another_key() {
        let mut s = Scenario::new("tc009-signature", Base::Running).await;
        s.offer.signature = fixture_text("artifact-new.bin.other.sig");
        s.serve_valid_delta().await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Warn, "signature");
    }

    // TC-010, AC-008 - behavior + side-effect-contract: no cached base is an info miss.
    #[tokio::test]
    async fn should_log_an_info_miss_and_use_the_full_download_if_the_cache_is_empty() {
        let s = Scenario::new("tc010-empty", Base::Empty).await;
        Mock::given(method("GET"))
            .respond_with(ResponseTemplate::new(200).set_body_bytes(s.manifest_bytes(&s.patch, &hex_sha256(&s.new))))
            .mount(&s.server)
            .await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Info, "no_base");
    }

    // TC-010, AC-008 - behavior + side-effect-contract: a base tagged with another version is an info miss.
    #[tokio::test]
    async fn should_log_an_info_miss_and_use_the_full_download_if_the_cached_base_is_another_version() {
        let s = Scenario::new("tc010-stale", Base::Tagged("0.1.1")).await;
        Mock::given(method("GET"))
            .respond_with(ResponseTemplate::new(200).set_body_bytes(s.manifest_bytes(&s.patch, &hex_sha256(&s.new))))
            .mount(&s.server)
            .await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Info, "no_base");
    }

    // TC-010, TC-018, AC-008 - behavior + side-effect-contract: deltas.json not yet uploaded (404) is an info miss.
    #[tokio::test]
    async fn should_log_an_info_miss_and_use_the_full_download_if_deltas_json_is_404() {
        let s = Scenario::new("tc010-404", Base::Running).await;
        s.serve("deltas.json", ResponseTemplate::new(404), 1).await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Info, "manifest_missing");
    }

    // TC-010, AC-008 - behavior + side-effect-contract: a deltas.json that is not JSON is a warn error.
    #[tokio::test]
    async fn should_warn_and_use_the_full_download_if_deltas_json_is_not_json() {
        let s = Scenario::new("tc010-notjson", Base::Running).await;
        s.serve_manifest(b"not json".to_vec()).await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Warn, "manifest_invalid");
    }

    // TC-010, AC-008 - behavior + side-effect-contract: a patch download error (HTTP 500) is a warn error.
    #[tokio::test]
    async fn should_warn_and_use_the_full_download_if_the_patch_url_returns_500() {
        let s = Scenario::new("tc010-500", Base::Running).await;
        s.serve_manifest(s.manifest_bytes(&s.patch, &hex_sha256(&s.new))).await;
        let name = s.patch_name();
        s.serve(&name, ResponseTemplate::new(500), 1).await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Warn, "patch_download");
    }

    // TC-010, AC-008 - behavior + side-effect-contract: a patch that does not apply to the base is a warn error.
    #[tokio::test]
    async fn should_warn_and_use_the_full_download_if_the_patch_does_not_apply() {
        let s = Scenario::new("tc010-apply", Base::Running).await;
        let broken = b"this is not a bsdiff patch".to_vec();
        s.serve_manifest(s.manifest_bytes(&broken, &hex_sha256(&s.new))).await;
        s.serve_patch(broken).await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Warn, "patch_apply");
    }

    // TC-019, AC-013 - side-effect-contract: delta lines use the [update] area and never carry signature or key text.
    #[tokio::test]
    async fn should_write_only_update_lines_without_signature_or_key_text_if_a_delta_succeeds_or_fails_its_signature_check() {
        let ok = Scenario::new("tc019-ok", Base::Running).await;
        ok.serve_valid_delta().await;
        let mut bad = Scenario::new("tc019-bad", Base::Running).await;
        bad.offer.signature = fixture_text("artifact-new.bin.other.sig");
        bad.serve_valid_delta().await;

        let _ = ok.obtain().await;
        let _ = bad.obtain().await;

        let lines: Vec<(Level, String)> = ok.lines().into_iter().chain(bad.lines()).collect();
        assert!(lines.len() >= 2, "expected lines from both runs, got {lines:?}");
        let secrets = [
            fixture_text("artifact-new.bin.sig"),
            fixture_text("artifact-new.bin.other.sig"),
            fixture_text("test.pub"),
        ];
        for (_, line) in &lines {
            assert!(line.starts_with("[update] "), "line outside the [update] area: {line}");
            for secret in &secrets {
                assert!(!line.contains(secret.as_str()), "line leaks signature or key text: {line}");
            }
        }
    }

    // AC-008 - behavior + side-effect-contract: deltas.json for another release is an info miss.
    #[tokio::test]
    async fn should_log_an_info_miss_and_use_the_full_download_if_deltas_json_is_for_another_version() {
        let s = Scenario::new("ac008-version", Base::Running).await;
        let mut other: serde_json::Value =
            serde_json::from_slice(&s.manifest_bytes(&s.patch, &hex_sha256(&s.new))).unwrap();
        other["version"] = serde_json::json!(format!("9.9.9-{}", s.marker));
        s.serve_manifest(serde_json::to_vec(&other).unwrap()).await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Info, "manifest_version");
    }

    // AC-005, AC-008 - behavior + side-effect-contract: a manifest without an entry for the resolved artifact is an info miss.
    #[tokio::test]
    async fn should_log_an_info_miss_and_use_the_full_download_if_no_entry_names_the_resolved_artifact() {
        let mut s = Scenario::new("ac008-entry", Base::Running).await;
        s.offer.download_url = s.offer.download_url.replace(NSIS, MSI);
        s.serve_manifest(s.manifest_bytes(&s.patch, &hex_sha256(&s.new))).await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Info, "no_entry");
    }

    // AC-008 - behavior + side-effect-contract: a deltas.json HTTP error other than 404 is a warn error.
    #[tokio::test]
    async fn should_warn_and_use_the_full_download_if_deltas_json_returns_500() {
        let s = Scenario::new("ac008-status", Base::Running).await;
        s.serve("deltas.json", ResponseTemplate::new(500), 1).await;

        let outcome = s.obtain().await;

        s.assert_full_download_with_one_reason(outcome, Level::Warn, "manifest_status");
    }

    // AC-008 - behavior + side-effect-contract: when the full download fails too, the error reaches the caller with one error line.
    #[tokio::test]
    async fn should_return_the_error_and_log_it_if_the_full_download_fails_after_a_miss() {
        let s = Scenario::new("ac008-full", Base::Empty).await;
        let progress = |_: u64, _: Option<u64>| {};

        let result = obtain_artifact(
            &s.offer,
            &s.pubkey,
            &s.cache,
            &reqwest::Client::new(),
            &progress,
            || async { Err::<Vec<u8>, String>("connection reset".to_string()) },
        )
        .await;

        assert_eq!(result, Err("connection reset".to_string()));
        let errors: Vec<(Level, String)> = s
            .lines()
            .into_iter()
            .filter(|(level, _)| *level == Level::Error)
            .collect();
        assert_eq!(errors.len(), 1, "expected one error line, got {errors:?}");
        assert!(errors[0].1.contains("connection reset"), "got {errors:?}");
    }
}
