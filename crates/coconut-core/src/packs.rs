use crate::modrinth::{build_http_client, download_and_verify, fetch_compatible_version};
use chrono::Utc;
use napi::Result;
use serde::{Deserialize, Serialize};
use sha1::{Digest as Sha1Digest, Sha1};
use sha2::Sha512;
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use uuid::Uuid;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[napi_derive::napi(object)]
pub struct InstalledModInfo {
    pub id: String,
    pub name: String,
    pub file_name: String,
    pub enabled: bool,
    pub modrinth_project_id: Option<String>,
    pub modrinth_version_id: Option<String>,
    pub version_number: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[napi_derive::napi(object)]
pub struct PackManifest {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub mc_version: String,
    pub loader: String,
    pub loader_version: String,
    pub ram_mb: u32,
    pub jvm_args: Vec<String>,
    pub created_at: String,
    pub updated_at: String,
    pub mods: Vec<InstalledModInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[napi_derive::napi(object)]
pub struct CreatePackRequest {
    pub name: String,
    pub description: Option<String>,
    pub mc_version: String,
    pub loader: String,
    pub loader_version: Option<String>,
    pub ram_mb: Option<u32>,
}

#[derive(Debug, Serialize, Deserialize)]
struct MrpackIndex {
    #[serde(rename = "formatVersion")]
    format_version: u32,
    game: String,
    #[serde(rename = "versionId")]
    version_id: String,
    name: String,
    summary: Option<String>,
    files: Vec<MrpackFile>,
    dependencies: std::collections::HashMap<String, String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct MrpackFile {
    path: String,
    hashes: MrpackHashes,
    downloads: Vec<String>,
    #[serde(rename = "fileSize")]
    file_size: u64,
}

#[derive(Debug, Serialize, Deserialize)]
struct MrpackHashes {
    sha1: String,
    sha512: String,
}

pub fn packs_root(data_dir: &str) -> PathBuf {
    PathBuf::from(data_dir).join("packs")
}

pub fn pack_dir(data_dir: &str, pack_id: &str) -> PathBuf {
    packs_root(data_dir).join(pack_id)
}

fn manifest_path(data_dir: &str, pack_id: &str) -> PathBuf {
    pack_dir(data_dir, pack_id).join("coconut-pack.json")
}

pub fn create_pack(data_dir: &str, req: CreatePackRequest) -> Result<PackManifest> {
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let dir = pack_dir(data_dir, &id);
    fs::create_dir_all(dir.join("mods"))
        .map_err(|e| napi::Error::from_reason(format!("Failed to create pack dir: {e}")))?;

    let manifest = PackManifest {
        id: id.clone(),
        name: req.name,
        description: req.description,
        mc_version: req.mc_version,
        loader: req.loader.clone(),
        loader_version: req.loader_version.unwrap_or_else(|| "latest".to_string()),
        ram_mb: req.ram_mb.unwrap_or(4096),
        jvm_args: vec![
            "-XX:+UseG1GC".to_string(),
            "-XX:+UnlockExperimentalVMOptions".to_string(),
        ],
        created_at: now.clone(),
        updated_at: now,
        mods: Vec::new(),
    };

    save_manifest(data_dir, &manifest)?;
    Ok(manifest)
}

pub fn save_manifest(data_dir: &str, manifest: &PackManifest) -> Result<()> {
    let path = manifest_path(data_dir, &manifest.id);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| napi::Error::from_reason(format!("Create dir failed: {e}")))?;
    }
    let json = serde_json::to_string_pretty(manifest)
        .map_err(|e| napi::Error::from_reason(format!("Serialize failed: {e}")))?;
    fs::write(path, json)
        .map_err(|e| napi::Error::from_reason(format!("Write manifest failed: {e}")))?;
    Ok(())
}

pub fn load_manifest(data_dir: &str, pack_id: &str) -> Result<PackManifest> {
    let path = manifest_path(data_dir, pack_id);
    let raw = fs::read_to_string(path)
        .map_err(|e| napi::Error::from_reason(format!("Read manifest failed: {e}")))?;
    serde_json::from_str(&raw)
        .map_err(|e| napi::Error::from_reason(format!("Invalid manifest JSON: {e}")))
}

pub fn list_packs(data_dir: &str) -> Result<Vec<PackManifest>> {
    let root = packs_root(data_dir);
    if !root.exists() {
        return Ok(Vec::new());
    }
    let mut packs = Vec::new();
    let entries = fs::read_dir(root)
        .map_err(|e| napi::Error::from_reason(format!("Read packs dir failed: {e}")))?;
    for entry in entries.flatten() {
        let p = entry.path().join("coconut-pack.json");
        if p.exists() {
            if let Ok(raw) = fs::read_to_string(p) {
                if let Ok(m) = serde_json::from_str::<PackManifest>(&raw) {
                    packs.push(m);
                }
            }
        }
    }
    packs.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(packs)
}

pub fn delete_pack(data_dir: &str, pack_id: &str) -> Result<()> {
    let dir = pack_dir(data_dir, pack_id);
    if dir.exists() {
        fs::remove_dir_all(dir)
            .map_err(|e| napi::Error::from_reason(format!("Delete pack failed: {e}")))?;
    }
    Ok(())
}

pub fn toggle_mod(data_dir: &str, pack_id: &str, mod_id: &str, enabled: bool) -> Result<PackManifest> {
    let mut manifest = load_manifest(data_dir, pack_id)?;
    let mods_dir = pack_dir(data_dir, pack_id).join("mods");

    if let Some(m) = manifest.mods.iter_mut().find(|m| m.id == mod_id) {
        let old_path = mods_dir.join(&m.file_name);
        let new_file_name = if enabled {
            m.file_name.trim_end_matches(".disabled").to_string()
        } else if !m.file_name.ends_with(".disabled") {
            format!("{}.disabled", m.file_name)
        } else {
            m.file_name.clone()
        };

        if old_path.exists() && old_path != mods_dir.join(&new_file_name) {
            fs::rename(&old_path, mods_dir.join(&new_file_name))
                .map_err(|e| napi::Error::from_reason(format!("Rename mod failed: {e}")))?;
        }
        m.file_name = new_file_name;
        m.enabled = enabled;
    }

    manifest.updated_at = Utc::now().to_rfc3339();
    save_manifest(data_dir, &manifest)?;
    Ok(manifest)
}

pub async fn install_mod_with_deps(
    data_dir: &str,
    pack_id: &str,
    project_id: &str,
    title: &str,
) -> Result<PackManifest> {
    let mut manifest = load_manifest(data_dir, pack_id)?;
    let client = build_http_client()?;
    let mut visited: HashSet<String> = manifest
        .mods
        .iter()
        .filter_map(|m| m.modrinth_project_id.clone())
        .collect();

    let mut queue = vec![(project_id.to_string(), title.to_string())];
    let mods_dir = pack_dir(data_dir, pack_id).join("mods");

    while let Some((pid, pname)) = queue.pop() {
        if visited.contains(&pid) {
            continue;
        }
        visited.insert(pid.clone());

        let version =
            fetch_compatible_version(&client, &pid, &manifest.mc_version, &manifest.loader).await?;
        let primary_file = version
            .files
            .iter()
            .find(|f| f.primary)
            .or_else(|| version.files.first())
            .ok_or_else(|| napi::Error::from_reason("No files in Modrinth version"))?;

        let dest = mods_dir.join(&primary_file.filename);
        download_and_verify(
            &client,
            &primary_file.url,
            &dest,
            primary_file.hashes.sha512.as_deref(),
            primary_file.hashes.sha1.as_deref(),
        )
        .await?;

        manifest.mods.push(InstalledModInfo {
            id: Uuid::new_v4().to_string(),
            name: pname,
            file_name: primary_file.filename.clone(),
            enabled: true,
            modrinth_project_id: Some(pid.clone()),
            modrinth_version_id: Some(version.id.clone()),
            version_number: Some(version.version_number.clone()),
        });

        for dep in version.dependencies {
            if dep.dependency_type == "required" {
                if let Some(dep_pid) = dep.project_id {
                    if !visited.contains(&dep_pid) {
                        queue.push((dep_pid.clone(), dep_pid));
                    }
                }
            }
        }
    }

    manifest.updated_at = Utc::now().to_rfc3339();
    save_manifest(data_dir, &manifest)?;
    Ok(manifest)
}

pub fn export_mrpack(data_dir: &str, pack_id: &str, output_path: &str) -> Result<()> {
    let manifest = load_manifest(data_dir, pack_id)?;
    let p_dir = pack_dir(data_dir, pack_id);
    let mods_dir = p_dir.join("mods");

    let mut deps = std::collections::HashMap::new();
    deps.insert("minecraft".to_string(), manifest.mc_version.clone());
    if manifest.loader == "fabric" {
        deps.insert("fabric-loader".to_string(), manifest.loader_version.clone());
    }

    let index = MrpackIndex {
        format_version: 1,
        game: "minecraft".to_string(),
        version_id: "1.0.0".to_string(),
        name: manifest.name.clone(),
        summary: manifest.description.clone(),
        files: Vec::new(),
        dependencies: deps,
    };

    let out_file = File::create(output_path)
        .map_err(|e| napi::Error::from_reason(format!("Create mrpack failed: {e}")))?;
    let mut zip = ZipWriter::new(out_file);
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    let index_json = serde_json::to_string_pretty(&index)
        .map_err(|e| napi::Error::from_reason(format!("Index JSON failed: {e}")))?;
    zip.start_file("modrinth.index.json", options)
        .map_err(|e| napi::Error::from_reason(format!("Zip start failed: {e}")))?;
    zip.write_all(index_json.as_bytes())
        .map_err(|e| napi::Error::from_reason(format!("Zip write failed: {e}")))?;

    if mods_dir.exists() {
        for entry in fs::read_dir(&mods_dir).into_iter().flatten().flatten() {
            let path = entry.path();
            if path.is_file() {
                let file_name = entry.file_name().to_string_lossy().to_string();
                let mut buf = Vec::new();
                File::open(&path)
                    .and_then(|mut f| f.read_to_end(&mut buf))
                    .map_err(|e| napi::Error::from_reason(format!("Read mod failed: {e}")))?;
                zip.start_file(format!("overrides/mods/{file_name}"), options)
                    .map_err(|e| napi::Error::from_reason(format!("Zip mod start failed: {e}")))?;
                zip.write_all(&buf)
                    .map_err(|e| napi::Error::from_reason(format!("Zip mod write failed: {e}")))?;
            }
        }
    }

    zip.finish()
        .map_err(|e| napi::Error::from_reason(format!("Zip finish failed: {e}")))?;
    Ok(())
}

pub fn import_mrpack(data_dir: &str, mrpack_path: &str) -> Result<PackManifest> {
    let file = File::open(mrpack_path)
        .map_err(|e| napi::Error::from_reason(format!("Open mrpack failed: {e}")))?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| napi::Error::from_reason(format!("Invalid mrpack archive: {e}")))?;

