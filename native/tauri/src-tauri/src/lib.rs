mod runtime;

use runtime::RuntimeManager;
use serde_json::{json, Value};
use std::{path::PathBuf, process::{Command, Stdio}, sync::{Arc, Mutex}};
use tauri::{AppHandle, Manager, State};

mod provider_credentials;
mod repository_roots;
mod repository_reader;
mod repository_inventory;
mod repository_broker_protocol;
mod repository_inspection_policy;
mod repository_inspection;
mod repository_broker_server;

struct AppState {
    // Stop the broker before RuntimeManager drops and terminates the child.
    repository_broker: Mutex<repository_broker_server::RepositoryBrokerServer>,
    runtime: Mutex<RuntimeManager>,
    repository_roots: Arc<repository_roots::RepositoryRootRegistry>,
}


fn authorize_repository_project(
    state: &State<'_, AppState>,
    organization_id: &str,
    venture_id: &str,
    project_id: &str,
    require_manage: bool,
    require_active: bool,
) -> Result<(), String> {
    let scope = json!({ "organizationId": organization_id, "ventureId": venture_id });
    let mut runtime = state.runtime.lock()
        .map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let access = runtime.request("workspace.access.get", json!({ "scope": scope }))?;
    let permissions = access.get("permissions").and_then(Value::as_array)
        .ok_or_else(|| "The runtime did not return project permissions.".to_string())?;
    let required = if require_manage { "project.manage" } else { "project.read" };
    if !permissions.iter().any(|permission| permission.as_str() == Some(required)) {
        let message = if require_manage { "You do not have permission to manage repository access for this project." } else { "You do not have permission to view repository access for this project." };
        return Err(message.to_string());
    }
    let listed = runtime.request("projects.list", json!({
        "scope": scope,
        "includeArchived": true
    }))?;
    let projects = listed.get("projects").and_then(Value::as_array)
        .ok_or_else(|| "The runtime did not return the selected project's details.".to_string())?;
    let project = projects.iter().find(|project| {
        project.get("id").and_then(Value::as_str) == Some(project_id)
    }).ok_or_else(|| "The selected project is not available in this venture.".to_string())?;
    if require_active && project.get("status").and_then(Value::as_str) != Some("active") {
        return Err("Repository access cannot be added to an archived project.".to_string());
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn pick_repository_directory() -> Result<Option<PathBuf>, String> {
    let candidates = [
        ("/usr/bin/zenity", vec!["--file-selection", "--directory", "--title=Select project repository"]),
        ("/bin/zenity", vec!["--file-selection", "--directory", "--title=Select project repository"]),
        ("/usr/bin/kdialog", vec!["--getexistingdirectory", ".", "--title", "Select project repository"]),
        ("/bin/kdialog", vec!["--getexistingdirectory", ".", "--title", "Select project repository"]),
    ];
    for (program, arguments) in candidates {
        if !std::path::Path::new(program).is_file() { continue; }
        let output = Command::new(program).args(arguments)
            .stdin(Stdio::null()).stderr(Stdio::null()).output()
            .map_err(|_| "SIDON could not open the desktop folder picker.".to_string())?;
        if !output.status.success() {
            if output.status.code() == Some(1) { return Ok(None); }
            return Err("The desktop folder picker could not complete the selection.".to_string());
        }
        if output.stdout.len() > 4096 {
            return Err("The selected folder path exceeds the supported limit.".to_string());
        }
        let selected = String::from_utf8(output.stdout)
            .map_err(|_| "The selected folder path uses an unsupported encoding.".to_string())?;
        let selected = selected.trim_end_matches(|character| character == '\n' || character == '\r');
        if selected.is_empty() { return Ok(None); }
        if selected.contains('\n') || selected.contains('\r') {
            return Err("The selected folder path contains unsupported line breaks.".to_string());
        }
        return Ok(Some(PathBuf::from(selected)));
    }
    Err("SIDON could not find a supported desktop folder picker (Zenity or KDialog).".to_string())
}

#[cfg(not(target_os = "linux"))]
fn pick_repository_directory() -> Result<Option<PathBuf>, String> {
    Err("The native repository folder picker is currently supported on Linux only.".to_string())
}

#[tauri::command]
async fn register_project_repository_root(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    project_id: String,
) -> Result<Value, String> {
    authorize_repository_project(&state, &organization_id, &venture_id, &project_id, true, true)?;
    let selected = tauri::async_runtime::spawn_blocking(pick_repository_directory)
        .await.map_err(|_| "SIDON could not complete the folder selection.".to_string())??;
    let Some(selected) = selected else { return Ok(json!({ "cancelled": true })); };
    // Recheck after the native picker: project access may have changed while it was open.
    authorize_repository_project(&state, &organization_id, &venture_id, &project_id, true, true)?;
    let root = state.repository_roots.register_selected_directory(
        &selected, &organization_id, &venture_id, &project_id
    )?;
    serde_json::to_value(root)
        .map_err(|_| "SIDON could not format the repository registration.".to_string())
}

#[tauri::command]
fn list_project_repository_roots(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    project_id: String,
) -> Result<Value, String> {
    authorize_repository_project(&state, &organization_id, &venture_id, &project_id, false, false)?;
    let roots = state.repository_roots.list(&organization_id, &venture_id, &project_id)?;
    serde_json::to_value(roots)
        .map_err(|_| "SIDON could not format repository registrations.".to_string())
}

#[tauri::command]
fn revoke_project_repository_root(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    project_id: String,
    root_id: String,
) -> Result<Value, String> {
    authorize_repository_project(&state, &organization_id, &venture_id, &project_id, true, false)?;
    let root = state.repository_roots.revoke(
        &root_id, &organization_id, &venture_id, &project_id
    )?;
    serde_json::to_value(root)
        .map_err(|_| "SIDON could not format the revoked repository registration.".to_string())
}

fn selected_scope(
    organization_id: Option<String>,
    venture_id: Option<String>,
) -> Result<Option<Value>, String> {
    match (organization_id, venture_id) {
        (Some(organization_id), Some(venture_id)) => Ok(Some(json!({
            "organizationId": organization_id,
            "ventureId": venture_id
        }))),
        (None, None) => Ok(None),
        _ => Err("Both organization and venture identifiers must be supplied together.".to_string()),
    }
}

#[tauri::command]
fn auth_status(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.auth_status()
}

#[tauri::command]
fn auth_bootstrap(
    state: State<'_, AppState>,
    display_name: String,
    email: String,
    password: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.bootstrap(display_name, email, password)
}

#[tauri::command]
fn auth_login(
    state: State<'_, AppState>,
    email: String,
    password: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.login(email, password)
}

#[tauri::command]
fn auth_logout(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.logout()
}

#[tauri::command]
fn list_auth_sessions(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("auth.sessions.list", Value::Null)
}

#[tauri::command]
fn revoke_auth_session(state: State<'_, AppState>, session_id: String) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("auth.sessions.revoke", json!({ "sessionId": session_id }))
}

#[tauri::command]
fn change_own_password(
    state: State<'_, AppState>,
    current_password: String,
    new_password: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("auth.password.change", json!({
        "currentPassword": current_password,
        "newPassword": new_password
    }))
}

#[tauri::command]
fn create_identity(
    state: State<'_, AppState>,
    display_name: String,
    email: String,
    password: String,
    organization_id: String,
    venture_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("identities.create", json!({
        "displayName": display_name,
        "email": email,
        "password": password,
        "scope": { "organizationId": organization_id, "ventureId": venture_id }
    }))
}

#[tauri::command]
fn list_identities(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("identities.list", Value::Null)
}

#[tauri::command]
fn set_identity_status(
    state: State<'_, AppState>,
    identity_id: String,
    status: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("identities.set-status", json!({
        "identityId": identity_id,
        "status": status,
        "reason": reason
    }))
}

#[tauri::command]
fn reset_identity_credential(
    state: State<'_, AppState>,
    identity_id: String,
    new_password: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("identities.reset-credential", json!({
        "identityId": identity_id,
        "newPassword": new_password,
        "reason": reason
    }))
}

#[tauri::command]
fn runtime_health(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("health.get", Value::Null)
}

fn require_founder(state: &State<'_, AppState>) -> Result<(), String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let session = runtime.request("auth.me", Value::Null)?;
    let actor_type = session
        .get("identity")
        .and_then(|identity| identity.get("actorType"))
        .and_then(Value::as_str);
    if actor_type != Some("founder") {
        return Err("Only the authenticated founder can manage AI provider credentials.".to_string());
    }
    Ok(())
}

#[tauri::command]
fn save_nvidia_api_key(state: State<'_, AppState>, api_key: String) -> Result<Value, String> {
    require_founder(&state)?;
    provider_credentials::save_nvidia_api_key(&api_key)?;
    Ok(json!({ "configured": true }))
}

#[tauri::command]
fn nvidia_api_key_status(state: State<'_, AppState>) -> Result<Value, String> {
    require_founder(&state)?;
    let configured = provider_credentials::nvidia_api_key_status()?;
    Ok(json!({ "configured": configured }))
}

#[tauri::command]
fn test_nvidia_api_connection(state: State<'_, AppState>) -> Result<Value, String> {
    require_founder(&state)?;
    let result = provider_credentials::test_nvidia_connection()?;
    serde_json::to_value(result).map_err(|_| "SIDON could not format the NVIDIA connection result.".to_string())
}

#[tauri::command]
fn remove_nvidia_api_key(state: State<'_, AppState>) -> Result<Value, String> {
    require_founder(&state)?;
    let removed = provider_credentials::remove_nvidia_api_key()?;
    Ok(json!({ "removed": removed }))
}

#[tauri::command]
fn get_ollama_status(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.ollama.status", json!({}))
}

#[tauri::command]
fn list_ollama_models(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.ollama.list", json!({}))
}

#[tauri::command]
fn create_model_profile(state: State<'_, AppState>, payload: Value) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("model.profiles.create", payload)
}

#[tauri::command]
fn list_model_profiles(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("model.profiles.list", json!({}))
}

#[tauri::command]
fn assign_agent_model_profile(state: State<'_, AppState>, payload: Value) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("model.agents.assign", payload)
}

#[tauri::command]
fn list_agent_model_assignments(state: State<'_, AppState>, payload: Value) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("model.agents.assignments.list", payload)
}

#[tauri::command]
fn list_scopes(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("scopes.list", Value::Null)
}

#[tauri::command]
fn list_workspaces(state: State<'_, AppState>) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspaces.list", Value::Null)
}

#[tauri::command]
fn list_tasks(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut payload = json!({ "limit": 50 });
    payload["scope"] = selected_scope(Some(organization_id), Some(venture_id))?.expect("required scope");
    runtime.request("tasks.list", payload)
}

#[tauri::command]
fn create_task(
    state: State<'_, AppState>,
    title: String,
    description: String,
    idempotency_key: String,
    organization_id: String,
    venture_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut payload = json!({
        "title": title,
        "description": description,
        "idempotencyKey": idempotency_key
    });
    payload["scope"] = selected_scope(Some(organization_id), Some(venture_id))?.expect("required scope");
    runtime.request("tasks.create", payload)
}

#[tauri::command]
fn create_personal_workspace(
    state: State<'_, AppState>,
    name: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspaces.personal.create", json!({ "name": name }))
}

#[tauri::command]
fn list_workspace_tasks(
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.tasks.list", json!({ "workspaceId": workspace_id, "limit": 100 }))
}

#[tauri::command]
fn update_workspace_task(
    state: State<'_, AppState>,
    workspace_id: String,
    task_id: String,
    title: String,
    description: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.tasks.update", json!({
        "workspaceId": workspace_id,
        "taskId": task_id,
        "title": title,
        "description": description
    }))
}

