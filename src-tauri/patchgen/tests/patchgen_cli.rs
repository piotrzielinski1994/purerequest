// Drives the patchgen CLI the way the Release workflow does
// (patchgen --old <dir> --new <dir> --out <dir>) and asserts only on the files
// it writes: deltas.json and the patch files.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use serde_json::{json, Value};
use sha2::{Digest, Sha256};

const OLD_VERSION: &str = "0.1.1";
const NEW_VERSION: &str = "0.1.2";

// (platform keys, old artifact name, new artifact name) as v2 tauri-action publishes them.
fn release_layout() -> Vec<(Vec<&'static str>, String, String)> {
    let named = |f: fn(&str) -> String| (f(OLD_VERSION), f(NEW_VERSION));
    let (nsis_old, nsis_new) = named(|v| format!("purerequest_{v}_x64-setup.exe"));
    let (msi_old, msi_new) = named(|v| format!("purerequest_{v}_x64_en-US.msi"));
    let (appimage_old, appimage_new) = named(|v| format!("purerequest_{v}_amd64.AppImage"));
    let (deb_old, deb_new) = named(|v| format!("purerequest_{v}_amd64.deb"));
    let (rpm_old, rpm_new) = named(|v| format!("purerequest-{v}-1.x86_64.rpm"));
    let tarball = "purerequest_universal.app.tar.gz".to_string();
    vec![
        (vec!["windows-x86_64-nsis"], nsis_old, nsis_new),
        (vec!["windows-x86_64", "windows-x86_64-msi"], msi_old, msi_new),
        (vec!["linux-x86_64", "linux-x86_64-appimage"], appimage_old, appimage_new),
        (vec!["linux-x86_64-deb"], deb_old, deb_new),
        (vec!["linux-x86_64-rpm"], rpm_old, rpm_new),
        (
            vec!["darwin-aarch64", "darwin-x86_64", "darwin-aarch64-app", "darwin-x86_64-app"],
            tarball.clone(),
            tarball,
        ),
    ]
}

fn fake_artifact(seed: &str, version: &str) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(8192);
    let mut state: u32 = seed.bytes().fold(2166136261, |h, b| (h ^ b as u32).wrapping_mul(16777619));
    for _ in 0..8192 {
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        bytes.push(state as u8);
    }
    bytes.extend_from_slice(format!("payload of {seed} at version {version}").as_bytes());
    if version == NEW_VERSION {
        bytes[100..140].copy_from_slice(&[0xAB; 40]);
    }
    bytes
}

fn write_release(dir: &Path, version: &str, entries: &[(Vec<&str>, String)]) {
    std::fs::create_dir_all(dir).unwrap();
    let mut platforms = serde_json::Map::new();
    for (keys, name) in entries {
        let url = format!(
            "https://github.com/piotrzielinski1994/purerequest/releases/download/v{version}/{name}"
        );
        for key in keys {
            platforms.insert(
                key.to_string(),
                json!({ "url": url, "signature": format!("sig-of-{name}") }),
            );
        }
        std::fs::write(dir.join(name), fake_artifact(keys[0], version)).unwrap();
    }
    let latest = json!({ "version": version, "notes": "", "pub_date": "2026-12-01T00:00:00Z", "platforms": platforms });
    std::fs::write(dir.join("latest.json"), serde_json::to_vec_pretty(&latest).unwrap()).unwrap();
}

fn run_patchgen(old: &Path, new: &Path, out: &Path) -> Output {
    Command::new(env!("CARGO_BIN_EXE_patchgen"))
        .arg("--old")
        .arg(old)
        .arg("--new")
        .arg(new)
        .arg("--out")
        .arg(out)
        .output()
        .expect("patchgen should start")
}

fn read_manifest(out: &Path) -> Value {
    let bytes = std::fs::read(out.join("deltas.json")).expect("deltas.json should be written");
    serde_json::from_slice(&bytes).expect("deltas.json should be valid JSON")
}

