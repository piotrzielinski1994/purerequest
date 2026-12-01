use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

const LATEST_FILE: &str = "latest.json";
const MANIFEST_FILE: &str = "deltas.json";

#[derive(Deserialize)]
struct Latest {
    version: String,
    platforms: BTreeMap<String, Platform>,
}

#[derive(Deserialize)]
struct Platform {
    url: String,
}

#[derive(Serialize)]
struct DeltaEntry {
    from_version: String,
    to_version: String,
    artifact: String,
    platforms: Vec<String>,
    patch: String,
    sha256: String,
    artifact_sha256: String,
}

#[derive(Serialize)]
struct DeltaManifest {
    version: String,
    patches: Vec<DeltaEntry>,
}

struct Pair {
    artifact: String,
    base: String,
    platforms: Vec<String>,
}

struct Args {
    old: PathBuf,
    new: PathBuf,
    out: PathBuf,
}

fn artifact_name(url: &str) -> String {
    url.split(['?', '#'])
        .next()
        .unwrap_or(url)
        .rsplit('/')
        .next()
        .unwrap_or_default()
        .to_string()
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

fn pairs(old: &Latest, new: &Latest) -> Vec<Pair> {
    let base_by_key: BTreeMap<&str, String> = old
        .platforms
        .iter()
        .map(|(key, platform)| (key.as_str(), artifact_name(&platform.url)))
        .collect();
    let keys_by_artifact = new.platforms.iter().fold(
        BTreeMap::<String, Vec<&str>>::new(),
        |mut grouped, (key, platform)| {
            grouped
                .entry(artifact_name(&platform.url))
                .or_default()
                .push(key.as_str());
            grouped
        },
    );
    keys_by_artifact
        .into_iter()
        .filter_map(|(artifact, keys)| {
            let base = keys.iter().find_map(|key| base_by_key.get(key))?.clone();
            let platforms = keys
                .into_iter()
                .filter(|key| base_by_key.get(key) == Some(&base))
                .map(str::to_string)
                .collect();
            Some(Pair {
                artifact,
                base,
                platforms,
            })
        })
        .collect()
}

fn read_latest(dir: &Path) -> std::io::Result<Latest> {
    let bytes = std::fs::read(dir.join(LATEST_FILE))?;
    serde_json::from_slice(&bytes).map_err(std::io::Error::other)
}

fn diff(old: &[u8], new: &[u8]) -> std::io::Result<Vec<u8>> {
    let mut patch = Vec::new();
    qbsdiff::Bsdiff::new(old, new).compare(std::io::Cursor::new(&mut patch))?;
    Ok(patch)
}

fn write_patch(pair: Pair, old: &Latest, new: &Latest, args: &Args) -> std::io::Result<DeltaEntry> {
    let base = std::fs::read(args.old.join(&pair.base))?;
    let target = std::fs::read(args.new.join(&pair.artifact))?;
    let patch = diff(&base, &target)?;
    let name = format!("{}.from-{}.patch", pair.artifact, old.version);
    std::fs::write(args.out.join(&name), &patch)?;
    println!(
        "patch={name} from={} to={} patch_bytes={} artifact_bytes={} platforms={}",
        old.version,
        new.version,
        patch.len(),
        target.len(),
        pair.platforms.join(",")
    );
    Ok(DeltaEntry {
        from_version: old.version.clone(),
        to_version: new.version.clone(),
        artifact: pair.artifact,
        platforms: pair.platforms,
        patch: name,
        sha256: sha256_hex(&patch),
        artifact_sha256: sha256_hex(&target),
    })
}

fn run(args: &Args) -> std::io::Result<Option<DeltaManifest>> {
    let new = read_latest(&args.new)?;
    if !args.old.join(LATEST_FILE).is_file() {
        println!("no {LATEST_FILE} in {}", args.old.display());
        return Ok(None);
    }
    let old = read_latest(&args.old)?;
    let shared = pairs(&old, &new);
    if shared.is_empty() {
        println!("no platform key shared by {} and {}", old.version, new.version);
        return Ok(None);
    }
    std::fs::create_dir_all(&args.out)?;
    let patches = shared
        .into_iter()
        .map(|pair| write_patch(pair, &old, &new, args))
        .collect::<std::io::Result<Vec<_>>>()?;
    let manifest = DeltaManifest {
        version: new.version.clone(),
        patches,
    };
    let json = serde_json::to_vec_pretty(&manifest).map_err(std::io::Error::other)?;
    std::fs::write(args.out.join(MANIFEST_FILE), json)?;
    Ok(Some(manifest))
}

fn parse_args() -> Result<Args, String> {
    let raw: Vec<String> = std::env::args().skip(1).collect();
    let value = |flag: &str| {
        raw.iter()
            .position(|arg| arg == flag)
            .and_then(|index| raw.get(index + 1))
            .map(PathBuf::from)
            .ok_or_else(|| format!("missing {flag} <dir>"))
    };
    Ok(Args {
        old: value("--old")?,
        new: value("--new")?,
        out: value("--out")?,
    })
}

fn main() -> ExitCode {
    let outcome = parse_args().and_then(|args| run(&args).map_err(|error| error.to_string()));
    match outcome {
        Ok(_) => ExitCode::SUCCESS,
        Err(reason) => {
            eprintln!("patchgen: {reason}");
            ExitCode::FAILURE
        }
    }
}