#[tauri::command]
fn set_workspace_task_status(
    state: State<'_, AppState>,
    workspace_id: String,
    task_id: String,
    status: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.tasks.status.set", json!({
        "workspaceId": workspace_id,
        "taskId": task_id,
        "status": status
    }))
}

#[tauri::command]
fn create_workspace_task(
    state: State<'_, AppState>,
    workspace_id: String,
    title: String,
    description: String,
    idempotency_key: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.tasks.create", json!({
        "workspaceId": workspace_id,
        "title": title,
        "description": description,
        "idempotencyKey": idempotency_key
    }))
}

#[tauri::command]
fn create_workspace(
    state: State<'_, AppState>,
    workspace_name: String,
    workspace_slug: String,
    venture_name: String,
    venture_slug: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspaces.create", json!({
        "name": workspace_name,
        "slug": workspace_slug,
        "initialVenture": {
            "name": venture_name,
            "slug": venture_slug
        }
    }))
}

#[tauri::command]
fn create_organization(
    state: State<'_, AppState>,
    name: String,
    slug: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("organizations.create", json!({ "name": name, "slug": slug }))
}

#[tauri::command]
fn create_venture(
    state: State<'_, AppState>,
    organization_id: String,
    name: String,
    slug: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("ventures.create", json!({
        "organizationId": organization_id,
        "name": name,
        "slug": slug
    }))
}

#[tauri::command]
fn create_project(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    name: String,
    slug: String,
    description: Option<String>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(Some(organization_id), Some(venture_id))?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("projects.create", json!({
        "scope": scope,
        "name": name,
        "slug": slug,
        "description": description.unwrap_or_default()
    }))
}

#[tauri::command]
fn list_projects(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    include_archived: Option<bool>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(Some(organization_id), Some(venture_id))?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("projects.list", json!({
        "scope": scope,
        "includeArchived": include_archived.unwrap_or(false)
    }))
}

#[tauri::command]
fn set_scope_membership(
    state: State<'_, AppState>,
    actor_id: String,
    organization_id: String,
    venture_id: Option<String>,
    membership_state: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut payload = json!({
        "actorId": actor_id,
        "organizationId": organization_id,
        "state": membership_state,
        "reason": reason
    });
    if let Some(venture_id) = venture_id {
        payload["ventureId"] = json!(venture_id);
    }
    runtime.request("scope.membership.set", payload)
}


#[tauri::command]
fn set_workspace_member_role(
    state: State<'_, AppState>,
    actor_id: String,
    organization_id: String,
    venture_id: String,
    role: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.role.set", json!({
        "actorId": actor_id,
        "scope": {
            "organizationId": organization_id,
            "ventureId": venture_id
        },
        "role": role,
        "reason": reason
    }))
}

#[tauri::command]
fn get_workspace_access(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.access.get", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id }
    }))
}

#[tauri::command]
fn list_workspace_members(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.members.list", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id }
    }))
}

#[tauri::command]
fn remove_workspace_member(
    state: State<'_, AppState>,
    actor_id: String,
    organization_id: String,
    venture_id: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.members.remove", json!({
        "actorId": actor_id,
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "reason": reason
    }))
}

#[tauri::command]
fn create_workspace_invitation(
    state: State<'_, AppState>,
    email: String,
    organization_id: String,
    venture_id: String,
    role: String,
    expires_in_hours: u32,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.invitations.create", json!({
        "email": email,
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "role": role,
        "expiresInHours": expires_in_hours
    }))
}

#[tauri::command]
fn list_workspace_invitations(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.invitations.list", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id }
    }))
}

#[tauri::command]
fn revoke_workspace_invitation(
    state: State<'_, AppState>,
    invitation_id: String,
    organization_id: String,
    venture_id: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.invitations.revoke", json!({
        "invitationId": invitation_id,
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "reason": reason
    }))
}

#[tauri::command]
fn accept_workspace_invitation(
    state: State<'_, AppState>,
    token: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.invitations.accept", json!({ "token": token }))
}

#[tauri::command]
fn create_workspace_owner_transfer(
    state: State<'_, AppState>,
    target_actor_id: String,
    organization_id: String,
    venture_id: String,
    expires_in_hours: u32,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.owner-transfers.create", json!({
        "targetActorId": target_actor_id,
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "expiresInHours": expires_in_hours
    }))
}

#[tauri::command]
fn list_workspace_owner_transfers(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.owner-transfers.list", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id }
    }))
}

#[tauri::command]
fn accept_workspace_owner_transfer(
    state: State<'_, AppState>,
    transfer_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.owner-transfers.accept", json!({ "transferId": transfer_id }))
}

