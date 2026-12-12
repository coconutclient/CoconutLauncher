use crate::java::detect_java_installations;
use crate::packs::load_manifest;
use napi::bindgen_prelude::*;
use napi_derive::napi;
use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::collections::HashSet;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Arc;
use tokio::sync::Semaphore;

#[napi(object)]
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchPackRequest {
    pub pack_id: String,
    pub username: String,
    pub uuid: Option<String>,
    pub access_token: Option<String>,
    pub bundled_mod_path: Option<String>,
}

#[napi(object)]
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchPackResult {
    pub pid: u32,
    pub mc_version: String,
    pub loader: String,
    pub game_dir: String,
    pub main_class: String,
}

#[napi(object)]
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedLaunch {
    pub java_bin: String,
    pub args: Vec<String>,
    pub game_dir: String,
    pub mc_version: String,
    pub loader: String,
    pub main_class: String,
    pub pack_name: String,
}

#[derive(Debug, Deserialize)]
struct VersionManifest {
    versions: Vec<ManifestVersionEntry>,
}

#[derive(Debug, Deserialize)]
struct ManifestVersionEntry {
    id: String,
    url: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MojangVersionJson {
    main_class: String,
    #[serde(default)]
    asset_index: Option<AssetIndexInfo>,
    #[serde(default)]
    downloads: Option<VersionDownloads>,
    #[serde(default)]
    libraries: Vec<MojangLibrary>,
}

#[derive(Debug, Deserialize)]
struct AssetIndexInfo {
    id: String,
    url: String,
    sha1: Option<String>,
}

#[derive(Debug, Deserialize)]
struct VersionDownloads {
    client: Option<DownloadArtifact>,
}

#[derive(Debug, Deserialize)]
struct DownloadArtifact {
    url: String,
    sha1: Option<String>,
    path: Option<String>,
}

#[derive(Debug, Deserialize)]
struct MojangLibrary {
    name: String,
    #[serde(default)]
    downloads: Option<LibraryDownloads>,
    #[serde(default)]
    rules: Option<Vec<OsRule>>,
    #[serde(default)]
    natives: Option<serde_json::Map<String, serde_json::Value>>,
}

#[derive(Debug, Deserialize)]
struct LibraryDownloads {
    artifact: Option<DownloadArtifact>,
    classifiers: Option<serde_json::Map<String, serde_json::Value>>,
}

#[derive(Debug, Deserialize)]
struct OsRule {
    action: String,
    os: Option<RuleOs>,
}

#[derive(Debug, Deserialize)]
struct RuleOs {
    name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct FabricLoaderEntry {
    loader: FabricLoaderVersion,
}

#[derive(Debug, Deserialize)]
struct FabricLoaderVersion {
    version: String,
    stable: Option<bool>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FabricProfileJson {
    main_class: String,
    libraries: Vec<FabricLibrary>,
}

#[derive(Debug, Deserialize)]
struct FabricLibrary {
    name: String,
    url: String,
}

#[derive(Debug, Deserialize)]
struct AssetIndexJson {
    objects: serde_json::Map<String, serde_json::Value>,
}

fn current_os_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "osx"
    } else {
        "linux"
    }
}

fn rules_allow_current_os(rules: &Option<Vec<OsRule>>) -> bool {
    let Some(rules) = rules else {
        return true;
    };
    let os_name = current_os_name();
    let mut allowed = false;
    for rule in rules {
        let matches = match &rule.os {
            None => true,
            Some(os) => os.name.as_deref() == Some(os_name),
        };
        if matches {
            allowed = rule.action == "allow";
        }
    }
    allowed
}

fn verify_sha1(path: &Path, expected: &str) -> bool {
    let Ok(bytes) = fs::read(path) else {
        return false;
    };
    let mut hasher = Sha1::new();
    hasher.update(&bytes);
    let digest = hex::encode(hasher.finalize());
    digest.eq_ignore_ascii_case(expected)
}

async fn download_verified(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
    expected_sha1: Option<&str>,
) -> std::result::Result<(), String> {
    if dest.exists() {
        if let Some(sha) = expected_sha1 {
            if verify_sha1(dest, sha) {
                return Ok(());
            }
        } else {
            return Ok(());
        }
    }

    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("mkdir failed: {e}"))?;
    }

    for attempt in 0..3 {
        let res = async {
            let resp = client
                .get(url)
                .send()
                .await
                .map_err(|e| format!("GET {url} failed: {e:?}"))?;
            if !resp.status().is_success() {
                return Err(format!("GET {url} returned HTTP {}", resp.status()));
            }
            let bytes = resp
                .bytes()
                .await
                .map_err(|e| format!("read body {url} failed: {e:?}"))?;

            if let Some(sha) = expected_sha1 {
                let mut hasher = Sha1::new();
                hasher.update(&bytes);
                let actual = hex::encode(hasher.finalize());
                if !actual.eq_ignore_ascii_case(sha) {
                    return Err(format!(
                        "SHA1 mismatch for {url}: expected {sha}, got {actual}"
                    ));
                }
            }

            fs::write(dest, &bytes)
                .map_err(|e| format!("write {} failed: {e}", dest.display()))?;
            Ok(())
        }
        .await;

        match res {
            Ok(()) => return Ok(()),
            Err(err) if attempt < 2 => {
                let _ = err;
                tokio::time::sleep(std::time::Duration::from_millis(300 * (attempt + 1) as u64)).await;
            }
            Err(err) => return Err(err),
        }
    }
    Ok(())
}

