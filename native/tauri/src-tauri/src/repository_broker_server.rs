//! Private Linux native-to-runtime repository broker.
//!
//! The runtime is the only permitted peer. Each request is authorized by the
//! runtime against its durable invocation receipt and live agent-run lease;
//! native code then resolves the exact registered root and either inventories
//! filtered relative paths or filters one file before returning it. No absolute
//! filesystem path crosses this socket.

use crate::{
    repository_broker_protocol::{
        read_frame, write_response_frame, RepositoryInventoryRequest, RepositoryReadRequest, RepositoryReadResponse,
        MAX_FILE_BYTES, PROTOCOL_VERSION,
    },
    repository_inspection::{inspect_repository_file, inventory_repository, MAX_RESPONSE_TEXT_BYTES},
    repository_roots::RepositoryRootRegistry,
    runtime::{RepositoryBrokerLaunchConfig, RuntimeRequestContext},
};
use serde_json::{json, Value};
use std::{
    fs,
    os::fd::AsRawFd,
    os::unix::{
        fs::{FileTypeExt, PermissionsExt},
        net::{UnixListener, UnixStream},
    },
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    thread::{self, JoinHandle},
    time::Duration,
};

const MAX_INSPECTED_BYTES: usize = 256 * 1024;

pub(crate) struct RepositoryBrokerServer {
    socket_path: PathBuf,
    running: Arc<AtomicBool>,
    worker: Option<JoinHandle<()>>,
}

impl RepositoryBrokerServer {
    pub(crate) fn start(
        config: RepositoryBrokerLaunchConfig,
        roots: Arc<RepositoryRootRegistry>,
    ) -> Result<Self, String> {
        if config.expected_pid == 0 || config.capability.len() != 64 ||
            !config.capability.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err("Repository broker launch identity is invalid.".into());
        }
        if let Ok(metadata) = fs::symlink_metadata(&config.socket_path) {
            if !metadata.file_type().is_socket() {
                return Err("The existing repository broker endpoint is not a socket.".into());
            }
            fs::remove_file(&config.socket_path)
                .map_err(|_| "SIDON could not replace its stale repository broker socket.".to_string())?;
        }
        let listener = UnixListener::bind(&config.socket_path)
            .map_err(|_| "SIDON could not create its private repository broker socket.".to_string())?;
        fs::set_permissions(&config.socket_path, fs::Permissions::from_mode(0o600))
            .map_err(|_| "SIDON could not secure its repository broker socket.".to_string())?;
        listener.set_nonblocking(true)
            .map_err(|_| "SIDON could not configure its repository broker socket.".to_string())?;

        let running = Arc::new(AtomicBool::new(true));
        let worker_running = Arc::clone(&running);
        let socket_path = config.socket_path.clone();
        let worker = thread::Builder::new()
            .name("sidon-repository-broker".into())
            .spawn(move || {
                while worker_running.load(Ordering::Acquire) {
                    match listener.accept() {
                        Ok((mut stream, _)) => {
                            let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
                            let _ = stream.set_write_timeout(Some(Duration::from_secs(10)));
                            let _ = handle_connection(
                                &mut stream,
                                config.expected_pid,
                                &config.capability,
                                &config.runtime_context,
                                &roots,
                            );
                        }
                        Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                            thread::sleep(Duration::from_millis(20));
                        }
                        Err(_) => {
                            if worker_running.load(Ordering::Acquire) {
                                thread::sleep(Duration::from_millis(50));
                            }
                        }
                    }
                }
            })
            .map_err(|_| "SIDON could not start its repository broker worker.".to_string())?;

        Ok(Self { socket_path, running, worker: Some(worker) })
    }

    pub(crate) fn stop(&mut self) {
        self.running.store(false, Ordering::Release);
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
        let _ = fs::remove_file(&self.socket_path);
    }
}

impl Drop for RepositoryBrokerServer {
    fn drop(&mut self) {
        self.stop();
    }
}