#[tauri::command]
fn cancel_workspace_owner_transfer(
    state: State<'_, AppState>,
    transfer_id: String,
    organization_id: String,
    venture_id: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.owner-transfers.cancel", json!({
        "transferId": transfer_id,
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "reason": reason
    }))
}

#[tauri::command]
fn create_conversation(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    target_type: String,
    target_id: Option<String>,
    title: Option<String>,
    idempotency_key: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut target = json!({ "type": target_type });
    if let Some(target_id) = target_id {
        target["targetId"] = json!(target_id);
    }
    runtime.request("conversations.create", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "target": target,
        "title": title.unwrap_or_else(|| "New conversation".to_string()),
        "idempotencyKey": idempotency_key
    }))
}

#[tauri::command]
fn list_conversations(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("conversations.list", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "limit": limit.unwrap_or(50)
    }))
}

#[tauri::command]
fn get_conversation(state: State<'_, AppState>, conversation_id: String) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("conversations.get", json!({ "conversationId": conversation_id }))
}

#[tauri::command]
fn list_conversation_messages(
    state: State<'_, AppState>,
    conversation_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("conversations.messages.list", json!({
        "conversationId": conversation_id,
        "limit": limit.unwrap_or(50)
    }))
}

#[tauri::command]
fn create_conversation_message(
    state: State<'_, AppState>,
    conversation_id: String,
    content: String,
    idempotency_key: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("conversations.messages.create", json!({
        "conversationId": conversation_id,
        "content": content,
        "idempotencyKey": idempotency_key
    }))
}


#[tauri::command]
fn create_workspace_conversation(
    state: State<'_, AppState>,
    workspace_id: String,
    title: Option<String>,
    idempotency_key: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.conversations.create", json!({
        "workspaceId": workspace_id,
        "title": title.unwrap_or_else(|| "New conversation".to_string()),
        "idempotencyKey": idempotency_key
    }))
}

#[tauri::command]
fn list_workspace_conversations(
    state: State<'_, AppState>,
    workspace_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.conversations.list", json!({
        "workspaceId": workspace_id,
        "limit": limit.unwrap_or(50)
    }))
}

#[tauri::command]
fn list_workspace_conversation_messages(
    state: State<'_, AppState>,
    workspace_id: String,
    conversation_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.conversations.messages.list", json!({
        "workspaceId": workspace_id,
        "conversationId": conversation_id,
        "limit": limit.unwrap_or(50)
    }))
}

#[tauri::command]
fn create_workspace_conversation_message(
    state: State<'_, AppState>,
    workspace_id: String,
    conversation_id: String,
    content: String,
    idempotency_key: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.conversations.messages.create", json!({
        "workspaceId": workspace_id,
        "conversationId": conversation_id,
        "content": content,
        "idempotencyKey": idempotency_key
    }))
}

#[tauri::command]
fn reply_to_workspace_conversation(
    state: State<'_, AppState>,
    workspace_id: String,
    conversation_id: String,
    user_message_id: String,
    model_id: String,
    provider_type: String,
    cloud_consent: bool,
) -> Result<Value, String> {
    let mut payload = json!({
        "workspaceId": workspace_id,
        "providerType": provider_type,
        "conversationId": conversation_id,
        "userMessageId": user_message_id,
        "modelId": model_id
    });
    match provider_type.as_str() {
        "ollama" => {
            if cloud_consent {
                return Err("Cloud consent must not be enabled for a local Ollama request.".to_string());
            }
        }
        "nvidia-nim" => {
            if !cloud_consent {
                return Err("Confirm that this conversation may be sent to NVIDIA before using a hosted model.".to_string());
            }
            require_founder(&state)?;
            let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
            payload["apiKey"] = json!(api_key);
        }
        _ => return Err("SIDON does not support this conversation provider.".to_string()),
    }
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.conversations.reply", payload)
}

fn write_personal_knowledge_vault_document(
    app: &AppHandle,
    workspace_id: &str,
    source_id: &str,
    document_id: &str,
    title: &str,
    media_type: &str,
    content: &str,
    content_digest: &str,
    created_at: &str,
) -> Result<String, String> {
    uuid::Uuid::parse_str(document_id).map_err(|_| "Runtime returned an invalid knowledge document identifier.".to_string())?;
    uuid::Uuid::parse_str(source_id).map_err(|_| "Runtime returned an invalid knowledge source identifier.".to_string())?;
    if !matches!(media_type, "text/markdown" | "text/plain") {
        return Err("SIDON cannot export this knowledge document media type.".to_string());
    }
    if content.len() > 32_000 || content_digest.len() != 64 {
        return Err("Knowledge document exceeds the local vault export limits or has an invalid digest.".to_string());
    }

    let workspace_key = workspace_id.as_bytes().iter().map(|byte| format!("{byte:02x}")).collect::<String>();
    let mut slug = title.chars().map(|character| {
        if character.is_ascii_alphanumeric() { character.to_ascii_lowercase() } else { '-' }
    }).collect::<String>();
    while slug.contains("--") { slug = slug.replace("--", "-"); }
    let slug = slug.trim_matches('-').chars().take(64).collect::<String>();
    let slug = if slug.is_empty() { "knowledge-note".to_string() } else { slug };
    let extension = if media_type == "text/markdown" { "md" } else { "txt" };

    let app_data_dir = app.path().app_data_dir().map_err(|_| "SIDON's application data directory is unavailable.".to_string())?;
    let vault_dir = app_data_dir.join("knowledge-vault").join(format!("workspace-{workspace_key}"));
    std::fs::create_dir_all(&vault_dir).map_err(|error| format!("Could not create the local Knowledge Vault: {error}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&vault_dir, std::fs::Permissions::from_mode(0o700))
            .map_err(|error| format!("Could not secure the local Knowledge Vault directory: {error}"))?;
    }

    let file_name = format!("{slug}-{document_id}.{extension}");
    let destination = vault_dir.join(&file_name);
    let frontmatter = format!(
        "---\nsidon_document_id: {}\nsidon_source_id: {}\nsidon_workspace_id: {}\ntitle: {}\nmedia_type: {}\ncontent_digest: {}\ncreated_at: {}\n---\n\n",
        serde_json::to_string(document_id).map_err(|error| error.to_string())?,
        serde_json::to_string(source_id).map_err(|error| error.to_string())?,
        serde_json::to_string(workspace_id).map_err(|error| error.to_string())?,
        serde_json::to_string(title).map_err(|error| error.to_string())?,
        serde_json::to_string(media_type).map_err(|error| error.to_string())?,
        serde_json::to_string(content_digest).map_err(|error| error.to_string())?,
        serde_json::to_string(created_at).map_err(|error| error.to_string())?,
    );
    let vault_content = format!("{frontmatter}{content}");

    if destination.exists() {
        let existing = std::fs::read_to_string(&destination)
            .map_err(|error| format!("Could not verify the existing vault document: {error}"))?;
        if existing == vault_content {
            return Ok(destination.to_string_lossy().into_owned());
        }
        return Err("A different file already exists for this knowledge document identifier.".to_string());
    }

    let temporary = vault_dir.join(format!(".{document_id}.{}.tmp", uuid::Uuid::new_v4()));
    let write_result = (|| -> Result<(), String> {
        use std::io::Write;
        let mut file = std::fs::OpenOptions::new().write(true).create_new(true).open(&temporary)
            .map_err(|error| format!("Could not create a temporary vault document: {error}"))?;
        file.write_all(vault_content.as_bytes()).map_err(|error| format!("Could not write the vault document: {error}"))?;
        file.sync_all().map_err(|error| format!("Could not flush the vault document: {error}"))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&temporary, std::fs::Permissions::from_mode(0o600))
                .map_err(|error| format!("Could not secure the vault document: {error}"))?;
        }
        std::fs::rename(&temporary, &destination).map_err(|error| format!("Could not commit the vault document: {error}"))?;
        Ok(())
    })();
    if write_result.is_err() {
        let _ = std::fs::remove_file(&temporary);
    }
    write_result?;
    Ok(destination.to_string_lossy().into_owned())
}