fn maven_group_artifact(coords: &str) -> String {
    let parts: Vec<&str> = coords.split(':').collect();
    match (parts.first(), parts.get(1), parts.get(3)) {
        (Some(g), Some(a), Some(c)) => format!("{g}:{a}:{c}"),
        (Some(g), Some(a), None) => format!("{g}:{a}"),
        _ => coords.to_string(),
    }
}

fn upsert_classpath(entries: &mut Vec<(String, PathBuf)>, coords: &str, jar_path: PathBuf) {
    let key = maven_group_artifact(coords);
    if let Some(existing) = entries.iter_mut().find(|(k, _)| k == &key) {
        existing.1 = jar_path;
    } else {
        entries.push((key, jar_path));
    }
}

fn maven_coords_to_path(coords: &str) -> Option<String> {
    let parts: Vec<&str> = coords.split(':').collect();
    if parts.len() < 3 {
        return None;
    }
    let group = parts[0].replace('.', "/");
    let artifact = parts[1];
    let version = parts[2];
    let classifier = if parts.len() >= 4 {
        format!("-{}", parts[3])
    } else {
        String::new()
    };
    Some(format!(
        "{group}/{artifact}/{version}/{artifact}-{version}{classifier}.jar"
    ))
}

fn extract_natives_jar(jar_path: &Path, natives_dir: &Path) -> std::result::Result<(), String> {
    let file = fs::File::open(jar_path).map_err(|e| format!("open natives jar failed: {e}"))?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|e| format!("zip open failed: {e}"))?;
    fs::create_dir_all(natives_dir).map_err(|e| format!("mkdir natives failed: {e}"))?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| format!("zip entry: {e}"))?;
        let name = entry.name().to_string();
        if entry.is_dir() || name.starts_with("META-INF/") {
            continue;
        }
        if !(name.ends_with(".dll") || name.ends_with(".so") || name.ends_with(".dylib")) {
            continue;
        }
        let Some(file_name) = Path::new(&name).file_name() else {
            continue;
        };
        let out_path = natives_dir.join(file_name);
        let mut out_file =
            fs::File::create(&out_path).map_err(|e| format!("create native failed: {e}"))?;
        io::copy(&mut entry, &mut out_file).map_err(|e| format!("copy native failed: {e}"))?;
    }
    Ok(())
}