    let index: MrpackIndex = {
        let mut idx_file = archive
            .by_name("modrinth.index.json")
            .map_err(|e| napi::Error::from_reason(format!("Missing modrinth.index.json: {e}")))?;
        let mut raw = String::new();
        idx_file
            .read_to_string(&mut raw)
            .map_err(|e| napi::Error::from_reason(format!("Read index failed: {e}")))?;
        serde_json::from_str(&raw)
            .map_err(|e| napi::Error::from_reason(format!("Parse index failed: {e}")))?
    };

    let mc_version = index
        .dependencies
        .get("minecraft")
        .cloned()
        .unwrap_or_else(|| "1.21.1".to_string());
    let (loader, loader_version) = if let Some(v) = index.dependencies.get("fabric-loader") {
        ("fabric".to_string(), v.clone())
    } else {
        ("vanilla".to_string(), "latest".to_string())
    };

    let mut manifest = create_pack(
        data_dir,
        CreatePackRequest {
            name: index.name,
            description: index.summary,
            mc_version,
            loader,
            loader_version: Some(loader_version),
            ram_mb: Some(4096),
        },
    )?;

    let p_dir = pack_dir(data_dir, &manifest.id);
    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| napi::Error::from_reason(format!("Zip entry error: {e}")))?;
        let name = entry.name().to_string();
        if let Some(rel) = name.strip_prefix("overrides/") {
            if rel.is_empty() || entry.is_dir() {
                continue;
            }
            let out_path = safe_join(&p_dir, rel)?;
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent)
                    .map_err(|e| napi::Error::from_reason(format!("Create override dir failed: {e}")))?;
            }
            let mut out = File::create(&out_path)
                .map_err(|e| napi::Error::from_reason(format!("Write override failed: {e}")))?;
            std::io::copy(&mut entry, &mut out)
                .map_err(|e| napi::Error::from_reason(format!("Copy override failed: {e}")))?;

            if rel.starts_with("mods/") && rel.ends_with(".jar") {
                let fname = Path::new(rel)
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string();
                manifest.mods.push(InstalledModInfo {
                    id: Uuid::new_v4().to_string(),
                    name: fname.trim_end_matches(".jar").to_string(),
                    file_name: fname,
                    enabled: true,
                    modrinth_project_id: None,
                    modrinth_version_id: None,
                    version_number: None,
                });
            }
        }
    }

    save_manifest(data_dir, &manifest)?;
    Ok(manifest)
}