#[tauri::command]
fn create_workspace_knowledge_document(
    app: AppHandle,
    state: State<'_, AppState>,
    workspace_id: String,
    source_title: String,
    source_type: String,
    source_origin: String,
    source_owner: Option<String>,
    source_license: String,
    source_usage_constraints: String,
    source_original_uri: Option<String>,
    source_acquired_at: String,
    document_title: String,
    document_media_type: String,
    content: String,
    idempotency_key: String,
) -> Result<Value, String> {
    let mut source = json!({
        "title": source_title,
        "type": source_type,
        "origin": source_origin,
        "license": source_license,
        "usageConstraints": source_usage_constraints,
        "acquiredAt": source_acquired_at
    });
    if let Some(owner) = source_owner { source["owner"] = json!(owner); }
    if let Some(original_uri) = source_original_uri { source["originalUri"] = json!(original_uri); }

    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let result = runtime.request("workspace.knowledge.documents.create", json!({
        "workspaceId": workspace_id,
        "source": source,
        "document": { "title": document_title, "mediaType": document_media_type },
        "content": content,
        "idempotencyKey": idempotency_key
    }))?;

    let document = result.get("document").ok_or_else(|| "Runtime saved the knowledge source but returned no document record.".to_string())?;
    let source_record = result.get("source").ok_or_else(|| "Runtime saved the knowledge source but returned no source record.".to_string())?;
    let document_id = document.get("id").and_then(Value::as_str).ok_or_else(|| "Runtime returned no knowledge document identifier.".to_string())?;
    let source_id = source_record.get("id").and_then(Value::as_str).ok_or_else(|| "Runtime returned no knowledge source identifier.".to_string())?;
    let title = document.get("title").and_then(Value::as_str).ok_or_else(|| "Runtime returned no knowledge document title.".to_string())?;
    let media_type = document.get("mediaType").and_then(Value::as_str).ok_or_else(|| "Runtime returned no knowledge document media type.".to_string())?;
    let content_digest = document.get("contentDigest").and_then(Value::as_str).ok_or_else(|| "Runtime returned no knowledge document digest.".to_string())?;
    let created_at = document.get("createdAt").and_then(Value::as_str).ok_or_else(|| "Runtime returned no knowledge document timestamp.".to_string())?;
    let _vault_path = write_personal_knowledge_vault_document(
        &app, &workspace_id, source_id, document_id, title, media_type, &content, content_digest, created_at
    )?;
    Ok(json!({ "knowledge": result, "vaultSaved": true }))
}

#[tauri::command]
fn export_personal_knowledge_vault(
    app: AppHandle,
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut exported = 0usize;
    let mut offset = 0usize;
    loop {
        let listing = runtime.request("workspace.knowledge.documents.list", json!({
            "workspaceId": workspace_id,
            "limit": 100,
            "offset": offset
        }))?;
        let document_ids = listing.get("documentIds").and_then(Value::as_array)
            .ok_or_else(|| "Runtime returned an invalid personal knowledge document list.".to_string())?;
        if document_ids.is_empty() { break; }
        let batch_size = document_ids.len();
        for document_id in document_ids {
            let document_id = document_id.as_str().ok_or_else(|| "Runtime returned an invalid document identifier.".to_string())?;
            let detail = runtime.request("workspace.knowledge.documents.get", json!({
                "workspaceId": workspace_id,
                "documentId": document_id
            }))?;
            let source = detail.get("source").ok_or_else(|| "Runtime returned no source metadata for a vault document.".to_string())?;
            let document = detail.get("document").ok_or_else(|| "Runtime returned no document metadata for a vault document.".to_string())?;
            let source_id = source.get("id").and_then(Value::as_str).ok_or_else(|| "Runtime returned no source identifier.".to_string())?;
            let document_id = document.get("id").and_then(Value::as_str).ok_or_else(|| "Runtime returned no document identifier.".to_string())?;
            let title = document.get("title").and_then(Value::as_str).ok_or_else(|| "Runtime returned no document title.".to_string())?;
            let media_type = document.get("mediaType").and_then(Value::as_str).ok_or_else(|| "Runtime returned no document media type.".to_string())?;
            let content_digest = document.get("contentDigest").and_then(Value::as_str).ok_or_else(|| "Runtime returned no document digest.".to_string())?;
            let created_at = document.get("createdAt").and_then(Value::as_str).ok_or_else(|| "Runtime returned no document timestamp.".to_string())?;
            let content = detail.get("content").and_then(Value::as_str).ok_or_else(|| "Runtime returned no document content.".to_string())?;
            let _path = write_personal_knowledge_vault_document(
                &app, &workspace_id, source_id, document_id, title, media_type, content, content_digest, created_at
            )?;
            exported += 1;
        }
        offset += batch_size;
        if batch_size < 100 { break; }
    }
    Ok(json!({ "exportedCount": exported }))
}

#[tauri::command]
fn list_workspace_knowledge_sources(
    state: State<'_, AppState>,
    workspace_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.knowledge.sources.list", json!({
        "workspaceId": workspace_id,
        "limit": limit.unwrap_or(50)
    }))
}

#[tauri::command]
fn search_workspace_knowledge(
    state: State<'_, AppState>,
    workspace_id: String,
    query: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.knowledge.search", json!({
        "workspaceId": workspace_id,
        "query": query,
        "limit": limit.unwrap_or(20)
    }))
}


#[tauri::command]
fn list_workspace_knowledge_documents(
    state: State<'_, AppState>,
    workspace_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let listing = runtime.request("workspace.knowledge.documents.list", json!({
        "workspaceId": workspace_id, "limit": limit.unwrap_or(100), "offset": 0
    }))?;
    let ids = listing.get("documentIds").and_then(Value::as_array)
        .ok_or_else(|| "Runtime returned an invalid personal knowledge document list.".to_string())?;
    let mut documents = Vec::with_capacity(ids.len());
    for value in ids {
        let document_id = value.as_str().ok_or_else(|| "Runtime returned an invalid document identifier.".to_string())?;
        let detail = runtime.request("workspace.knowledge.documents.get", json!({
            "workspaceId": workspace_id, "documentId": document_id
        }))?;
        let document = detail.get("document").ok_or_else(|| "Runtime returned no document metadata.".to_string())?;
        let source = detail.get("source").ok_or_else(|| "Runtime returned no source metadata.".to_string())?;
        documents.push(json!({
            "id": document.get("id"),
            "title": document.get("title"),
            "mediaType": document.get("mediaType"),
            "sourceTitle": source.get("title")
        }));
    }
    Ok(json!({ "documents": documents }))
}

#[tauri::command]
fn get_workspace_knowledge_document(
    state: State<'_, AppState>,
    workspace_id: String,
    document_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.knowledge.documents.get", json!({
        "workspaceId": workspace_id, "documentId": document_id
    }))
}

#[tauri::command]
fn create_workspace_knowledge_entity(
    state: State<'_, AppState>, workspace_id: String, entity_type: String, canonical_name: String, description: String
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.knowledge.entities.create", json!({
        "workspaceId": workspace_id, "entityType": entity_type, "canonicalName": canonical_name, "description": description
    }))
}

#[tauri::command]
fn list_workspace_knowledge_entities(
    state: State<'_, AppState>, workspace_id: String, limit: Option<u32>
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.knowledge.entities.list", json!({ "workspaceId": workspace_id, "limit": limit.unwrap_or(100) }))
}

#[tauri::command]
fn create_workspace_knowledge_claim(
    state: State<'_, AppState>,
    workspace_id: String,
    subject_entity_id: String,
    predicate: String,
    object_type: String,
    object_entity_id: Option<String>,
    object_text: Option<String>,
    evidence: Vec<Value>,
    idempotency_key: String,
) -> Result<Value, String> {
    let object = match object_type.as_str() {
        "entity" => json!({ "type": "entity", "entityId": object_entity_id.ok_or_else(|| "An object entity is required.".to_string())? }),
        "text" => json!({ "type": "text", "text": object_text.ok_or_else(|| "Object text is required.".to_string())? }),
        _ => return Err("The knowledge claim object type is invalid.".to_string()),
    };
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.knowledge.claims.create", json!({
        "workspaceId": workspace_id, "subjectEntityId": subject_entity_id, "predicate": predicate,
        "object": object, "evidence": evidence, "idempotencyKey": idempotency_key
    }))
}

