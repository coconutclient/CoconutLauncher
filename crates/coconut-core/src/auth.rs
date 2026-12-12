use keyring::Entry;
use napi::Result;
use napi_derive::napi;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const SERVICE_NAME: &str = "dev.coconutclient.launcher";
// Public Minecraft OAuth2 Client ID (Prism Launcher / open-source launcher compatible)
const MS_CLIENT_ID: &str = "c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb";
const MS_SCOPE: &str = "XboxLive.signin offline_access";

#[napi(object)]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceCodeResponse {
    pub user_code: String,
    pub device_code: String,
    pub verification_uri: String,
    pub expires_in: u32,
    pub interval: u32,
}

#[napi(object)]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountSummary {
    pub id: String,
    pub username: String,
    pub uuid: String,
    pub account_type: String,
    pub is_active: bool,
}

#[napi(object)]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PollAuthResult {
    pub status: String, // "pending" | "ok" | "error"
    pub error: Option<String>,
    pub account: Option<AccountSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredAccount {
    id: String,
    username: String,
    uuid: String,
    account_type: String,
    is_active: bool,
    expires_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredSecrets {
    refresh_token: String,
    mc_access_token: String,
}

#[derive(Debug, Deserialize)]
struct MsDeviceResp {
    user_code: String,
    device_code: String,
    verification_uri: String,
    expires_in: u32,
    interval: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct MsTokenResp {
    access_token: Option<String>,
    refresh_token: Option<String>,
    error: Option<String>,
    error_description: Option<String>,
}

#[derive(Debug, Deserialize)]
struct XblDisplayClaims {
    xui: Vec<XblXui>,
}

#[derive(Debug, Deserialize)]
struct XblXui {
    uhs: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XblResponse {
    token: String,
    display_claims: XblDisplayClaims,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XstsError {
    x_err: Option<u64>,
    message: Option<String>,
}

#[derive(Debug, Deserialize)]
struct McLoginResp {
    access_token: String,
    expires_in: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct McProfileResp {
    id: String,
    name: String,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn accounts_file(data_dir: &str) -> PathBuf {
    Path::new(data_dir).join("accounts.json")
}

fn load_accounts(data_dir: &str) -> Vec<StoredAccount> {
    let path = accounts_file(data_dir);
    let Ok(raw) = fs::read_to_string(path) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn save_accounts(data_dir: &str, accounts: &[StoredAccount]) -> Result<()> {
    let path = accounts_file(data_dir);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| napi::Error::from_reason(format!("Create data dir failed: {e}")))?;
    }
    let body = serde_json::to_string_pretty(accounts)
        .map_err(|e| napi::Error::from_reason(format!("Serialize accounts failed: {e}")))?;
    fs::write(path, body)
        .map_err(|e| napi::Error::from_reason(format!("Write accounts.json failed: {e}")))?;
    Ok(())
}

fn token_file_path(data_dir: &str, account_id: &str) -> PathBuf {
    let safe_id: String = account_id
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
        .collect();
    Path::new(data_dir).join("tokens").join(format!("{safe_id}.json"))
}

pub fn store_secret_with_dir(data_dir: &str, account_id: &str, secret: &str) -> Result<()> {
    let path = token_file_path(data_dir, account_id);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| napi::Error::from_reason(format!("Create tokens dir failed: {e}")))?;
    }
    fs::write(&path, secret)
        .map_err(|e| napi::Error::from_reason(format!("Write token file failed: {e}")))?;
    let _ = store_secret(account_id, secret);
    Ok(())
}

pub fn get_secret_with_dir(data_dir: &str, account_id: &str) -> Result<Option<String>> {
    let path = token_file_path(data_dir, account_id);
    if path.exists() {
        if let Ok(raw) = fs::read_to_string(&path) {
            if !raw.trim().is_empty() {
                return Ok(Some(raw));
            }
        }
    }
    get_secret(account_id)
}

pub fn delete_secret_with_dir(data_dir: &str, account_id: &str) -> Result<()> {
    let path = token_file_path(data_dir, account_id);
    if path.exists() {
        let _ = fs::remove_file(&path);
    }
    delete_secret(account_id)
}

pub fn store_secret(account_id: &str, secret: &str) -> Result<()> {
    let entry = Entry::new(SERVICE_NAME, account_id)
        .map_err(|e| napi::Error::from_reason(format!("Keyring init failed: {e}")))?;
    entry
        .set_password(secret)
        .map_err(|e| napi::Error::from_reason(format!("Keyring write failed: {e}")))?;
    Ok(())
}

pub fn get_secret(account_id: &str) -> Result<Option<String>> {
    let entry = Entry::new(SERVICE_NAME, account_id)
        .map_err(|e| napi::Error::from_reason(format!("Keyring init failed: {e}")))?;
    match entry.get_password() {
        Ok(val) => Ok(Some(val)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(napi::Error::from_reason(format!("Keyring read failed: {e}"))),
    }
}

pub fn delete_secret(account_id: &str) -> Result<()> {
    let entry = Entry::new(SERVICE_NAME, account_id)
        .map_err(|e| napi::Error::from_reason(format!("Keyring init failed: {e}")))?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(napi::Error::from_reason(format!("Keyring delete failed: {e}"))),
    }
}

fn http_client() -> Result<reqwest::Client> {
    reqwest::Client::builder()
        .user_agent("CoconutClient/0.1.0")
        .build()
        .map_err(|e| napi::Error::from_reason(format!("HTTP client init failed: {e}")))
}

pub async fn start_microsoft_login() -> Result<DeviceCodeResponse> {
    let client = http_client()?;
    let resp = client
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode")
        .form(&[("client_id", MS_CLIENT_ID), ("scope", MS_SCOPE)])
        .send()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Microsoft Device-Code Anfrage fehlgeschlagen: {e}")))?;

    if !resp.status().is_success() {
        let txt = resp.text().await.unwrap_or_default();
        return Err(napi::Error::from_reason(format!("Microsoft Device-Code Fehler: {txt}")));
    }

    let parsed: MsDeviceResp = resp
        .json()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Ungültige Device-Code Antwort: {e}")))?;

    Ok(DeviceCodeResponse {
        user_code: parsed.user_code,
        device_code: parsed.device_code,
        verification_uri: parsed.verification_uri,
        expires_in: parsed.expires_in,
        interval: parsed.interval.unwrap_or(5),
    })
}

async fn exchange_ms_to_minecraft(
    client: &reqwest::Client,
    ms_access_token: &str,
    rps_prefix: &str,
) -> std::result::Result<(String, String, String, u64), String> {
    // 1. Xbox Live User Auth
    let xbl_resp = client
        .post("https://user.auth.xboxlive.com/user/authenticate")
        .json(&json!({
            "Properties": {
                "AuthMethod": "RPS",
                "SiteName": "user.auth.xboxlive.com",
                "RpsTicket": format!("{rps_prefix}{ms_access_token}")
            },
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(|e| format!("Xbox Live Auth fehlgeschlagen: {e}"))?;

    if !xbl_resp.status().is_success() {
        let status = xbl_resp.status();
        let body = xbl_resp.text().await.unwrap_or_default();
        return Err(format!("Xbox Live Auth Fehler ({status}): {body}"));
    }

    let xbl: XblResponse = xbl_resp
        .json()
        .await
        .map_err(|e| format!("Xbox Live Antwort ungültig: {e}"))?;
    let uhs = xbl
        .display_claims
        .xui
        .first()
        .map(|x| x.uhs.clone())
        .ok_or_else(|| "Xbox Userhash (uhs) fehlt".to_string())?;

    // 2. XSTS Token
    let xsts_resp = client
        .post("https://xsts.auth.xboxlive.com/xsts/authorize")
        .json(&json!({
            "Properties": {
                "SandboxId": "RETAIL",
                "UserTokens": [xbl.token]
            },
            "RelyingParty": "rp://api.minecraftservices.com/",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(|e| format!("XSTS Anfrage fehlgeschlagen: {e}"))?;

    if !xsts_resp.status().is_success() {
        let txt = xsts_resp.text().await.unwrap_or_default();
        if let Ok(err) = serde_json::from_str::<XstsError>(&txt) {
            let msg = match err.x_err {
                Some(2148916233) => "Dieser Microsoft-Account hat noch kein Xbox-Profil. Bitte einmal auf xbox.com anmelden.",
                Some(2148916238) => "Kinder-Account: Muss zuerst zu einer Microsoft-Familie hinzugefügt werden.",
                _ => err.message.as_deref().unwrap_or(&txt),
            };
            return Err(format!("XSTS Fehler: {msg}"));
        }
        return Err(format!("XSTS Fehler: {txt}"));
    }

    let xsts: XblResponse = xsts_resp
        .json()
        .await
        .map_err(|e| format!("XSTS Antwort ungültig: {e}"))?;

    // 3. Minecraft Services Login
    let mc_resp = client
        .post("https://api.minecraftservices.com/authentication/login_with_xbox")
        .json(&json!({
            "identityToken": format!("XBL3.0 x={uhs};{}", xsts.token)
        }))
        .send()
        .await
        .map_err(|e| format!("Minecraft Services Login fehlgeschlagen: {e}"))?;

    if !mc_resp.status().is_success() {
        let body = mc_resp.text().await.unwrap_or_default();
        return Err(format!("Minecraft Login Fehler: {body}"));
    }

    let mc: McLoginResp = mc_resp
        .json()
        .await
        .map_err(|e| format!("Minecraft Login Antwort ungültig: {e}"))?;
    let expires_at = now_secs() + mc.expires_in.unwrap_or(86400);

    // 4. Minecraft Profile (UUID + Username)
    let prof_resp = client
        .get("https://api.minecraftservices.com/minecraft/profile")
        .bearer_auth(&mc.access_token)
        .send()
        .await
        .map_err(|e| format!("Profilabfrage fehlgeschlagen: {e}"))?;

    if prof_resp.status() == reqwest::StatusCode::NOT_FOUND {
        return Err("Dieser Microsoft-Account besitzt kein Minecraft: Java Edition.".to_string());
    }
    if !prof_resp.status().is_success() {
        let body = prof_resp.text().await.unwrap_or_default();
        return Err(format!("Minecraft Profil Fehler: {body}"));
    }

    let profile: McProfileResp = prof_resp
        .json()
        .await
        .map_err(|e| format!("Minecraft Profil ungültig: {e}"))?;

    Ok((profile.name, profile.id, mc.access_token, expires_at))
}

pub async fn poll_microsoft_login(data_dir: &str, device_code: &str) -> Result<PollAuthResult> {
    let client = http_client()?;
    let resp = client
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ("client_id", MS_CLIENT_ID),
            ("device_code", device_code),
        ])
        .send()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Token-Poll fehlgeschlagen: {e}")))?;

    let token_resp: MsTokenResp = resp
        .json()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Token-Antwort ungültig: {e}")))?;

    if let Some(err) = token_resp.error.as_deref() {
        if err == "authorization_pending" || err == "slow_down" {
            return Ok(PollAuthResult {
                status: "pending".to_string(),
                error: None,
                account: None,
            });
        }
        return Ok(PollAuthResult {
            status: "error".to_string(),
            error: Some(token_resp.error_description.unwrap_or_else(|| err.to_string())),
            account: None,
        });
    }

    let ms_access = match token_resp.access_token {
        Some(t) => t,
        None => {
            return Ok(PollAuthResult {
                status: "error".to_string(),
                error: Some("Kein Microsoft Access-Token erhalten.".to_string()),
                account: None,
            })
        }
    };
    let ms_refresh = token_resp.refresh_token.unwrap_or_default();

    match exchange_ms_to_minecraft(&client, &ms_access, "d=").await {
        Ok((username, uuid, mc_token, expires_at)) => {
            let account_id = format!("ms_{uuid}");
            let secrets = StoredSecrets {
                refresh_token: ms_refresh,
                mc_access_token: mc_token,
            };
            if let Ok(json_sec) = serde_json::to_string(&secrets) {
                let _ = store_secret_with_dir(data_dir, &account_id, &json_sec);
            }

            let mut accounts = load_accounts(data_dir);
            for a in &mut accounts {
                a.is_active = false;
            }
            if let Some(existing) = accounts.iter_mut().find(|a| a.id == account_id) {
                existing.username = username.clone();
                existing.uuid = uuid.clone();
                existing.is_active = true;
                existing.expires_at = expires_at;
            } else {
                accounts.push(StoredAccount {
                    id: account_id.clone(),
                    username: username.clone(),
                    uuid: uuid.clone(),
                    account_type: "microsoft".to_string(),
                    is_active: true,
                    expires_at,
                });
            }
            save_accounts(data_dir, &accounts)?;

            Ok(PollAuthResult {
                status: "ok".to_string(),
                error: None,
                account: Some(AccountSummary {
                    id: account_id,
                    username,
                    uuid,
                    account_type: "microsoft".to_string(),
                    is_active: true,
                }),
            })
        }
        Err(msg) => Ok(PollAuthResult {
            status: "error".to_string(),
            error: Some(msg),
            account: None,
        }),
    }
}

pub async fn finish_microsoft_auth_code(data_dir: &str, code: &str) -> Result<AccountSummary> {
    let client = http_client()?;
    let resp = client
        .post("https://login.live.com/oauth20_token.srf")
        .form(&[
            ("client_id", "00000000402b5328"),
            ("code", code),
            ("grant_type", "authorization_code"),
            ("redirect_uri", "https://login.live.com/oauth20_desktop.srf"),
            ("scope", "service::user.auth.xboxlive.com::MBI_SSL"),
        ])
        .send()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Token-Tausch fehlgeschlagen: {e}")))?;

    let token_resp: MsTokenResp = resp
        .json()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Token-Antwort ungültig: {e}")))?;

    if let Some(err) = token_resp.error.as_deref() {
        let desc = token_resp.error_description.unwrap_or_else(|| err.to_string());
        return Err(napi::Error::from_reason(format!("Microsoft Auth Fehler: {desc}")));
    }

    let ms_access = token_resp
        .access_token
        .ok_or_else(|| napi::Error::from_reason("Kein Microsoft Access-Token erhalten."))?;
    let ms_refresh = token_resp.refresh_token.unwrap_or_default();

    let (username, uuid, mc_token, expires_at) =
        exchange_ms_to_minecraft(&client, &ms_access, "t=")
            .await
            .map_err(napi::Error::from_reason)?;

    let account_id = format!("ms_{uuid}");
    let secrets = StoredSecrets {
        refresh_token: ms_refresh,
        mc_access_token: mc_token,
    };
    if let Ok(json_sec) = serde_json::to_string(&secrets) {
        let _ = store_secret_with_dir(data_dir, &account_id, &json_sec);
    }

    let mut accounts = load_accounts(data_dir);
    for a in &mut accounts {
        a.is_active = false;
    }
    if let Some(existing) = accounts.iter_mut().find(|a| a.id == account_id) {
        existing.username = username.clone();
        existing.uuid = uuid.clone();
        existing.is_active = true;
        existing.expires_at = expires_at;
    } else {
        accounts.push(StoredAccount {
            id: account_id.clone(),
            username: username.clone(),
            uuid: uuid.clone(),
            account_type: "microsoft".to_string(),
            is_active: true,
            expires_at,
        });
    }
    save_accounts(data_dir, &accounts)?;
    Ok(AccountSummary {
        id: account_id,
        username,
        uuid,
        account_type: "microsoft".to_string(),
        is_active: true,
    })
}

pub fn list_accounts(data_dir: &str) -> Vec<AccountSummary> {
    load_accounts(data_dir)
        .into_iter()
        .map(|a| AccountSummary {
            id: a.id,
            username: a.username,
            uuid: a.uuid,
            account_type: a.account_type,
            is_active: a.is_active,
        })
        .collect()
}

pub fn set_active_account(data_dir: &str, account_id: &str) -> Result<Vec<AccountSummary>> {
    let mut accounts = load_accounts(data_dir);
    for a in &mut accounts {
        a.is_active = a.id == account_id;
    }
    save_accounts(data_dir, &accounts)?;
    Ok(list_accounts(data_dir))
}

pub fn logout_account(data_dir: &str, account_id: &str) -> Result<Vec<AccountSummary>> {
    let _ = delete_secret_with_dir(data_dir, account_id);
    let mut accounts = load_accounts(data_dir);
    accounts.retain(|a| a.id != account_id);
    if !accounts.iter().any(|a| a.is_active) {
        if let Some(first) = accounts.first_mut() {
            first.is_active = true;
        }
    }
    save_accounts(data_dir, &accounts)?;
    Ok(list_accounts(data_dir))
}

pub fn add_offline_account(data_dir: &str, username: &str) -> Result<AccountSummary> {
    let clean = username.trim();
    if clean.is_empty() {
        return Err(napi::Error::from_reason("Benutzername darf nicht leer sein."));
    }
    let id = format!("offline_{}", clean.to_lowercase());
    let uuid = uuid::Uuid::new_v4().simple().to_string();
    let mut accounts = load_accounts(data_dir);
    for a in &mut accounts {
        a.is_active = false;
    }
    if let Some(existing) = accounts.iter_mut().find(|a| a.id == id) {
        existing.is_active = true;
        let res = AccountSummary {
            id: existing.id.clone(),
            username: existing.username.clone(),
            uuid: existing.uuid.clone(),
            account_type: existing.account_type.clone(),
            is_active: true,
        };
        save_accounts(data_dir, &accounts)?;
        return Ok(res);
    }
    let acc = StoredAccount {
        id: id.clone(),
        username: clean.to_string(),
        uuid: uuid.clone(),
        account_type: "offline".to_string(),
        is_active: true,
        expires_at: u64::MAX,
    };
    accounts.push(acc);
    save_accounts(data_dir, &accounts)?;
    Ok(AccountSummary {
        id,
        username: clean.to_string(),
        uuid,
        account_type: "offline".to_string(),
        is_active: true,
    })
}

/// Resolves the active account for launching Minecraft, refreshing the Microsoft/MC token if needed.
pub async fn resolve_active_launch_auth(data_dir: &str) -> Option<(String, String, Option<String>)> {
    let mut accounts = load_accounts(data_dir);
    let idx = accounts.iter().position(|a| a.is_active)?;
    let acc = accounts[idx].clone();
    if acc.account_type != "microsoft" {
        return Some((acc.username, acc.uuid, None));
    }

    let raw_secret = get_secret_with_dir(data_dir, &acc.id).ok().flatten()?;
    let secrets: StoredSecrets = serde_json::from_str(&raw_secret).ok()?;

    // Still valid (with 5-minute margin)
    if acc.expires_at > now_secs() + 300 && !secrets.mc_access_token.is_empty() {
        return Some((acc.username, acc.uuid, Some(secrets.mc_access_token)));
    }

    // Refresh via Microsoft refresh_token
    if secrets.refresh_token.is_empty() {
        return Some((acc.username, acc.uuid, Some(secrets.mc_access_token)));
    }

    let client = http_client().ok()?;
    let resp = client
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[
            ("client_id", MS_CLIENT_ID),
            ("grant_type", "refresh_token"),
            ("refresh_token", secrets.refresh_token.as_str()),
            ("scope", MS_SCOPE),
        ])
        .send()
        .await
        .ok()?;
    let token_resp: MsTokenResp = resp.json().await.ok()?;
    let ms_access = token_resp.access_token?;
    let new_refresh = token_resp.refresh_token.unwrap_or(secrets.refresh_token);

    let (username, uuid, mc_token, expires_at) = match exchange_ms_to_minecraft(&client, &ms_access, "t=").await {
        Ok(res) => res,
        Err(_) => exchange_ms_to_minecraft(&client, &ms_access, "d=").await.ok()?,
    };
    let new_secrets = StoredSecrets {
        refresh_token: new_refresh,
        mc_access_token: mc_token.clone(),
    };
    if let Ok(json_sec) = serde_json::to_string(&new_secrets) {
        let _ = store_secret_with_dir(data_dir, &acc.id, &json_sec);
    }
    accounts[idx].username = username.clone();
    accounts[idx].uuid = uuid.clone();
    accounts[idx].expires_at = expires_at;
    let _ = save_accounts(data_dir, &accounts);

    Some((username, uuid, Some(mc_token)))
}