fn entries(manifest: &Value) -> Vec<Value> {
    manifest["patches"].as_array().expect("patches should be an array").clone()
}

fn platforms_of(entry: &Value) -> BTreeSet<String> {
    entry["platforms"]
        .as_array()
        .expect("platforms should be an array")
        .iter()
        .map(|key| key.as_str().unwrap().to_string())
        .collect()
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

fn files_in(dir: &Path) -> BTreeSet<String> {
    match std::fs::read_dir(dir) {
        Ok(read) => read
            .map(|entry| entry.unwrap().file_name().to_string_lossy().to_string())
            .collect(),
        Err(_) => BTreeSet::new(),
    }
}

struct Releases {
    _root: tempfile::TempDir,
    old: PathBuf,
    new: PathBuf,
    out: PathBuf,
}

fn releases(old_entries: &[(Vec<&str>, String)], new_entries: &[(Vec<&str>, String)]) -> Releases {
    let root = tempfile::tempdir().unwrap();
    let old = root.path().join("old");
    let new = root.path().join("new");
    let out = root.path().join("deltas");
    write_release(&old, OLD_VERSION, old_entries);
    write_release(&new, NEW_VERSION, new_entries);
    Releases { _root: root, old, new, out }
}

fn full_layout() -> (Vec<(Vec<&'static str>, String)>, Vec<(Vec<&'static str>, String)>) {
    let layout = release_layout();
    let old = layout.iter().map(|(keys, old, _)| (keys.clone(), old.clone())).collect();
    let new = layout.iter().map(|(keys, _, new)| (keys.clone(), new.clone())).collect();
    (old, new)
}

// TC-001, AC-001, AC-004 - behavior: one patch per distinct new artifact plus a deltas.json naming versions, artifacts and platform keys.
#[test]
fn should_write_six_patches_and_a_deltas_json_if_both_releases_list_all_six_artifact_kinds() {
    let (old_entries, new_entries) = full_layout();
    let r = releases(&old_entries, &new_entries);

    let output = run_patchgen(&r.old, &r.new, &r.out);

    assert!(output.status.success(), "patchgen failed: {output:?}");
    let manifest = read_manifest(&r.out);
    assert_eq!(manifest["version"], NEW_VERSION);
    let patches = entries(&manifest);
    assert_eq!(patches.len(), 6, "one entry per distinct artifact, got {patches:?}");
    let artifacts: BTreeSet<String> = patches
        .iter()
        .map(|entry| entry["artifact"].as_str().unwrap().to_string())
        .collect();
    let expected: BTreeSet<String> = new_entries.iter().map(|(_, name)| name.clone()).collect();
    assert_eq!(artifacts, expected);
    for entry in &patches {
        assert_eq!(entry["from_version"], OLD_VERSION);
        assert_eq!(entry["to_version"], NEW_VERSION);
        for field in ["patch", "sha256", "artifact_sha256"] {
            assert!(entry[field].is_string(), "entry lacks {field}: {entry}");
        }
        let patch = entry["patch"].as_str().unwrap();
        assert!(r.out.join(patch).is_file(), "patch file {patch} should be written");
    }
    let tarball = patches
        .iter()
        .find(|entry| entry["artifact"] == "purerequest_universal.app.tar.gz")
        .expect("the versionless macOS tarball gets an entry");
    let darwin: BTreeSet<String> =
        ["darwin-aarch64", "darwin-x86_64", "darwin-aarch64-app", "darwin-x86_64-app"]
            .iter()
            .map(|key| key.to_string())
            .collect();
    assert_eq!(platforms_of(tarball), darwin);
    let msi = patches
        .iter()
        .find(|entry| entry["artifact"] == format!("purerequest_{NEW_VERSION}_x64_en-US.msi"))
        .expect("the MSI gets an entry");
    let msi_keys: BTreeSet<String> = ["windows-x86_64", "windows-x86_64-msi"]
        .iter()
        .map(|key| key.to_string())
        .collect();
    assert_eq!(platforms_of(msi), msi_keys);
    let mut expected_files: BTreeSet<String> = patches
        .iter()
        .map(|entry| entry["patch"].as_str().unwrap().to_string())
        .collect();
    expected_files.insert("deltas.json".to_string());
    assert_eq!(files_in(&r.out), expected_files);
}

// TC-002, AC-003 - behavior: every patch applied to its base (paired by platform key) rebuilds the new artifact byte for byte.
#[test]
fn should_rebuild_each_new_artifact_with_matching_hashes_if_its_patch_is_applied_to_the_base() {
    let (old_entries, new_entries) = full_layout();
    let r = releases(&old_entries, &new_entries);
    let base_by_key: BTreeMap<&str, &String> = old_entries
        .iter()
        .flat_map(|(keys, name)| keys.iter().map(move |key| (*key, name)))
        .collect();

    let output = run_patchgen(&r.old, &r.new, &r.out);

    assert!(output.status.success(), "patchgen failed: {output:?}");
    let patches = entries(&read_manifest(&r.out));
    assert_eq!(patches.len(), 6);
    for entry in &patches {
        let artifact = entry["artifact"].as_str().unwrap();
        let first_key = platforms_of(entry).into_iter().next().unwrap();
        let base = std::fs::read(r.old.join(base_by_key[first_key.as_str()])).unwrap();
        let patch = std::fs::read(r.out.join(entry["patch"].as_str().unwrap())).unwrap();
        let mut rebuilt = Vec::new();
        qbsdiff::Bspatch::new(&patch)
            .expect("patch should parse as bsdiff")
            .apply(&base, &mut rebuilt)
            .expect("patch should apply to its base");
        let new_bytes = std::fs::read(r.new.join(artifact)).unwrap();

        assert_eq!(sha256_hex(&rebuilt), entry["artifact_sha256"].as_str().unwrap(), "{artifact}");
        assert_eq!(sha256_hex(&rebuilt), sha256_hex(&new_bytes), "{artifact}");
        assert_eq!(sha256_hex(&patch), entry["sha256"].as_str().unwrap(), "{artifact}");
    }
}

// TC-003, AC-001 - behavior: a platform key only the new release lists gets no entry; shared keys still do.
#[test]
fn should_skip_the_rpm_and_write_the_other_entries_if_the_old_release_has_no_rpm_key() {
    let (old_entries, new_entries) = full_layout();
    let old_without_rpm: Vec<_> = old_entries
        .into_iter()
        .filter(|(keys, _)| !keys.contains(&"linux-x86_64-rpm"))
        .collect();
    let r = releases(&old_without_rpm, &new_entries);

    let output = run_patchgen(&r.old, &r.new, &r.out);

    assert!(output.status.success(), "patchgen failed: {output:?}");
    let patches = entries(&read_manifest(&r.out));
    assert_eq!(patches.len(), 5, "got {patches:?}");
    assert!(patches.iter().all(|entry| !platforms_of(entry).contains("linux-x86_64-rpm")));
    assert!(patches
        .iter()
        .all(|entry| entry["artifact"] != format!("purerequest-{NEW_VERSION}-1.x86_64.rpm")));
}

// TC-004, AC-002 - behavior: no base latest.json means a clean exit and no output files.
#[test]
fn should_exit_0_and_write_nothing_if_the_old_release_has_no_latest_json() {
    let (old_entries, new_entries) = full_layout();
    let r = releases(&old_entries, &new_entries);
    std::fs::remove_file(r.old.join("latest.json")).unwrap();

    let output = run_patchgen(&r.old, &r.new, &r.out);

    assert!(output.status.success(), "patchgen should exit 0: {output:?}");
    assert!(!r.out.join("deltas.json").exists());
    assert!(files_in(&r.out).is_empty(), "no patch expected, got {:?}", files_in(&r.out));
}