fn safe_join(base: &Path, rel: &str) -> Result<PathBuf> {
    let rel_path = Path::new(rel);
    for comp in rel_path.components() {
        if matches!(comp, std::path::Component::ParentDir | std::path::Component::RootDir) {
            return Err(napi::Error::from_reason("Unsafe path traversal in archive"));
        }
    }
    Ok(base.join(rel_path))
}

#[allow(dead_code)]
fn compute_hashes(bytes: &[u8]) -> (String, String) {
    let mut s1 = Sha1::new();
    s1.update(bytes);
    let mut s512 = Sha512::new();
    s512.update(bytes);
    (hex::encode(s1.finalize()), hex::encode(s512.finalize()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pack_crud_and_mrpack_roundtrip() {
        let tmp = std::env::temp_dir().join(format!("coconut_test_{}", Uuid::new_v4()));
        let data_dir = tmp.to_string_lossy().to_string();

        let pack = create_pack(
            &data_dir,
            CreatePackRequest {
                name: "TestPack".to_string(),
                description: Some("My custom pack".to_string()),
                mc_version: "1.21.1".to_string(),
                loader: "fabric".to_string(),
                loader_version: Some("0.16.9".to_string()),
                ram_mb: Some(4096),
            },
        )
        .unwrap();

        let listed = list_packs(&data_dir).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].name, "TestPack");

        let mrpack_out = tmp.join("export.mrpack");
        export_mrpack(&data_dir, &pack.id, &mrpack_out.to_string_lossy()).unwrap();
        assert!(mrpack_out.exists());

        let imported = import_mrpack(&data_dir, &mrpack_out.to_string_lossy()).unwrap();
        assert_eq!(imported.name, "TestPack");
        assert_eq!(imported.mc_version, "1.21.1");

        let _ = fs::remove_dir_all(tmp);
    }

    #[test]
    fn blocks_zip_slip() {
        let base = PathBuf::from("/tmp/base");
        assert!(safe_join(&base, "../../etc/passwd").is_err());
    }
}
