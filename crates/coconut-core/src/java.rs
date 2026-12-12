use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[napi_derive::napi(object)]
pub struct JavaRuntimeInfo {
    pub path: String,
    pub version: String,
    pub major_version: u32,
}

pub fn detect_java_installations() -> Vec<JavaRuntimeInfo> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(java_home) = std::env::var("JAVA_HOME") {
        let exe = if cfg!(windows) { "javaw.exe" } else { "java" };
        candidates.push(PathBuf::from(java_home).join("bin").join(exe));
    }

    #[cfg(windows)]
    {
        for base in [
            r"C:\Program Files\Eclipse Adoptium",
            r"C:\Program Files\Java",
            r"C:\Program Files\Microsoft",
            r"C:\Program Files\Zulu",
        ] {
            if let Ok(entries) = std::fs::read_dir(base) {
                for entry in entries.flatten() {
                    candidates.push(entry.path().join("bin").join("javaw.exe"));
                }
            }
        }
    }

    // Fallback: PATH
    candidates.push(PathBuf::from(if cfg!(windows) { "java.exe" } else { "java" }));

    let mut found = Vec::new();
    for path in candidates {
        if let Some(info) = probe_java(&path) {
            if !found.iter().any(|x: &JavaRuntimeInfo| x.path == info.path) {
                found.push(info);
            }
        }
    }
    found
}

fn probe_java(path: &Path) -> Option<JavaRuntimeInfo> {
    let output = Command::new(path).arg("-version").output().ok()?;
    let stderr = String::from_utf8_lossy(&output.stderr);
    let stdout = String::from_utf8_lossy(&output.stdout);
    let combined = format!("{stderr}\n{stdout}");

    let version_line = combined.lines().find(|l| l.contains("version"))?;
    let version = version_line
        .split('"')
        .nth(1)
        .unwrap_or("unknown")
        .to_string();

    let major_version = parse_major_version(&version).unwrap_or(0);
    let canonical = std::fs::canonicalize(path)
        .unwrap_or_else(|_| path.to_path_buf())
        .to_string_lossy()
        .to_string();

    Some(JavaRuntimeInfo {
        path: canonical,
        version,
        major_version,
    })
}

pub fn parse_major_version(version: &str) -> Option<u32> {
    let mut parts = version.split('.');
    let first: u32 = parts.next()?.parse().ok()?;
    if first == 1 {
        parts.next()?.parse().ok()
    } else {
        Some(first)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_java_versions() {
        assert_eq!(parse_major_version("21.0.4"), Some(21));
        assert_eq!(parse_major_version("1.8.0_412"), Some(8));
        assert_eq!(parse_major_version("25.0.4.1"), Some(25));
    }
}
