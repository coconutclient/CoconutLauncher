use napi::Result;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sha1::{Digest as Sha1Digest, Sha1};
use sha2::Sha512;
use std::path::Path;

const MODRINTH_API_BASE: &str = "https://api.modrinth.com/v2";
const USER_AGENT: &str = "CoconutClient/0.1.0 (https://github.com/coconut-client)";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[napi_derive::napi(object)]
pub struct ModrinthHit {
    pub project_id: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub author: String,
    pub downloads: u32,
    pub icon_url: Option<String>,
    pub project_type: String,
    pub categories: Vec<String>,
    pub versions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[napi_derive::napi(object)]
pub struct ModrinthSearchResponse {
    pub hits: Vec<ModrinthHit>,
    pub total_hits: u32,
    pub offset: u32,
    pub limit: u32,
}

#[derive(Debug, Deserialize)]
struct ApiSearchResponse {
    hits: Vec<ApiHit>,
    total_hits: u32,
    offset: u32,
    limit: u32,
}

#[derive(Debug, Deserialize)]
struct ApiHit {
    project_id: String,
    slug: String,
    title: String,
    description: String,
    author: String,
    downloads: u32,
    icon_url: Option<String>,
    project_type: String,
    categories: Option<Vec<String>>,
    versions: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct ApiVersion {
    pub id: String,
    pub project_id: String,
    pub version_number: String,
    pub files: Vec<ApiVersionFile>,
    pub dependencies: Vec<ApiDependency>,
}

#[derive(Debug, Deserialize)]
pub struct ApiVersionFile {
    pub hashes: ApiHashes,
    pub url: String,
    pub filename: String,
    pub primary: bool,
}

#[derive(Debug, Deserialize)]
pub struct ApiHashes {
    pub sha512: Option<String>,
    pub sha1: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ApiDependency {
    pub project_id: Option<String>,
    pub version_id: Option<String>,
    pub dependency_type: String,
}

pub fn build_http_client() -> Result<Client> {
    Client::builder()
        .user_agent(USER_AGENT)
        .build()
        .map_err(|e| napi::Error::from_reason(format!("HTTP client error: {e}")))
}

pub fn build_facets(
    project_type: Option<&str>,
    mc_version: Option<&str>,
    loader: Option<&str>,
) -> Option<String> {
    let mut groups: Vec<Vec<String>> = Vec::new();
    if let Some(pt) = project_type.filter(|s| !s.is_empty()) {
        groups.push(vec![format!("project_type:{pt}")]);
    }
    if let Some(mc) = mc_version.filter(|s| !s.is_empty()) {
        groups.push(vec![format!("versions:{mc}")]);
    }
    if let Some(ld) = loader.filter(|s| !s.is_empty() && *s != "vanilla") {
        groups.push(vec![format!("categories:{ld}")]);
    }
    if groups.is_empty() {
        None
    } else {
        serde_json::to_string(&groups).ok()
    }
}

pub async fn search_projects(
    query: String,
    project_type: Option<String>,
    mc_version: Option<String>,
    loader: Option<String>,
    limit: Option<u32>,
    offset: Option<u32>,
) -> Result<ModrinthSearchResponse> {
    let client = build_http_client()?;
    let limit = limit.unwrap_or(20).min(100);
    let offset = offset.unwrap_or(0);

    let mut params: Vec<(&str, String)> = vec![
        ("query", query),
        ("limit", limit.to_string()),
        ("offset", offset.to_string()),
    ];
    if let Some(facets) = build_facets(
        project_type.as_deref(),
        mc_version.as_deref(),
        loader.as_deref(),
    ) {
        params.push(("facets", facets));
    }

    let resp = client
        .get(format!("{MODRINTH_API_BASE}/search"))
        .query(&params)
        .send()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Modrinth search failed: {e}")))?;

    if !resp.status().is_success() {
        return Err(napi::Error::from_reason(format!(
            "Modrinth API returned {}",
            resp.status()
        )));
    }

    let parsed: ApiSearchResponse = resp
        .json()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Invalid Modrinth JSON: {e}")))?;

    Ok(ModrinthSearchResponse {
        hits: parsed
            .hits
            .into_iter()
            .map(|h| ModrinthHit {
                project_id: h.project_id,
                slug: h.slug,
                title: h.title,
                description: h.description,
                author: h.author,
                downloads: h.downloads,
                icon_url: h.icon_url,
                project_type: h.project_type,
                categories: h.categories.unwrap_or_default(),
                versions: h.versions.unwrap_or_default(),
            })
            .collect(),
        total_hits: parsed.total_hits,
        offset: parsed.offset,
        limit: parsed.limit,
    })
}

pub async fn fetch_compatible_version(
    client: &Client,
    project_id: &str,
    mc_version: &str,
    loader: &str,
) -> Result<ApiVersion> {
    let loaders_json = serde_json::to_string(&[loader]).unwrap_or_else(|_| "[]".to_string());
    let versions_json = serde_json::to_string(&[mc_version]).unwrap_or_else(|_| "[]".to_string());

    let resp = client
        .get(format!("{MODRINTH_API_BASE}/project/{project_id}/version"))
        .query(&[
            ("loaders", loaders_json),
            ("game_versions", versions_json),
        ])
        .send()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Version fetch failed: {e}")))?;

    if !resp.status().is_success() {
        return Err(napi::Error::from_reason(format!(
            "Modrinth version API returned {}",
            resp.status()
        )));
    }

    let versions: Vec<ApiVersion> = resp
        .json()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Invalid version JSON: {e}")))?;

    versions.into_iter().next().ok_or_else(|| {
        napi::Error::from_reason(format!(
            "No compatible version found for {project_id} ({mc_version}, {loader})"
        ))
    })
}

pub async fn download_and_verify(
    client: &Client,
    url: &str,
    dest: &Path,
    expected_sha512: Option<&str>,
    expected_sha1: Option<&str>,
) -> Result<()> {
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Download failed: {e}")))?;

    if !resp.status().is_success() {
        return Err(napi::Error::from_reason(format!(
            "Download HTTP {}",
            resp.status()
        )));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Read bytes failed: {e}")))?;

    if let Some(expected) = expected_sha512 {
        let mut hasher = Sha512::new();
        hasher.update(&bytes);
        let actual = hex::encode(hasher.finalize());
        if actual != expected {
            return Err(napi::Error::from_reason("SHA512 hash mismatch"));
        }
    } else if let Some(expected) = expected_sha1 {
        let mut hasher = Sha1::new();
        hasher.update(&bytes);
        let actual = hex::encode(hasher.finalize());
        if actual != expected {
            return Err(napi::Error::from_reason("SHA1 hash mismatch"));
        }
    }

    if let Some(parent) = dest.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| napi::Error::from_reason(format!("Create dir failed: {e}")))?;
    }

    tokio::fs::write(dest, &bytes)
        .await
        .map_err(|e| napi::Error::from_reason(format!("Write file failed: {e}")))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_modrinth_facets() {
        let facets = build_facets(Some("mod"), Some("1.21.1"), Some("fabric")).unwrap();
        assert!(facets.contains("project_type:mod"));
        assert!(facets.contains("versions:1.21.1"));
        assert!(facets.contains("categories:fabric"));
    }

    #[test]
    fn skips_vanilla_loader_facet() {
        let facets = build_facets(Some("mod"), None, Some("vanilla")).unwrap();
        assert!(!facets.contains("categories:vanilla"));
    }
}