fn handle_connection(
    stream: &mut UnixStream,
    expected_pid: u32,
    capability: &str,
    runtime: &RuntimeRequestContext,
    roots: &RepositoryRootRegistry,
) -> Result<(), String> {
    verify_runtime_peer(stream, expected_pid)?;
    let payload = read_frame(stream)?;
    let value: Value = serde_json::from_slice(&payload)
        .map_err(|_| "Repository broker request is malformed.".to_string())?;
    let operation = value.get("operation").and_then(Value::as_str)
        .ok_or_else(|| "Repository broker operation is missing.".to_string())?
        .to_string();
    let request_id = value.get("requestId").and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty() && value.len() <= 128)
        .ok_or_else(|| "Repository broker request identity is invalid.".to_string())?
        .to_string();

    let result = match operation.as_str() {
        "repository.read" => {
            let request: RepositoryReadRequest = serde_json::from_value(value)
                .map_err(|_| "Repository broker read request is malformed.".to_string())?;
            process_read_request(&request, capability, runtime, roots)
                .map(|content| content.into_bytes())
        }
        "repository.inventory" => {
            let request: RepositoryInventoryRequest = serde_json::from_value(value)
                .map_err(|_| "Repository broker inventory request is malformed.".to_string())?;
            process_inventory_request(&request, capability, runtime, roots)
        }
        _ => Err("Unsupported repository broker protocol operation.".into()),
    };
    let response = match result {
        Ok(content) => RepositoryReadResponse {
            version: PROTOCOL_VERSION,
            request_id: request_id.clone(),
            ok: true,
            content_base64: Some(base64_encode(&content)),
            error: None,
        },
        Err(error) => RepositoryReadResponse {
            version: PROTOCOL_VERSION,
            request_id: request_id.clone(),
            ok: false,
            content_base64: None,
            error: Some(error.chars().take(512).collect()),
        },
    };
    response.validate(&request_id)?;
    let encoded = serde_json::to_vec(&response)
        .map_err(|_| "Repository broker response could not be encoded.".to_string())?;
    write_response_frame(stream, &encoded)
}

fn process_read_request(
    request: &RepositoryReadRequest,
    capability: &str,
    runtime: &RuntimeRequestContext,
    roots: &RepositoryRootRegistry,
) -> Result<String, String> {
    request.validate(capability.as_bytes())?;
    if request.max_bytes > MAX_INSPECTED_BYTES || request.max_bytes > MAX_FILE_BYTES {
        return Err("Repository inspection is limited to 256 KiB per file.".into());
    }

    let authorization_payload = json!({
        "invocationId": request.invocation_id,
        "organizationId": request.organization_id,
        "ventureId": request.venture_id,
        "projectId": request.project_id,
        "rootId": request.root_id,
        "rootVersion": request.root_version,
        "relativePath": request.relative_path,
        "maxBytes": request.max_bytes
    });
    let first_authorization = authorize_with_runtime(runtime, authorization_payload.clone())?;
    let root = roots.resolve_active_root(
        &request.root_id,
        &request.organization_id,
        &request.venture_id,
        &request.project_id,
        request.root_version,
    )?;
    let inspected = inspect_repository_file(&root, &request.relative_path, request.max_bytes)?;
    if inspected.text.len() > MAX_RESPONSE_TEXT_BYTES {
        return Err("The filtered repository response exceeds the output limit.".into());
    }

    // Recheck the live receipt/lease and root registration after I/O, before
    // any repository content is returned to the runtime.
    let second_authorization = authorize_with_runtime(runtime, authorization_payload)?;
    if first_authorization.get("runId") != second_authorization.get("runId")
        || first_authorization.get("workerId") != second_authorization.get("workerId")
        || first_authorization.get("assignmentId") != second_authorization.get("assignmentId")
    {
        return Err("Repository read authorization changed during inspection.".into());
    }
    roots.resolve_active_root(
        &request.root_id,
        &request.organization_id,
        &request.venture_id,
        &request.project_id,
        request.root_version,
    )?;
    Ok(inspected.text)
}