pub async fn prepare_launch(data_dir: &str, req: LaunchPackRequest) -> Result<PreparedLaunch> {
    let pack = load_manifest(data_dir, &req.pack_id)?;
    let root = PathBuf::from(data_dir);
    let pack_dir = root.join("packs").join(&pack.id);
    let mods_dir = pack_dir.join("mods");
    fs::create_dir_all(&mods_dir)
        .map_err(|e| Error::from_reason(format!("Pack-Verzeichnis Fehler: {e}")))?;

    let client = reqwest::Client::builder()
        .user_agent("CoconutClient/0.1.0 (https://coconutclient.dev)")
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(30))
        .pool_max_idle_per_host(8)
        .build()
        .map_err(|e| Error::from_reason(format!("HTTP-Client Fehler: {e}")))?;

    // 1. Resolve Mojang Version Manifest
    let manifest_url = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
    let manifest: VersionManifest = client
        .get(manifest_url)
        .send()
        .await
        .map_err(|e| Error::from_reason(format!("Mojang Manifest nicht erreichbar: {e}")))?
        .json()
        .await
        .map_err(|e| Error::from_reason(format!("Mojang Manifest ungültig: {e}")))?;

    let entry = manifest
        .versions
        .into_iter()
        .find(|v| v.id == pack.mc_version)
        .ok_or_else(|| {
            Error::from_reason(format!(
                "Version '{}' ist in Mojangs offiziellem Manifest nicht verfügbar. Nutze z. B. 1.21.4 oder 1.21.1 zum Starten.",
                pack.mc_version
            ))
        })?;

    let version_dir = root.join("versions").join(&pack.mc_version);
    let version_json_path = version_dir.join(format!("{}.json", pack.mc_version));
    download_verified(&client, &entry.url, &version_json_path, None)
        .await
        .map_err(Error::from_reason)?;

    let version_json_raw = fs::read_to_string(&version_json_path)
        .map_err(|e| Error::from_reason(format!("Version JSON lesen fehlgeschlagen: {e}")))?;
    let version_json: MojangVersionJson = serde_json::from_str(&version_json_raw)
        .map_err(|e| Error::from_reason(format!("Version JSON ungültig: {e}")))?;

    // 2. Download Client JAR
    let client_jar_path = version_dir.join(format!("{}.jar", pack.mc_version));
    if let Some(client_dl) = version_json.downloads.as_ref().and_then(|d| d.client.as_ref()) {
        download_verified(
            &client,
            &client_dl.url,
            &client_jar_path,
            client_dl.sha1.as_deref(),
        )
        .await
        .map_err(Error::from_reason)?;
    } else {
        return Err(Error::from_reason("Client-JAR Download-URL fehlt."));
    }

    // 3. Download Libraries & Natives
    let libs_dir = root.join("libraries");
    let natives_dir = root.join("natives").join(&pack.mc_version);
    fs::create_dir_all(&natives_dir)
        .map_err(|e| Error::from_reason(format!("Natives-Ordner Fehler: {e}")))?;

    let mut classpath_entries: Vec<(String, PathBuf)> = Vec::new();
    let os_name = current_os_name();

    for lib in &version_json.libraries {
        if !rules_allow_current_os(&lib.rules) {
            continue;
        }
        if let Some(downloads) = &lib.downloads {
            if let Some(artifact) = &downloads.artifact {
                let rel_path = artifact
                    .path
                    .clone()
                    .or_else(|| maven_coords_to_path(&lib.name));
                if let Some(rel) = rel_path {
                    let dest = libs_dir.join(&rel);
                    download_verified(&client, &artifact.url, &dest, artifact.sha1.as_deref())
                        .await
                        .map_err(Error::from_reason)?;
                    if lib.name.contains(":natives-") {
                        let _ = extract_natives_jar(&dest, &natives_dir);
                    }
                    upsert_classpath(&mut classpath_entries, &lib.name, dest);
                }
            }
            if let (Some(natives_map), Some(classifiers)) = (&lib.natives, &downloads.classifiers) {
                if let Some(classifier_key) = natives_map.get(os_name).and_then(|v| v.as_str()) {
                    let key = classifier_key.replace("${arch}", if cfg!(target_pointer_width = "64") { "64" } else { "32" });
                    if let Some(native_obj) = classifiers.get(&key) {
                        if let Ok(art) = serde_json::from_value::<DownloadArtifact>(native_obj.clone()) {
                            let rel = art.path.unwrap_or_else(|| format!("natives/{key}.jar"));
                            let dest = libs_dir.join(&rel);
                            download_verified(&client, &art.url, &dest, art.sha1.as_deref())
                                .await
                                .map_err(Error::from_reason)?;
                            extract_natives_jar(&dest, &natives_dir).map_err(Error::from_reason)?;
                        }
                    }
                }
            }
        }
    }

    // 4. Resolve Fabric Loader if loader == "fabric"
    let mut main_class = version_json.main_class.clone();
    if pack.loader.eq_ignore_ascii_case("fabric") {
        let fabric_list_url = format!(
            "https://meta.fabricmc.net/v2/versions/loader/{}",
            pack.mc_version
        );
        let loaders: Vec<FabricLoaderEntry> = client
            .get(&fabric_list_url)
            .send()
            .await
            .map_err(|e| Error::from_reason(format!("Fabric Meta Fehler: {e}")))?
            .json()
            .await
            .map_err(|e| Error::from_reason(format!("Fabric Loader-Liste ungültig: {e}")))?;

        let chosen = loaders
            .iter()
            .find(|l| l.loader.stable.unwrap_or(false))
            .or_else(|| loaders.first())
            .ok_or_else(|| {
                Error::from_reason(format!(
                    "Kein Fabric-Loader für Minecraft {} gefunden.",
                    pack.mc_version
                ))
            })?;

        let profile_url = format!(
            "https://meta.fabricmc.net/v2/versions/loader/{}/{}/profile/json",
            pack.mc_version, chosen.loader.version
        );
        let profile: FabricProfileJson = client
            .get(&profile_url)
            .send()
            .await
            .map_err(|e| Error::from_reason(format!("Fabric Profil Fehler: {e}")))?
            .json()
            .await
            .map_err(|e| Error::from_reason(format!("Fabric Profil ungültig: {e}")))?;

        main_class = profile.main_class;
        for flib in profile.libraries {
            if let Some(rel) = maven_coords_to_path(&flib.name) {
                let base_url = if flib.url.ends_with('/') {
                    flib.url.clone()
                } else {
                    format!("{}/", flib.url)
                };
                let full_url = format!("{base_url}{rel}");
                let dest = libs_dir.join(&rel);
                download_verified(&client, &full_url, &dest, None)
                    .await
                    .map_err(Error::from_reason)?;
                upsert_classpath(&mut classpath_entries, &flib.name, dest);
            }
        }

        // Ensure Fabric API is installed in mods/ if missing
        let has_fabric_api = fs::read_dir(&mods_dir)
            .ok()
            .into_iter()
            .flatten()
            .flatten()
            .any(|e| {
                let n = e.file_name().to_string_lossy().to_lowercase();
                n.contains("fabric-api") && n.ends_with(".jar")
            });
        if !has_fabric_api {
            let fapi_url = format!(
                "https://api.modrinth.com/v2/project/P7dR8mSH/version?game_versions=%5B%22{}%22%5D&loaders=%5B%22fabric%22%5D",
                pack.mc_version
            );
            if let Ok(resp) = client.get(&fapi_url).send().await {
                if let Ok(versions) = resp.json::<Vec<serde_json::Value>>().await {
                    if let Some(file_obj) = versions
                        .first()
                        .and_then(|v| v.get("files"))
                        .and_then(|f| f.as_array())
                        .and_then(|arr| arr.first())
                    {
                        if let Some(url) = file_obj.get("url").and_then(|u| u.as_str()) {
                            let fname = file_obj
                                .get("filename")
                                .and_then(|f| f.as_str())
                                .unwrap_or("fabric-api.jar");
                            let sha1 = file_obj
                                .get("hashes")
                                .and_then(|h| h.get("sha1"))
                                .and_then(|s| s.as_str());
                            let _ = download_verified(&client, url, &mods_dir.join(fname), sha1).await;
                        }
                    }
                }
            }
        }

        // Copy bundled Coconut Client Mod if present
        if let Some(mod_src) = &req.bundled_mod_path {
            let src_path = PathBuf::from(mod_src);
            if src_path.exists() {
                let target_mod = mods_dir.join("coconut-client-mod.jar");
                let _ = fs::copy(&src_path, &target_mod);
            }
        }
    }

    classpath_entries.push(("minecraft:client".to_string(), client_jar_path));

    // 5. Download Assets
    let assets_dir = root.join("assets");
    let asset_index_id = if let Some(idx_info) = &version_json.asset_index {
        let index_path = assets_dir
            .join("indexes")
            .join(format!("{}.json", idx_info.id));
        download_verified(&client, &idx_info.url, &index_path, idx_info.sha1.as_deref())
            .await
            .map_err(Error::from_reason)?;

        let idx_raw = fs::read_to_string(&index_path)
            .map_err(|e| Error::from_reason(format!("Asset-Index lesen fehlgeschlagen: {e}")))?;
        let idx_json: AssetIndexJson = serde_json::from_str(&idx_raw)
            .map_err(|e| Error::from_reason(format!("Asset-Index ungültig: {e}")))?;

        let sem = Arc::new(Semaphore::new(8));
        let mut tasks = Vec::new();
        for (_name, obj_val) in idx_json.objects {
            let Some(hash) = obj_val.get("hash").and_then(|v| v.as_str()).map(str::to_string) else {
                continue;
            };
            if hash.len() < 2 {
                continue;
            }
            let prefix = hash[0..2].to_string();
            let obj_path = assets_dir.join("objects").join(&prefix).join(&hash);
            if obj_path.exists() {
                continue;
            }
            let url = format!("https://resources.download.minecraft.net/{prefix}/{hash}");
            let client_c = client.clone();
            let sem_c = Arc::clone(&sem);
            tasks.push(tokio::spawn(async move {
                let _permit = sem_c.acquire().await.map_err(|e| e.to_string())?;
                download_verified(&client_c, &url, &obj_path, Some(&hash)).await
            }));
        }

        for task in tasks {
            let res = task
                .await
                .map_err(|e| Error::from_reason(format!("Asset-Task Fehler: {e}")))?;
            if let Err(err) = res {
                return Err(Error::from_reason(err));
            }
        }
        idx_info.id.clone()
    } else {
        "legacy".to_string()
    };

    // 6. Pick Java 21+ runtime
    let javas = detect_java_installations();
    let java_bin = javas
        .iter()
        .find(|j| j.major_version == 21)
        .or_else(|| javas.iter().find(|j| j.major_version >= 17))
        .or_else(|| javas.first())
        .map(|j| j.path.trim_start_matches(r"\\?\").to_string())
        .unwrap_or_else(|| "java".to_string());

    let sep = if cfg!(target_os = "windows") { ";" } else { ":" };
    let classpath = classpath_entries
        .iter()
        .map(|(_, p)| p.to_string_lossy().to_string())
        .collect::<Vec<_>>()
        .join(sep);

    let resolved = if req.access_token.is_none() || req.uuid.is_none() {
        crate::auth::resolve_active_launch_auth(data_dir).await
    } else {
        None
    };

    let (username, uuid, token) = if let Some((u, id, tok)) = resolved {
        (u, id, tok.unwrap_or_else(|| "0".to_string()))
    } else {
        let u = if req.username.trim().is_empty() {
            "Steve".to_string()
        } else {
            req.username.trim().to_string()
        };
        let id = req
            .uuid
            .unwrap_or_else(|| uuid::Uuid::new_v4().simple().to_string());
        let tok = req.access_token.unwrap_or_else(|| "0".to_string());
        (u, id, tok)
    };

    let mut args = vec![
        format!("-Xmx{}M", pack.ram_mb.max(1024)),
        "-Xms512M".to_string(),
        format!("-Djava.library.path={}", natives_dir.display()),
        "-cp".to_string(),
        classpath,
        main_class.clone(),
        "--username".to_string(),
        username,
        "--version".to_string(),
        format!("Coconut-{}", pack.mc_version),
        "--gameDir".to_string(),
        pack_dir.to_string_lossy().to_string(),
        "--assetsDir".to_string(),
        assets_dir.to_string_lossy().to_string(),
        "--assetIndex".to_string(),
        asset_index_id,
        "--uuid".to_string(),
        uuid,
        "--accessToken".to_string(),
        token,
        "--userType".to_string(),
        "msa".to_string(),
    ];
    for extra in &pack.jvm_args {
        if !extra.trim().is_empty() {
            args.insert(0, extra.clone());
        }
    }

    Ok(PreparedLaunch {
        java_bin,
        args,
        game_dir: pack_dir.to_string_lossy().to_string(),
        mc_version: pack.mc_version,
        loader: pack.loader,
        main_class,
        pack_name: pack.name,
    })
}

pub async fn launch_pack(data_dir: &str, req: LaunchPackRequest) -> Result<LaunchPackResult> {
    let prep = prepare_launch(data_dir, req).await?;
    let mut cmd = Command::new(&prep.java_bin);
    cmd.current_dir(&prep.game_dir)
        .args(&prep.args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    let child = cmd.spawn().map_err(|e| {
        Error::from_reason(format!(
            "Java-Prozess ({}) konnte nicht gestartet werden: {e}",
            prep.java_bin
        ))
    })?;

    Ok(LaunchPackResult {
        pid: child.id(),
        mc_version: prep.mc_version,
        loader: prep.loader,
        game_dir: prep.game_dir,
        main_class: prep.main_class,
    })
}
