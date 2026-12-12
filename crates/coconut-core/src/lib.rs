#![deny(clippy::all)]

mod auth;
mod java;
mod launcher;
mod modrinth;
mod packs;
mod server_ping;

use java::JavaRuntimeInfo;
use launcher::{LaunchPackRequest, LaunchPackResult, PreparedLaunch};
use modrinth::ModrinthSearchResponse;
use napi::Result;
use napi_derive::napi;
use packs::{CreatePackRequest, PackManifest};
use server_ping::ServerPingResult;

#[napi]
pub fn get_default_data_dir() -> String {
    dirs::data_dir()
        .unwrap_or_else(|| std::path::PathBuf::from("."))
        .join("CoconutClient")
        .to_string_lossy()
        .to_string()
}

#[napi]
pub fn detect_java() -> Vec<JavaRuntimeInfo> {
    java::detect_java_installations()
}

#[napi]
pub async fn search_modrinth(
    query: String,
    project_type: Option<String>,
    mc_version: Option<String>,
    loader: Option<String>,
    limit: Option<u32>,
    offset: Option<u32>,
) -> Result<ModrinthSearchResponse> {
    modrinth::search_projects(query, project_type, mc_version, loader, limit, offset).await
}

#[napi]
pub fn create_pack(data_dir: String, req: CreatePackRequest) -> Result<PackManifest> {
    packs::create_pack(&data_dir, req)
}

#[napi]
pub fn list_packs(data_dir: String) -> Result<Vec<PackManifest>> {
    packs::list_packs(&data_dir)
}

#[napi]
pub fn delete_pack(data_dir: String, pack_id: String) -> Result<()> {
    packs::delete_pack(&data_dir, &pack_id)
}

#[napi]
pub fn toggle_pack_mod(
    data_dir: String,
    pack_id: String,
    mod_id: String,
    enabled: bool,
) -> Result<PackManifest> {
    packs::toggle_mod(&data_dir, &pack_id, &mod_id, enabled)
}

#[napi]
pub async fn install_modrinth_mod(
    data_dir: String,
    pack_id: String,
    project_id: String,
    title: String,
) -> Result<PackManifest> {
    packs::install_mod_with_deps(&data_dir, &pack_id, &project_id, &title).await
}

#[napi]
pub fn export_mrpack(data_dir: String, pack_id: String, output_path: String) -> Result<()> {
    packs::export_mrpack(&data_dir, &pack_id, &output_path)
}

#[napi]
pub fn import_mrpack(data_dir: String, mrpack_path: String) -> Result<PackManifest> {
    packs::import_mrpack(&data_dir, &mrpack_path)
}

#[napi]
pub async fn ping_server(address: String) -> ServerPingResult {
    server_ping::ping_minecraft_server(address).await
}

#[napi]
pub fn store_account_secret(account_id: String, secret: String) -> Result<()> {
    auth::store_secret(&account_id, &secret)
}

#[napi]
pub fn get_account_secret(account_id: String) -> Result<Option<String>> {
    auth::get_secret(&account_id)
}

#[napi]
pub async fn launch_pack(data_dir: String, req: LaunchPackRequest) -> Result<LaunchPackResult> {
    launcher::launch_pack(&data_dir, req).await
}

#[napi]
pub async fn prepare_launch(data_dir: String, req: LaunchPackRequest) -> Result<PreparedLaunch> {
    launcher::prepare_launch(&data_dir, req).await
}

#[napi]
pub fn delete_account_secret(account_id: String) -> Result<()> {
    auth::delete_secret(&account_id)
}

#[napi]
pub async fn start_microsoft_login() -> Result<auth::DeviceCodeResponse> {
    auth::start_microsoft_login().await
}

#[napi]
pub async fn poll_microsoft_login(data_dir: String, device_code: String) -> Result<auth::PollAuthResult> {
    auth::poll_microsoft_login(&data_dir, &device_code).await
}

#[napi]
pub async fn finish_microsoft_auth_code(data_dir: String, code: String) -> Result<auth::AccountSummary> {
    auth::finish_microsoft_auth_code(&data_dir, &code).await
}

#[napi]
pub fn list_accounts(data_dir: String) -> Vec<auth::AccountSummary> {
    auth::list_accounts(&data_dir)
}

#[napi]
pub fn set_active_account(data_dir: String, account_id: String) -> Result<Vec<auth::AccountSummary>> {
    auth::set_active_account(&data_dir, &account_id)
}

#[napi]
pub fn logout_account(data_dir: String, account_id: String) -> Result<Vec<auth::AccountSummary>> {
    auth::logout_account(&data_dir, &account_id)
}

#[napi]
pub fn add_offline_account(data_dir: String, username: String) -> Result<auth::AccountSummary> {
    auth::add_offline_account(&data_dir, &username)
}