fn process_inventory_request(
    request: &RepositoryInventoryRequest,
    capability: &str,
    runtime: &RuntimeRequestContext,
    roots: &RepositoryRootRegistry,
) -> Result<Vec<u8>, String> {
    request.validate(capability.as_bytes())?;
    let authorization_payload = json!({
        "invocationId": request.invocation_id,
        "organizationId": request.organization_id,
        "ventureId": request.venture_id,
        "projectId": request.project_id,
        "rootId": request.root_id,
        "rootVersion": request.root_version,
        "maxDepth": request.max_depth,
        "maxEntries": request.max_entries
    });
    let first_authorization = authorize_with_runtime_operation(
        runtime, "repository.inventory.authorize", authorization_payload.clone()
    )?;
    let root = roots.resolve_active_root(
        &request.root_id, &request.organization_id, &request.venture_id,
        &request.project_id, request.root_version,
    )?;
    let inventory = inventory_repository(&root, request.max_depth, request.max_entries)?;
    let encoded = serde_json::to_vec(&json!({
        "relativePaths": inventory.relative_paths,
        "truncated": inventory.truncated
    })).map_err(|_| "Repository inventory could not be encoded.".to_string())?;
    if encoded.len() > 1024 * 1024 {
        return Err("Repository inventory exceeds the response limit.".into());
    }
    let second_authorization = authorize_with_runtime_operation(
        runtime, "repository.inventory.authorize", authorization_payload
    )?;
    if first_authorization.get("runId") != second_authorization.get("runId")
        || first_authorization.get("workerId") != second_authorization.get("workerId")
        || first_authorization.get("assignmentId") != second_authorization.get("assignmentId")
    {
        return Err("Repository inventory authorization changed during inspection.".into());
    }
    roots.resolve_active_root(
        &request.root_id, &request.organization_id, &request.venture_id,
        &request.project_id, request.root_version,
    )?;
    Ok(encoded)
}

fn authorize_with_runtime(
    runtime: &RuntimeRequestContext,
    payload: Value,
) -> Result<Value, String> {
    authorize_with_runtime_operation(runtime, "repository.read.authorize", payload)
}

fn authorize_with_runtime_operation(
    runtime: &RuntimeRequestContext,
    operation: &str,
    payload: Value,
) -> Result<Value, String> {
    let result = runtime.request(operation, payload, Duration::from_secs(3))?;
    if result.get("authorized").and_then(Value::as_bool) != Some(true)
        || result.get("runId").and_then(Value::as_str).is_none()
        || result.get("workerId").and_then(Value::as_str).is_none()
        || result.get("assignmentId").and_then(Value::as_str).is_none()
    {
        return Err("The runtime did not authorize this repository operation.".into());
    }
    Ok(result)
}

#[cfg(target_os = "linux")]
fn verify_runtime_peer(stream: &UnixStream, expected_pid: u32) -> Result<(), String> {
    let mut credentials: libc::ucred = unsafe { std::mem::zeroed() };
    let mut length = std::mem::size_of::<libc::ucred>() as libc::socklen_t;
    // SAFETY: credentials and length are valid writable buffers and the stream
    // owns a live Unix socket descriptor for the duration of this call.
    let result = unsafe {
        libc::getsockopt(
            stream.as_raw_fd(),
            libc::SOL_SOCKET,
            libc::SO_PEERCRED,
            &mut credentials as *mut _ as *mut libc::c_void,
            &mut length,
        )
    };
    if result != 0
        || length as usize != std::mem::size_of::<libc::ucred>()
        || credentials.pid <= 0
        || credentials.pid as u32 != expected_pid
        || credentials.uid != unsafe { libc::geteuid() }
    {
        return Err("Repository broker rejected an unexpected runtime process.".into());
    }
    Ok(())
}

#[cfg(not(target_os = "linux"))]
fn verify_runtime_peer(_stream: &UnixStream, _expected_pid: u32) -> Result<(), String> {
    Err("The repository broker currently supports Linux desktop runtimes only.".into())
}

fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut output = String::with_capacity((input.len() + 2) / 3 * 4);
    for chunk in input.chunks(3) {
        let a = chunk[0] as usize;
        let b = chunk.get(1).copied().unwrap_or(0) as usize;
        let c = chunk.get(2).copied().unwrap_or(0) as usize;
        output.push(TABLE[a >> 2] as char);
        output.push(TABLE[((a & 0x03) << 4) | (b >> 4)] as char);
        output.push(if chunk.len() > 1 { TABLE[((b & 0x0f) << 2) | (c >> 6)] as char } else { '=' });
        output.push(if chunk.len() > 2 { TABLE[c & 0x3f] as char } else { '=' });
    }
    output
}


#[cfg(test)]
mod tests {
    use super::base64_encode;

    #[test]
    fn encodes_empty_and_padded_base64_payloads() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(base64_encode(b"SIDON repository"), "U0lET04gcmVwb3NpdG9yeQ==");
    }
}