#[tauri::command]
fn list_workspace_knowledge_claims(
    state: State<'_, AppState>, workspace_id: String, limit: Option<u32>
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.knowledge.claims.list", json!({ "workspaceId": workspace_id, "limit": limit.unwrap_or(100) }))
}

#[tauri::command]
fn review_workspace_knowledge_claim(
    state: State<'_, AppState>, workspace_id: String, claim_id: String, decision: String, rationale: String
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.knowledge.claims.review", json!({
        "workspaceId": workspace_id, "claimId": claim_id, "decision": decision, "rationale": rationale
    }))
}

#[tauri::command]
fn get_workspace_knowledge_graph(
    state: State<'_, AppState>, workspace_id: String, limit: Option<u32>
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("workspace.knowledge.graph.get", json!({ "workspaceId": workspace_id, "limit": limit.unwrap_or(100) }))
}
#[tauri::command]
fn create_knowledge_document(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    source_title: String,
    source_type: String,
    source_origin: String,
    source_owner: Option<String>,
    source_license: String,
    source_usage_constraints: String,
    source_original_uri: Option<String>,
    source_acquired_at: String,
    document_title: String,
    document_media_type: String,
    content: String,
    idempotency_key: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut source = json!({
        "title": source_title,
        "type": source_type,
        "origin": source_origin,
        "license": source_license,
        "usageConstraints": source_usage_constraints,
        "acquiredAt": source_acquired_at
    });
    if let Some(owner) = source_owner {
        source["owner"] = json!(owner);
    }
    if let Some(original_uri) = source_original_uri {
        source["originalUri"] = json!(original_uri);
    }
    runtime.request("knowledge.documents.create", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "source": source,
        "document": { "title": document_title, "mediaType": document_media_type },
        "content": content,
        "idempotencyKey": idempotency_key
    }))
}

#[tauri::command]
fn list_knowledge_sources(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.sources.list", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "limit": limit.unwrap_or(50)
    }))
}


#[tauri::command]
fn search_knowledge(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    query: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.search", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "query": query,
        "limit": limit.unwrap_or(20)
    }))
}


#[tauri::command]
fn list_knowledge_documents(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.documents.list", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "limit": limit.unwrap_or(50)
    }))
}

#[tauri::command]
fn get_knowledge_document(
    state: State<'_, AppState>,
    document_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.documents.get", json!({ "documentId": document_id }))
}


#[tauri::command]
fn create_knowledge_entity(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    entity_type: String,
    canonical_name: String,
    description: Option<String>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.entities.create", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "entityType": entity_type,
        "canonicalName": canonical_name,
        "description": description.unwrap_or_default()
    }))
}

#[tauri::command]
fn list_knowledge_entities(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.entities.list", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "limit": limit.unwrap_or(50)
    }))
}

#[tauri::command]
fn create_knowledge_claim(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    subject_entity_id: String,
    predicate: String,
    object_type: String,
    object_entity_id: Option<String>,
    object_text: Option<String>,
    evidence: Vec<Value>,
    idempotency_key: String,
) -> Result<Value, String> {
    let object = match object_type.as_str() {
        "entity" if object_entity_id.is_some() && object_text.is_none() => json!({
            "type": "entity",
            "entityId": object_entity_id.unwrap()
        }),
        "text" if object_text.is_some() && object_entity_id.is_none() => json!({
            "type": "text",
            "text": object_text.unwrap()
        }),
        _ => return Err("Choose exactly one claim object: an entity or a text value.".to_string()),
    };
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.claims.create", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "subjectEntityId": subject_entity_id,
        "predicate": predicate,
        "object": object,
        "evidence": evidence,
        "idempotencyKey": idempotency_key
    }))
}

#[tauri::command]
fn list_knowledge_claims(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.claims.list", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "limit": limit.unwrap_or(50)
    }))
}

#[tauri::command]
fn review_knowledge_claim(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    claim_id: String,
    decision: String,
    rationale: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.claims.review", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "claimId": claim_id,
        "decision": decision,
        "rationale": rationale
    }))
}

#[tauri::command]
fn get_knowledge_graph(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("knowledge.graph.get", json!({
        "scope": { "organizationId": organization_id, "ventureId": venture_id },
        "limit": limit.unwrap_or(50)
    }))
}

#[tauri::command]
fn reply_to_conversation(
    state: State<'_, AppState>,
    conversation_id: String,
    user_message_id: String,
    model_id: String,
    provider_type: String,
    cloud_consent: bool,
) -> Result<Value, String> {
    let mut payload = json!({
        "providerType": provider_type,
        "conversationId": conversation_id,
        "userMessageId": user_message_id,
        "modelId": model_id
    });

    match provider_type.as_str() {
        "ollama" => {
            if cloud_consent {
                return Err("Cloud consent must not be enabled for a local Ollama request.".to_string());
            }
        }
        "nvidia-nim" => {
            if !cloud_consent {
                return Err("Confirm that this conversation may be sent to NVIDIA before using a hosted model.".to_string());
            }
            require_founder(&state)?;
            let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
            payload["apiKey"] = json!(api_key);
        }
        _ => return Err("SIDON does not support this conversation provider.".to_string()),
    }

    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("conversations.reply", payload)
}


#[tauri::command]
fn nvidia_embed_texts(
    state: State<'_, AppState>,
    model_id: String,
    inputs: Vec<String>,
    input_type: String,
    cloud_consent: bool,
) -> Result<Value, String> {
    if !cloud_consent {
        return Err("Confirm that these text inputs may be sent to NVIDIA before generating hosted embeddings.".to_string());
    }
    if inputs.is_empty() || inputs.len() > 64 || inputs.iter().any(|input| input.trim().is_empty() || input.len() > 40_000) || inputs.iter().map(|input| input.len()).sum::<usize>() > 120_000 {
        return Err("Provide 1 to 64 non-empty text inputs within SIDON's 120,000-character batch limit.".to_string());
    }
    if !matches!(input_type.as_str(), "query" | "passage") {
        return Err("Choose query or passage mode for NVIDIA embeddings.".to_string());
    }
    require_founder(&state)?;
    let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.nvidia.embeddings", json!({
        "modelId": model_id,
        "inputs": inputs,
        "inputType": input_type,
        "apiKey": api_key,
        "cloudConsent": true
    }))
}

#[tauri::command]
fn nvidia_rerank_passages(
    state: State<'_, AppState>,
    model_id: String,
    query: String,
    passages: Vec<String>,
    cloud_consent: bool,
) -> Result<Value, String> {
    if !cloud_consent {
        return Err("Confirm that the query and passages may be sent to NVIDIA before reranking.".to_string());
    }
    if query.trim().is_empty() || query.len() > 16_000 || passages.is_empty() || passages.len() > 128 || passages.iter().any(|passage| passage.trim().is_empty() || passage.len() > 40_000) || passages.iter().map(|passage| passage.len()).sum::<usize>() + query.len() > 160_000 {
        return Err("Provide a query and 1 to 128 non-empty passages within SIDON's 160,000-character batch limit.".to_string());
    }
    require_founder(&state)?;
    let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.nvidia.rerank", json!({
        "modelId": model_id,
        "query": query,
        "passages": passages,
        "apiKey": api_key,
        "cloudConsent": true
    }))
}


#[tauri::command]
fn nvidia_parse_document_page(
    state: State<'_, AppState>,
    model_id: String,
    image_data_url: String,
    cloud_consent: bool,
) -> Result<Value, String> {
    if !cloud_consent {
        return Err("Confirm that this document page may be sent to NVIDIA for parsing.".to_string());
    }
    if image_data_url.len() > 16_777_216 || !image_data_url.starts_with("data:image/") {
        return Err("Provide one PNG or JPEG document page within the 12 MiB image limit.".to_string());
    }
    require_founder(&state)?;
    let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.nvidia.document.parse", json!({
        "modelId": model_id,
        "imageDataUrl": image_data_url,
        "apiKey": api_key,
        "cloudConsent": true
    }))
}

