use serde_json::{json, Value};
use std::io::Write;
use std::process::{Command, Stdio};

const SECRET_ATTRIBUTES: [&str; 4] = ["application", "sidon", "provider", "nvidia-nim"];
const NVIDIA_CHAT_URL: &str = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_PROBE_MODEL: &str = "nvidia/nemotron-3.5-bolt-e4b";

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NvidiaConnectionTest {
    pub connected: bool,
    pub provider: &'static str,
    pub model: &'static str,
    pub tested_at_unix_seconds: u64,
    pub probe_tokens: u8,
}

fn validate_api_key(api_key: &str) -> Result<(), String> {
    if api_key.len() < 24
        || api_key.len() > 512
        || !api_key.starts_with("nvapi-")
        || !api_key.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
    {
        return Err("Enter a valid NVIDIA API key. The key must use the nvapi- format.".to_string());
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn run_secret_tool(args: &[&str], input: Option<&[u8]>) -> Result<std::process::Output, String> {
    let mut command = Command::new("secret-tool");
    command.args(args).stdin(if input.is_some() { Stdio::piped() } else { Stdio::null() });
    command.stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = command.spawn().map_err(|_| {
        "SIDON could not access the Linux Secret Service. Install libsecret-tools and make sure your desktop keyring is available.".to_string()
    })?;
    if let Some(bytes) = input {
        if let Some(mut stdin) = child.stdin.take() {
            stdin.write_all(bytes).map_err(|_| "SIDON could not write to the secure credential store.".to_string())?;
        }
    }
    child.wait_with_output().map_err(|_| "SIDON could not complete the secure credential-store operation.".to_string())
}

#[cfg(target_os = "linux")]
fn secret_tool_attributes() -> [&'static str; 4] {
    SECRET_ATTRIBUTES
}

#[cfg(target_os = "linux")]
pub fn save_nvidia_api_key(api_key: &str) -> Result<(), String> {
    validate_api_key(api_key)?;
    let mut args = vec!["store", "--label=SIDON NVIDIA API Key"];
    args.extend(secret_tool_attributes().iter().copied());
    let output = run_secret_tool(&args, Some(api_key.as_bytes()))?;
    if !output.status.success() {
        return Err("The Linux Secret Service did not accept the NVIDIA API key. Unlock your desktop keyring and try again.".to_string());
    }
    Ok(())
}

#[cfg(not(target_os = "linux"))]
pub fn save_nvidia_api_key(_api_key: &str) -> Result<(), String> {
    Err("Secure NVIDIA credential storage is currently implemented for Linux desktop only.".to_string())
}

#[cfg(target_os = "linux")]
fn read_nvidia_api_key() -> Result<String, String> {
    let mut args = vec!["lookup"];
    args.extend(secret_tool_attributes().iter().copied());
    let output = run_secret_tool(&args, None)?;
    if !output.status.success() {
        let diagnostic = String::from_utf8_lossy(&output.stderr).to_lowercase();
        if diagnostic.is_empty() || diagnostic.contains("no such item") || diagnostic.contains("not found") {
            return Err("No NVIDIA API key is stored.".to_string());
        }
        return Err("SIDON could not access the Linux Secret Service. Unlock your desktop keyring and try again.".to_string());
    }
    let secret = String::from_utf8(output.stdout)
        .map_err(|_| "The stored NVIDIA credential could not be read safely.".to_string())?
        .trim()
        .to_string();
    validate_api_key(&secret)?;
    Ok(secret)
}

#[cfg(target_os = "linux")]
pub fn nvidia_api_key_for_runtime() -> Result<String, String> {
    // The secret is passed only from the native host to the authenticated local
    // runtime for one inference request. It is never returned to the renderer.
    read_nvidia_api_key()
}

#[cfg(not(target_os = "linux"))]
pub fn nvidia_api_key_for_runtime() -> Result<String, String> {
    Err("Secure NVIDIA credential storage is currently implemented for Linux desktop only.".to_string())
}

#[cfg(target_os = "linux")]
pub fn nvidia_api_key_status() -> Result<bool, String> {
    match read_nvidia_api_key() {
        Ok(_) => Ok(true),
        Err(message) if message.starts_with("No NVIDIA API key is stored") => Ok(false),
        Err(message) => Err(message),
    }
}

#[cfg(not(target_os = "linux"))]
pub fn nvidia_api_key_status() -> Result<bool, String> {
    Err("Secure NVIDIA credential storage is currently implemented for Linux desktop only.".to_string())
}

#[cfg(target_os = "linux")]
pub fn remove_nvidia_api_key() -> Result<bool, String> {
    let mut args = vec!["clear"];
    args.extend(secret_tool_attributes().iter().copied());
    let output = run_secret_tool(&args, None)?;
    if output.status.success() { return Ok(true); }
    let diagnostic = String::from_utf8_lossy(&output.stderr).to_lowercase();
    if diagnostic.is_empty() || diagnostic.contains("no such item") || diagnostic.contains("not found") { return Ok(false); }
    Err("SIDON could not access the Linux Secret Service to remove the credential.".to_string())
}

#[cfg(not(target_os = "linux"))]
pub fn remove_nvidia_api_key() -> Result<bool, String> {
    Err("Secure NVIDIA credential storage is currently implemented for Linux desktop only.".to_string())
}

#[cfg(target_os = "linux")]
pub fn test_nvidia_connection() -> Result<NvidiaConnectionTest, String> {
    let api_key = read_nvidia_api_key()?;
    let body = json!({
        "model": NVIDIA_PROBE_MODEL,
        "messages": [{ "role": "user", "content": "Reply with OK." }],
        "max_tokens": 1,
        "temperature": 0
    }).to_string();
    let config = format!(
        "header = \"Authorization: Bearer {api_key}\"\nheader = \"Content-Type: application/json\"\ndata = {}\n",
        serde_json::to_string(&body).map_err(|_| "SIDON could not prepare the NVIDIA connection test.".to_string())?
    );

    let mut child = Command::new("curl")
        .args([
            "--silent",
            "--show-error",
            "--connect-timeout", "5",
            "--max-time", "20",
            "--config", "-",
            "--write-out", "\\n%{http_code}",
            NVIDIA_CHAT_URL
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "SIDON could not start the HTTPS client required to test NVIDIA NIM.".to_string())?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(config.as_bytes()).map_err(|_| "SIDON could not submit the NVIDIA connection test.".to_string())?;
    }
    let output = child.wait_with_output().map_err(|_| "SIDON could not complete the NVIDIA connection test.".to_string())?;
    if !output.status.success() {
        return Err("NVIDIA NIM could not be reached. Check your internet connection and try again.".to_string());
    }

    let response = String::from_utf8(output.stdout)
        .map_err(|_| "NVIDIA NIM returned an unreadable connection-test response.".to_string())?;
    let (body, status) = response.rsplit_once('\n')
        .ok_or_else(|| "NVIDIA NIM returned an unexpected connection-test response.".to_string())?;
    match status.trim() {
        "200" => {
            let parsed: Value = serde_json::from_str(body)
                .map_err(|_| "NVIDIA NIM returned an invalid model response.".to_string())?;
            if parsed.get("choices").and_then(Value::as_array).is_none() {
                return Err("NVIDIA NIM responded, but the model response was incomplete.".to_string());
            }
            Ok(NvidiaConnectionTest {
                connected: true,
                provider: "nvidia-nim",
                model: NVIDIA_PROBE_MODEL,
                tested_at_unix_seconds: std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs(),
                probe_tokens: 1,
            })
        }
        "401" | "403" => Err("NVIDIA rejected this API key. Check the key and your NVIDIA Developer Program access.".to_string()),
        "429" => Err("NVIDIA accepted the connection but rate-limited the test. Wait before trying again.".to_string()),
        _ => Err("NVIDIA NIM did not accept the test request for the probe model. Check endpoint access and model availability.".to_string()),
    }
}

#[cfg(not(target_os = "linux"))]
pub fn test_nvidia_connection() -> Result<NvidiaConnectionTest, String> {
    Err("Secure NVIDIA credential storage is currently implemented for Linux desktop only.".to_string())
}

#[cfg(test)]
mod tests {
    use super::validate_api_key;

    #[test]
    fn accepts_nvidia_api_key_shape() {
        assert!(validate_api_key("nvapi-abcdefghijklmnopqrstuvwxyz0123456789").is_ok());
    }

    #[test]
    fn rejects_short_or_malformed_keys() {
        assert!(validate_api_key("short").is_err());
        assert!(validate_api_key("nvapi-key with spaces and newline").is_err());
    }
}
