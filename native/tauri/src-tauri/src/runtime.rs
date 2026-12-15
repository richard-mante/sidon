use rand::RngCore;
use serde_json::{json, Value};
use std::{
    fs,
    io::{BufRead, BufReader, Write},
    os::fd::AsRawFd,
    os::unix::{fs::PermissionsExt, net::UnixStream, process::CommandExt},
    path::PathBuf,
    process::{Child, Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;


#[derive(Clone)]
pub struct RuntimeRequestContext {
    socket_path: PathBuf,
    capability: String,
    repository_broker_capability: String,
    repository_broker_socket_path: PathBuf,
    session_token: Option<String>,
}

impl RuntimeRequestContext {
    pub fn request(&self, operation: &str, payload: Value, timeout: Duration) -> Result<Value, String> {
        let mut stream = UnixStream::connect(&self.socket_path)
            .map_err(|e| format!("Could not connect to the local runtime: {e}"))?;
        stream.set_read_timeout(Some(Duration::from_secs(3))).map_err(|e| e.to_string())?;
        stream.set_write_timeout(Some(Duration::from_secs(3))).map_err(|e| e.to_string())?;

        let hello = json!({
            "type": "hello",
            "version": 1,
            "capability": self.capability,
            "sessionToken": self.session_token
        });
        writeln!(stream, "{hello}").map_err(|e| e.to_string())?;
        let mut reader = BufReader::new(stream.try_clone().map_err(|e| e.to_string())?);
        let mut line = String::new();
        reader.read_line(&mut line).map_err(|e| e.to_string())?;
        let handshake: Value = serde_json::from_str(&line).map_err(|e| e.to_string())?;
        if handshake.get("ok").and_then(Value::as_bool) != Some(true) {
            return Err(handshake.pointer("/error/message").and_then(Value::as_str)
                .unwrap_or("Runtime rejected native-host authentication.").to_string());
        }

        stream.set_read_timeout(Some(timeout)).map_err(|e| e.to_string())?;
        let request = json!({
            "version": 1,
            "requestId": Uuid::new_v4().to_string(),
            "operation": operation,
            "payload": payload
        });
        writeln!(stream, "{request}").map_err(|e| e.to_string())?;
        line.clear();
        reader.read_line(&mut line).map_err(|e| e.to_string())?;
        let response: Value = serde_json::from_str(&line).map_err(|e| e.to_string())?;
        if response.get("ok").and_then(Value::as_bool) != Some(true) {
            return Err(response.pointer("/error/message").and_then(Value::as_str)
                .unwrap_or("Runtime request failed.").to_string());
        }
        response.get("result").cloned().ok_or_else(|| "Runtime returned an empty result.".to_string())
    }
}

pub struct RepositoryBrokerLaunchConfig {
    pub socket_path: PathBuf,
    pub capability: String,
    pub expected_pid: u32,
    pub runtime_context: RuntimeRequestContext,
}

pub struct RuntimeManager {
    child: Option<Child>,
    socket_path: PathBuf,
    database_path: PathBuf,
    runtime_entry: PathBuf,
    workspace_root: PathBuf,
    capability: String,
    session_token: Option<String>,
    identity: Option<Value>,
}

impl RuntimeManager {
    pub fn start(app_data_dir: PathBuf) -> Result<Self, String> {
        let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let workspace_root = manifest.join("../../../").canonicalize().map_err(|e| e.to_string())?;
        let runtime_entry = workspace_root.join("apps/runtime/src/index.ts");
        if !runtime_entry.exists() {
            return Err(format!("SIDON runtime source was not found at {}.", runtime_entry.display()));
        }
        fs::create_dir_all(&app_data_dir).map_err(|e| e.to_string())?;
        let runtime_dir = app_data_dir.join("runtime");
        fs::create_dir_all(&runtime_dir).map_err(|e| e.to_string())?;
        fs::set_permissions(&runtime_dir, fs::Permissions::from_mode(0o700)).map_err(|e| e.to_string())?;

        let mut manager = Self {
            child: None,
            socket_path: runtime_dir.join("sidon.sock"),
            database_path: app_data_dir.join("sidon.sqlite3"),
            runtime_entry,
            workspace_root,
            capability: String::new(),
            repository_broker_capability: String::new(),
            repository_broker_socket_path: runtime_dir.join("repository-broker.sock"),
            session_token: None,
            identity: None,
        };
        manager.spawn_runtime()?;
        Ok(manager)
    }

    fn spawn_runtime(&mut self) -> Result<(), String> {
        let _ = fs::remove_file(&self.socket_path);
        let mut secret = [0_u8; 32];
        rand::thread_rng().fill_bytes(&mut secret);
        self.capability = secret.iter().map(|b| format!("{b:02x}")).collect();

        let mut broker_secret = [0_u8; 32];
        rand::thread_rng().fill_bytes(&mut broker_secret);
        self.repository_broker_capability = broker_secret.iter().map(|b| format!("{b:02x}")).collect();

        let (mut parent_pipe, child_pipe) = UnixStream::pair().map_err(|e| e.to_string())?;
        let child_fd = child_pipe.as_raw_fd();
        let (mut broker_parent_pipe, broker_child_pipe) = UnixStream::pair().map_err(|e| e.to_string())?;
        let broker_child_fd = broker_child_pipe.as_raw_fd();
        let node = std::env::var("SIDON_NODE_BINARY").unwrap_or_else(|_| "node".to_string());
        let mut command = Command::new(node);
        command
            .arg("--import")
            .arg("tsx")
            .arg(&self.runtime_entry)
            .arg("--socket")
            .arg(&self.socket_path)
            .arg("--database")
            .arg(&self.database_path)
            .arg("--repository-broker-socket")
            .arg(&self.repository_broker_socket_path)
            .current_dir(&self.workspace_root)
            .env("SIDON_CAPABILITY_FD", child_fd.to_string())
            .env("SIDON_REPOSITORY_BROKER_CAPABILITY_FD", broker_child_fd.to_string())
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::inherit());
        unsafe {
            command.pre_exec(move || {
                for fd in [child_fd, broker_child_fd] {
                    let flags = libc::fcntl(fd, libc::F_GETFD);
                    if flags < 0 {
                        return Err(std::io::Error::last_os_error());
                    }
                    if libc::fcntl(fd, libc::F_SETFD, flags & !libc::FD_CLOEXEC) < 0 {
                        return Err(std::io::Error::last_os_error());
                    }
                }
                Ok(())
            });
        }

        let child = command.spawn().map_err(|e| format!("Could not start the Node.js runtime: {e}"))?;
        drop(child_pipe);
        drop(broker_child_pipe);
        self.child = Some(child);
        let transfer_result = parent_pipe
            .write_all(self.capability.as_bytes())
            .and_then(|_| parent_pipe.shutdown(std::net::Shutdown::Write))
            .and_then(|_| broker_parent_pipe.write_all(self.repository_broker_capability.as_bytes()))
            .and_then(|_| broker_parent_pipe.shutdown(std::net::Shutdown::Write));
        if let Err(error) = transfer_result {
            if let Some(child) = self.child.as_mut() {
                let _ = child.kill();
                let _ = child.wait();
            }
            self.child = None;
            let _ = fs::remove_file(&self.socket_path);
            return Err(format!("Could not transfer the runtime launch capability: {error}"));
        }
        drop(parent_pipe);
        drop(broker_parent_pipe);

        let deadline = Instant::now() + Duration::from_secs(8);
        while Instant::now() < deadline {
            if let Some(status) = self.child.as_mut().expect("child was just assigned").try_wait().map_err(|e| e.to_string())? {
                return Err(format!("Runtime exited during startup ({status}). Check Node.js 24 and workspace dependencies."));
            }
            if self.socket_path.exists() && self.request("health.get", Value::Null).is_ok() {
                return Ok(());
            }
            thread::sleep(Duration::from_millis(100));
        }
        if let Some(child) = self.child.as_mut() {
            let _ = child.kill();
            let _ = child.wait();
        }
        Err("Runtime did not become ready within eight seconds.".to_string())
    }

    fn ensure_running(&mut self) -> Result<(), String> {
        if let Some(status) = self.child.as_mut().ok_or("Runtime process has not started.")?.try_wait().map_err(|e| e.to_string())? {
            return Err(format!("Runtime process is not running ({status}). Restart it to recover."));
        }
        Ok(())
    }

    pub fn repository_broker_launch_config(&mut self) -> Result<RepositoryBrokerLaunchConfig, String> {
        self.ensure_running()?;
        let expected_pid = self.child.as_ref()
            .ok_or("Runtime process has not started.")?
            .id();
        Ok(RepositoryBrokerLaunchConfig {
            socket_path: self.repository_broker_socket_path.clone(),
            capability: self.repository_broker_capability.clone(),
            expected_pid,
            runtime_context: RuntimeRequestContext {
                socket_path: self.socket_path.clone(),
                capability: self.capability.clone(),
                session_token: None,
            },
        })
    }

    pub fn request_context(&mut self, operation: &str) -> Result<RuntimeRequestContext, String> {
        self.ensure_running()?;
        let session_token = match operation {
            "health.get" | "auth.status" | "auth.login" | "auth.bootstrap" | "repository.read.authorize" => None,
            _ => self.session_token.clone(),
        };
        Ok(RuntimeRequestContext {
            socket_path: self.socket_path.clone(),
            capability: self.capability.clone(),
            session_token,
        })
    }

    fn request_with_token(
        &mut self,
        operation: &str,
        payload: Value,
        session_token: Option<&str>,
    ) -> Result<Value, String> {
        self.ensure_running()?;
        let context = RuntimeRequestContext {
            socket_path: self.socket_path.clone(),
            capability: self.capability.clone(),
            session_token: session_token.map(str::to_string),
        };
        let timeout = if operation == "conversations.reply" || operation == "workspace.conversations.reply" { Duration::from_secs(150) } else { Duration::from_secs(3) };
        context.request(operation, payload, timeout)
    }

    pub fn request(&mut self, operation: &str, payload: Value) -> Result<Value, String> {
        let session_token = match operation {
            "health.get" | "auth.status" | "auth.login" | "auth.bootstrap" => None,
            _ => self.session_token.clone(),
        };
        self.request_with_token(operation, payload, session_token.as_deref())
    }

    fn accept_session(&mut self, result: &Value) -> Result<Value, String> {
        let token = result.get("sessionToken").and_then(Value::as_str)
            .ok_or_else(|| "Runtime did not return a session token.".to_string())?;
        let identity = result.get("identity").cloned()
            .ok_or_else(|| "Runtime did not return an authenticated identity.".to_string())?;
        self.session_token = Some(token.to_string());
        self.identity = Some(identity.clone());
        Ok(identity)
    }

    pub fn login(&mut self, email: String, password: String) -> Result<Value, String> {
        if self.session_token.is_some() {
            let _ = self.logout();
        }
        self.session_token = None;
        self.identity = None;
        let result = self.request_with_token("auth.login", json!({ "email": email, "password": password }), None)?;
        self.accept_session(&result)
    }

    pub fn bootstrap(&mut self, display_name: String, email: String, password: String) -> Result<Value, String> {
        if self.session_token.is_some() {
            return Err("Founder bootstrap is only available before an account is authenticated.".to_string());
        }
        self.session_token = None;
        self.identity = None;
        let result = self.request_with_token("auth.bootstrap", json!({
            "displayName": display_name,
            "email": email,
            "password": password
        }), None)?;
        self.accept_session(&result)
    }

    pub fn auth_status(&mut self) -> Result<Value, String> {
        if let Some(token) = self.session_token.clone() {
            match self.request_with_token("auth.me", Value::Null, Some(&token)) {
                Ok(result) => {
                    if let Some(identity) = result.get("identity") {
                        self.identity = Some(identity.clone());
                    }
                    return Ok(json!({
                        "authenticated": true,
                        "bootstrapRequired": false,
                        "identity": self.identity
                    }));
                }
                Err(error) if error.contains("expired or was revoked") || error.contains("no active venture membership") => {
                    self.session_token = None;
                    self.identity = None;
                }
                Err(error) => return Err(error),
            }
        }
        let status = self.request_with_token("auth.status", Value::Null, None)?;
        Ok(json!({
            "authenticated": false,
            "bootstrapRequired": status.get("bootstrapRequired").and_then(Value::as_bool).unwrap_or(false)
        }))
    }

    pub fn logout(&mut self) -> Result<Value, String> {
        if let Some(token) = self.session_token.clone() {
            let _ = self.request_with_token("auth.logout", Value::Null, Some(&token));
        }
        self.session_token = None;
        self.identity = None;
        Ok(json!({ "loggedOut": true }))
    }

    pub fn restart(&mut self) -> Result<(), String> {
        if let Some(child) = self.child.as_mut() {
            let _ = child.kill();
            let _ = child.wait();
        }
        self.child = None;
        self.spawn_runtime()
    }

    pub fn simulate_crash(&mut self) -> Result<(), String> {
        let child = self.child.as_mut().ok_or("Runtime process has not started.")?;
        child.kill().map_err(|e| e.to_string())?;
        child.wait().map_err(|e| e.to_string())?;
        Ok(())
    }
}

impl Drop for RuntimeManager {
    fn drop(&mut self) {
        if let Some(token) = self.session_token.clone() {
            let _ = self.request_with_token("auth.logout", Value::Null, Some(&token));
        }
        if let Some(child) = self.child.as_mut() {
            let _ = child.kill();
            let _ = child.wait();
        }
        let _ = fs::remove_file(&self.socket_path);
    }
}