#[tauri::command]
fn nvidia_analyze_image(
    state: State<'_, AppState>,
    model_id: String,
    prompt: String,
    image_data_url: String,
    cloud_consent: bool,
) -> Result<Value, String> {
    if !cloud_consent {
        return Err("Confirm that this image may be sent to NVIDIA for visual analysis.".to_string());
    }
    if prompt.trim().is_empty() || prompt.len() > 8_000 || image_data_url.len() > 16_777_216 || !image_data_url.starts_with("data:image/") {
        return Err("Provide an image and a question within SIDON's supported size limits.".to_string());
    }
    require_founder(&state)?;
    let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.nvidia.vision.analyze", json!({
        "modelId": model_id,
        "prompt": prompt,
        "imageDataUrl": image_data_url,
        "apiKey": api_key,
        "cloudConsent": true
    }))
}

#[tauri::command]
fn nvidia_classify_content_safety(
    state: State<'_, AppState>,
    model_id: String,
    input: String,
    response_text: Option<String>,
    cloud_consent: bool,
) -> Result<Value, String> {
    if !cloud_consent {
        return Err("Confirm that this text may be sent to NVIDIA for safety classification.".to_string());
    }
    if input.trim().is_empty() || input.len() > 12_000 || response_text.as_ref().is_some_and(|value| value.trim().is_empty() || value.len() > 12_000) {
        return Err("Provide input and optional response text within SIDON's 12,000-character limits.".to_string());
    }
    require_founder(&state)?;
    let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.nvidia.safety.classify", json!({
        "modelId": model_id,
        "input": input,
        "responseText": response_text,
        "apiKey": api_key,
        "cloudConsent": true
    }))
}


#[tauri::command]
fn nvidia_detect_pii(
    state: State<'_, AppState>,
    text: String,
    labels: Vec<String>,
    threshold: f64,
    chunk_length: u32,
    overlap: u32,
    flat_ner: bool,
    batch_size: u32,
    cloud_consent: bool,
) -> Result<Value, String> {
    if !cloud_consent {
        return Err("Confirm that this text may be sent to NVIDIA for PII detection.".to_string());
    }
    if text.trim().is_empty()
        || text.chars().count() > 16_384
        || text.len() > 262_144
        || labels.is_empty()
        || labels.len() > 42
        || labels.iter().collect::<std::collections::HashSet<_>>().len() != labels.len()
        || !threshold.is_finite()
        || !(0.01..=1.0).contains(&threshold)
        || !(64..=2048).contains(&chunk_length)
        || overlap >= chunk_length
        || overlap > 512
        || !(1..=16).contains(&batch_size)
    {
        return Err("The PII detection request is outside SIDON's supported limits.".to_string());
    }
    require_founder(&state)?;
    let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.nvidia.pii.detect", json!({
        "modelId": "fastino/gliner2-pii",
        "text": text,
        "labels": labels,
        "threshold": threshold,
        "chunkLength": chunk_length,
        "overlap": overlap,
        "flatNer": flat_ner,
        "batchSize": batch_size,
        "apiKey": api_key,
        "cloudConsent": true
    }))
}

#[tauri::command]
fn nvidia_bnr_enhance(
    app: AppHandle,
    state: State<'_, AppState>,
    audio_data: Vec<u8>,
    intensity_ratio: f32,
    cloud_consent: bool,
) -> Result<Value, String> {
    if !cloud_consent {
        return Err("Confirm that this audio may be sent to NVIDIA for background-noise removal.".to_string());
    }
    if audio_data.len() < 44
        || audio_data.len() > 35_000_000
        || !intensity_ratio.is_finite()
        || !(0.0..=1.0).contains(&intensity_ratio)
    {
        return Err("The BNR audio upload or intensity setting is outside SIDON's supported limits.".to_string());
    }
    require_founder(&state)?;
    let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
    let request_context = {
        let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
        runtime.request_context("models.nvidia.bnr.enhance")?
    };
    let app_data_dir = app.path().app_data_dir().map_err(|_| "SIDON's application data directory is unavailable.".to_string())?;
    let input_dir = app_data_dir.join("tmp").join("nvidia-bnr");
    let output_dir = app_data_dir.join("artifacts").join("nvidia-bnr");
    std::fs::create_dir_all(&input_dir).map_err(|_| "SIDON could not create its temporary audio directory.".to_string())?;
    std::fs::create_dir_all(&output_dir).map_err(|_| "SIDON could not create its audio artifact directory.".to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&input_dir, std::fs::Permissions::from_mode(0o700));
        let _ = std::fs::set_permissions(&output_dir, std::fs::Permissions::from_mode(0o700));
    }

    let artifact_id = uuid::Uuid::new_v4().to_string();
    let input_path = input_dir.join(format!("{artifact_id}.input.wav"));
    let output_path = output_dir.join(format!("{artifact_id}.wav"));
    if std::fs::write(&input_path, &audio_data).is_err() {
        let _ = std::fs::remove_file(&input_path);
        return Err("SIDON could not stage the audio for enhancement.".to_string());
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&input_path, std::fs::Permissions::from_mode(0o600));
    }

    let result = request_context.request("models.nvidia.bnr.enhance", json!({
        "modelId": "background-noise-removal",
        "dataRoot": app_data_dir.to_string_lossy(),
        "inputPath": input_path.to_string_lossy(),
        "outputPath": output_path.to_string_lossy(),
        "intensityRatio": intensity_ratio,
        "apiKey": api_key,
        "cloudConsent": true
    }), std::time::Duration::from_secs(360));
    let _ = std::fs::remove_file(&input_path);
    result
}

#[tauri::command]
fn nvidia_analyze_ising_plot(
    state: State<'_, AppState>,
    prompt: String,
    image_data_url: String,
    max_tokens: u32,
    temperature: f64,
    top_p: f64,
    cloud_consent: bool,
) -> Result<Value, String> {
    if !cloud_consent {
        return Err("Confirm that this calibration image and prompt may be sent to NVIDIA.".to_string());
    }
    if prompt.trim().is_empty()
        || prompt.chars().count() > 8_000
        || image_data_url.len() < 32
        || image_data_url.len() > 256 * 1024
        || !(image_data_url.starts_with("data:image/png;base64,")
            || image_data_url.starts_with("data:image/jpeg;base64,")
            || image_data_url.starts_with("data:image/jpg;base64,"))
        || !(1..=32_768).contains(&max_tokens)
        || !temperature.is_finite()
        || !(0.0..=1.0).contains(&temperature)
        || !top_p.is_finite()
        || !(0.0..=1.0).contains(&top_p)
    {
        return Err("The Ising Calibration request is outside SIDON's supported limits.".to_string());
    }
    require_founder(&state)?;
    let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.nvidia.scientific.analyze", json!({
        "modelId": "nvidia/ising-calibration-1.5-31b",
        "prompt": prompt,
        "imageDataUrl": image_data_url,
        "maxTokens": max_tokens,
        "temperature": temperature,
        "topP": top_p,
        "apiKey": api_key,
        "cloudConsent": true
    }))
}

#[tauri::command]
fn nvidia_structured_prediction(
    state: State<'_, AppState>,
    model_id: String,
    payload: Value,
    cloud_consent: bool,
) -> Result<Value, String> {
    if !cloud_consent {
        return Err("Confirm that this structured dataset may be sent to NVIDIA for prediction.".to_string());
    }
    let payload_size = serde_json::to_vec(&payload).map_err(|_| "SIDON could not validate the structured-data request.".to_string())?.len();
    if payload_size > 2 * 1024 * 1024 {
        return Err("The structured-data payload exceeds SIDON's 2 MiB request limit.".to_string());
    }
    require_founder(&state)?;
    let api_key = provider_credentials::nvidia_api_key_for_runtime()?;
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("models.nvidia.structured.predict", json!({
        "modelId": model_id,
        "payload": payload,
        "apiKey": api_key,
        "cloudConsent": true
    }))
}

#[tauri::command]
fn list_operations(
    state: State<'_, AppState>,
    organization_id: String,
    venture_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut payload = json!({ "limit": limit.unwrap_or(50) });
    payload["scope"] = selected_scope(Some(organization_id), Some(venture_id))?.expect("required scope");
    runtime.request("operations.list", payload)
}

#[tauri::command]
fn create_operation(
    state: State<'_, AppState>,
    objective: String,
    category: String,
    priority: String,
    organization_id: Option<String>,
    venture_id: Option<String>,
    project_id: Option<String>,
    input_refs: Option<Vec<String>>,
    idempotency_key: Option<String>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required to create an operation.".to_string())?;
    if let Some(project_id) = project_id {
        scope["projectId"] = json!(project_id);
    }
    let mut payload = json!({
        "scope": scope,
        "objective": objective,
        "category": category,
        "priority": priority
    });
    if let Some(input_refs) = input_refs {
        payload["inputRefs"] = json!(input_refs);
    }
    if let Some(idempotency_key) = idempotency_key {
        payload["idempotencyKey"] = json!(idempotency_key);
    }
    runtime.request("operations.create", payload)
}

#[tauri::command]
fn get_operation(state: State<'_, AppState>, operation_id: String) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("operations.get", json!({ "operationId": operation_id }))
}

#[tauri::command]
fn list_operation_history(state: State<'_, AppState>, operation_id: String) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("operations.history", json!({ "operationId": operation_id }))
}

#[tauri::command]
fn classify_operation(
    state: State<'_, AppState>,
    operation_id: String,
    expected_version: u32,
    risk: String,
    procedure_id: String,
    procedure_version: String,
    acceptance_criteria: Value,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("operations.classify", json!({
        "operationId": operation_id,
        "expectedVersion": expected_version,
        "risk": risk,
        "procedure": { "procedureId": procedure_id, "version": procedure_version },
        "acceptanceCriteria": acceptance_criteria,
        "reason": reason
    }))
}

#[tauri::command]
fn transition_operation(
    state: State<'_, AppState>,
    operation_id: String,
    expected_version: u32,
    from: String,
    to: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.request("operations.transition", json!({
        "operationId": operation_id,
        "expectedVersion": expected_version,
        "from": from,
        "to": to,
        "reason": reason
    }))
}

#[tauri::command]
fn list_procedures(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("procedures.list", json!({ "scope": scope, "limit": limit.unwrap_or(50) }))
}

#[tauri::command]
fn create_procedure(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    definition: Value,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("procedures.create", json!({ "scope": scope, "definition": definition }))
}

#[tauri::command]
fn get_procedure(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    procedure_id: String,
    version: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("procedures.get", json!({ "scope": scope, "procedureId": procedure_id, "version": version }))
}

#[tauri::command]
fn list_procedure_history(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    procedure_id: String,
    version: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("procedures.history", json!({ "scope": scope, "procedureId": procedure_id, "version": version }))
}

#[tauri::command]
fn review_procedure(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    procedure_id: String,
    version: String,
    decision: String,
    checklist_passed: bool,
    security_review_passed: bool,
    report_ref: String,
    findings: Vec<String>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("procedures.review", json!({
        "scope": scope,
        "procedureId": procedure_id,
        "version": version,
        "decision": decision,
        "checklistPassed": checklist_passed,
        "securityReviewPassed": security_review_passed,
        "reportRef": report_ref,
        "findings": findings
    }))
}

#[tauri::command]
fn transition_procedure(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    procedure_id: String,
    version: String,
    target: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("procedures.transition", json!({
        "scope": scope,
        "procedureId": procedure_id,
        "version": version,
        "target": target,
        "reason": reason
    }))
}

#[tauri::command]
fn list_procedure_publication_requests(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("procedures.publication-requests", json!({ "scope": scope }))
}

#[tauri::command]
fn request_procedure_publication(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    procedure_id: String,
    version: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("procedures.publication-request", json!({
        "scope": scope,
        "procedureId": procedure_id,
        "version": version,
        "reason": reason
    }))
}

#[tauri::command]
fn decide_procedure_publication(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    request_id: String,
    decision: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("procedures.publication-decide", json!({
        "scope": scope,
        "requestId": request_id,
        "decision": decision,
        "reason": reason
    }))
}

#[tauri::command]
fn create_agent(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    agent_id: String,
    name: String,
    role: String,
    skills: Option<Vec<Value>>,
    knowledge_collection_refs: Option<Vec<String>>,
    procedure_refs: Option<Vec<Value>>,
    tool_refs: Option<Vec<String>>,
    permission_grant_refs: Option<Vec<String>>,
    learning_objectives: Option<Vec<String>>,
    budget_policy_ref: Option<String>,
    template_ref: Option<Value>,
    mission: Option<String>,
    responsibilities: Option<Vec<String>>,
    project_ids: Option<Vec<String>>,
    enable_repository_read: Option<bool>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    scope["projectIds"] = json!(project_ids.unwrap_or_default());
    runtime.request("agents.create", json!({
        "scope": scope,
        "agentId": agent_id,
        "name": name,
        "role": role,
        "skills": skills.unwrap_or_default(),
        "knowledgeCollectionRefs": knowledge_collection_refs.unwrap_or_default(),
        "procedureRefs": procedure_refs.unwrap_or_default(),
        "toolRefs": tool_refs.unwrap_or_default(),
        "permissionGrantRefs": permission_grant_refs.unwrap_or_default(),
        "learningObjectives": learning_objectives.unwrap_or_default(),
        "budgetPolicyRef": budget_policy_ref,
        "templateRef": template_ref,
        "mission": mission,
        "responsibilities": responsibilities,
        "enableRepositoryRead": enable_repository_read.unwrap_or(false)
    }))
}

#[tauri::command]
fn list_agents(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("agents.list", json!({ "scope": scope, "limit": limit.unwrap_or(50) }))
}

#[tauri::command]
fn get_agent(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    agent_id: String,
    profile_version: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    let mut payload = json!({ "scope": scope, "agentId": agent_id });
    if let Some(profile_version) = profile_version { payload["profileVersion"] = json!(profile_version); }
    runtime.request("agents.get", payload)
}

#[tauri::command]
fn evaluate_agent_profile(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    agent_id: String,
    profile_version: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    let mut payload = json!({ "scope": scope, "agentId": agent_id });
    if let Some(profile_version) = profile_version { payload["profileVersion"] = json!(profile_version); }
    runtime.request("agents.evaluate", payload)
}

#[tauri::command]
fn activate_agent_profile(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    agent_id: String,
    profile_version: Option<u32>,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    let mut payload = json!({ "scope": scope, "agentId": agent_id, "reason": reason });
    if let Some(profile_version) = profile_version { payload["profileVersion"] = json!(profile_version); }
    runtime.request("agents.activate", payload)
}

#[tauri::command]
fn list_agent_repository_grants(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    agent_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("agents.repository-grants.list", json!({ "scope": scope, "agentId": agent_id }))
}

#[tauri::command]
fn revoke_agent_repository_grant(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    agent_id: String,
    project_id: String,
    grant_id: String,
    version: u32,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("agents.repository-grants.revoke", json!({
        "scope": scope, "agentId": agent_id, "projectId": project_id,
        "grantId": grant_id, "version": version, "reason": reason
    }))
}

#[tauri::command]
fn create_agent_assignment(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    project_id: Option<String>,
    mut assignment: Value,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    if let Some(project_id) = project_id {
        scope["projectId"] = json!(project_id);
    }
    let object = assignment.as_object_mut()
        .ok_or_else(|| "Agent assignment details must be an object.".to_string())?;
    object.insert("scope".to_string(), scope);
    runtime.request("agents.assignments.create", assignment)
}

#[tauri::command]
fn list_agent_assignments(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    operation_id: Option<String>,
    agent_id: Option<String>,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    let mut payload = json!({ "scope": scope, "limit": limit.unwrap_or(50) });
    if let Some(operation_id) = operation_id { payload["operationId"] = json!(operation_id); }
    if let Some(agent_id) = agent_id { payload["agentId"] = json!(agent_id); }
    runtime.request("agents.assignments.list", payload)
}

#[tauri::command]
fn list_agent_assignment_history(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    assignment_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("agents.assignments.history", json!({
        "scope": scope,
        "assignmentId": assignment_id
    }))
}

#[tauri::command]
fn decide_agent_assignment(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    assignment_id: String,
    expected_version: u32,
    decision: String,
    reason: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    runtime.request("agents.assignments.decide", json!({
        "scope": scope,
        "assignmentId": assignment_id,
        "expectedVersion": expected_version,
        "decision": decision,
        "reason": reason
    }))
}

#[tauri::command]
fn create_agent_run(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    project_id: Option<String>,
    assignment_id: String,
    idempotency_key: String,
    task_type: Option<String>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    if let Some(project_id) = project_id { scope["projectId"] = json!(project_id); }
    runtime.request("agents.runs.create", json!({
        "scope": scope, "assignmentId": assignment_id,
        "taskType": task_type.unwrap_or_else(|| "planning".to_string()), "idempotencyKey": idempotency_key
    }))
}

#[tauri::command]
fn list_agent_runs(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    assignment_id: Option<String>,
    limit: Option<u32>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    let mut payload = json!({ "scope": scope, "limit": limit.unwrap_or(50) });
    if let Some(assignment_id) = assignment_id { payload["assignmentId"] = json!(assignment_id); }
    runtime.request("agents.runs.list", payload)
}

#[tauri::command]
fn list_agent_run_history(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    project_id: Option<String>,
    run_id: String,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    if let Some(project_id) = project_id { scope["projectId"] = json!(project_id); }
    runtime.request("agents.runs.history", json!({ "scope": scope, "runId": run_id }))
}

#[tauri::command]
fn verify_agent_run(
    state: State<'_, AppState>,
    organization_id: Option<String>,
    venture_id: Option<String>,
    project_id: Option<String>,
    run_id: String,
    decision: String,
    summary: String,
    report_ref: String,
    criteria_results: Vec<Value>,
) -> Result<Value, String> {
    let mut runtime = state.runtime.lock().map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    let mut scope = selected_scope(organization_id, venture_id)?
        .ok_or_else(|| "A selected organization and venture are required.".to_string())?;
    if let Some(project_id) = project_id {
        scope["projectId"] = json!(project_id);
    }
    runtime.request("agents.runs.verify", json!({
        "scope": scope,
        "runId": run_id,
        "decision": decision,
        "summary": summary,
        "reportRef": report_ref,
        "criteriaResults": criteria_results
    }))
}

#[tauri::command]
fn restart_runtime(state: State<'_, AppState>) -> Result<(), String> {
    let mut broker = state.repository_broker.lock()
        .map_err(|_| "Repository broker lock is unavailable.".to_string())?;
    broker.stop();
    let mut runtime = state.runtime.lock()
        .map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.restart()?;
    let config = runtime.repository_broker_launch_config()?;
    *broker = repository_broker_server::RepositoryBrokerServer::start(
        config,
        Arc::clone(&state.repository_roots),
    )?;
    Ok(())
}

#[tauri::command]
fn simulate_runtime_crash(state: State<'_, AppState>) -> Result<(), String> {
    let mut broker = state.repository_broker.lock()
        .map_err(|_| "Repository broker lock is unavailable.".to_string())?;
    broker.stop();
    let mut runtime = state.runtime.lock()
        .map_err(|_| "Runtime manager lock is unavailable.".to_string())?;
    runtime.simulate_crash()
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700))?;
            let repository_roots = Arc::new(
                repository_roots::RepositoryRootRegistry::new(&dir)
                    .map_err(std::io::Error::other)?,
            );
            let mut runtime = RuntimeManager::start(dir).map_err(std::io::Error::other)?;
            let broker_config = runtime.repository_broker_launch_config()
                .map_err(std::io::Error::other)?;
            let repository_broker = repository_broker_server::RepositoryBrokerServer::start(
                broker_config,
                Arc::clone(&repository_roots),
            ).map_err(std::io::Error::other)?;
            app.manage(AppState {
                runtime: Mutex::new(runtime),
                repository_roots,
                repository_broker: Mutex::new(repository_broker),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            auth_status,
            auth_bootstrap,
            auth_login,
            auth_logout,
            list_auth_sessions,
            revoke_auth_session,
            change_own_password,
            create_identity,
            list_identities,
            set_identity_status,
            reset_identity_credential,
            runtime_health,
            save_nvidia_api_key,
            nvidia_api_key_status,
            test_nvidia_api_connection,
            remove_nvidia_api_key,
            get_ollama_status,
            list_ollama_models,
            create_model_profile,
            list_model_profiles,
            assign_agent_model_profile,
            list_agent_model_assignments,
            list_scopes,
            list_workspaces,
            create_conversation,
            list_conversations,
            get_conversation,
            list_conversation_messages,
            create_conversation_message,
            create_workspace_conversation,
            list_workspace_conversations,
            list_workspace_conversation_messages,
            create_workspace_conversation_message,
            reply_to_workspace_conversation,
            create_knowledge_document,
            create_workspace_knowledge_document,
            export_personal_knowledge_vault,
            list_workspace_knowledge_sources,
            list_workspace_knowledge_documents,
            get_workspace_knowledge_document,
            create_workspace_knowledge_entity,
            list_workspace_knowledge_entities,
            create_workspace_knowledge_claim,
            list_workspace_knowledge_claims,
            review_workspace_knowledge_claim,
            get_workspace_knowledge_graph,
            search_workspace_knowledge,
            list_knowledge_sources,
            search_knowledge,
            get_knowledge_document,
            list_knowledge_documents,
            create_knowledge_entity,
            list_knowledge_entities,
            create_knowledge_claim,
            list_knowledge_claims,
            review_knowledge_claim,
            get_knowledge_graph,
            reply_to_conversation,
            nvidia_embed_texts,
            nvidia_rerank_passages,
            nvidia_parse_document_page,
            nvidia_analyze_image,
            nvidia_classify_content_safety,
            nvidia_detect_pii,
            nvidia_analyze_ising_plot,
            nvidia_bnr_enhance,
            nvidia_structured_prediction,
            list_tasks,
            create_task,
            create_workspace,
            create_personal_workspace,
            list_workspace_tasks,
            create_workspace_task,
            set_workspace_task_status,
            update_workspace_task,
            create_organization,
            create_venture,
            create_project,
            list_projects,
            register_project_repository_root,
            list_project_repository_roots,
            revoke_project_repository_root,
            set_scope_membership,
            set_workspace_member_role,
            get_workspace_access,
            list_workspace_members,
            remove_workspace_member,
            create_workspace_invitation,
            list_workspace_invitations,
            revoke_workspace_invitation,
            accept_workspace_invitation,
            create_workspace_owner_transfer,
            list_workspace_owner_transfers,
            accept_workspace_owner_transfer,
            cancel_workspace_owner_transfer,
            list_operations,
            create_operation,
            get_operation,
            list_operation_history,
            classify_operation,
            transition_operation,
            list_procedures,
            create_procedure,
            get_procedure,
            list_procedure_history,
            review_procedure,
            transition_procedure,
            list_procedure_publication_requests,
            request_procedure_publication,
            decide_procedure_publication,
            create_agent,
            list_agents,
            evaluate_agent_profile,
            activate_agent_profile,
            list_agent_repository_grants,
            revoke_agent_repository_grant,
            get_agent,
            create_agent_assignment,
            list_agent_assignments,
            list_agent_assignment_history,
            decide_agent_assignment,
            create_agent_run,
            list_agent_runs,
            list_agent_run_history,
            verify_agent_run,
            restart_runtime,
            simulate_runtime_crash
        ])
        .build(tauri::generate_context!())
        .expect("failed to build SIDON desktop application")
        .run(|_app, event| {
            if let tauri::RunEvent::Exit = event {
                // RuntimeManager is dropped with application state.
            }
        });
}

#[cfg(test)]
mod tests {
    use super::selected_scope;

    #[test]
    fn selected_scope_accepts_default_or_complete_scope() {
        assert!(selected_scope(None, None).unwrap().is_none());
        let scope = selected_scope(Some("org-1".to_string()), Some("venture-1".to_string()))
            .unwrap()
            .unwrap();
        assert_eq!(scope["organizationId"], "org-1");
        assert_eq!(scope["ventureId"], "venture-1");
    }

    #[test]
    fn selected_scope_rejects_partial_scope() {
        assert!(selected_scope(Some("org-1".to_string()), None).is_err());
        assert!(selected_scope(None, Some("venture-1".to_string())).is_err());
    }
}
