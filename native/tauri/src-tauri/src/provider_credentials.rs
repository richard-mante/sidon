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


const NVIDIA_CHAT_MODELS: [&str; 7] = [
    "nvidia/nemotron-3.5-bolt-e4b",
    "z-ai/glm-5.3-flash",
    "nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/riva-translate-4b-instruct-v2",
    "poolside/laguna-xs-2-1",
    "nvidia/nemotron-3-ultra-550b-a55b",
    "nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
];

fn validate_nvidia_chat_model(model_id: &str) -> Result<(), String> {
    if NVIDIA_CHAT_MODELS.contains(&model_id) {
        Ok(())
    } else {
        Err("This NVIDIA model is not currently approved for SIDON chat inference. Choose a verified chat model from Model Hub.".to_string())
    }
}

#[cfg(target_os = "linux")]
pub fn generate_nvidia_chat(model_id: &str, messages: &[Value]) -> Result<String, String> {
    validate_nvidia_chat_model(model_id)?;
    if messages.is_empty() || messages.len() > 50 {
        return Err("The NVIDIA conversation context is outside the supported limits.".to_string());
    }
    let mut total_chars = 0usize;
    let mut normalized_messages = Vec::with_capacity(messages.len());
    for message in messages {
        let role = message.get("role").and_then(Value::as_str)
            .ok_or_else(|| "The conversation context contains an invalid message.".to_string())?;
        let content = message.get("content").and_then(Value::as_str)
            .ok_or_else(|| "The conversation context contains an invalid message.".to_string())?;
        if !matches!(role, "user" | "assistant") || content.trim().is_empty() || content.len() > 16_000 {
            return Err("The conversation context contains an unsupported message.".to_string());
        }
        total_chars = total_chars.saturating_add(content.len());
        if total_chars > 32_000 {
            return Err("The NVIDIA conversation context exceeds the 32,000-character limit.".to_string());
        }
        normalized_messages.push(json!({ "role": role, "content": content }));
    }

    let api_key = read_nvidia_api_key()?;
    let body = json!({
        "model": model_id,
        "messages": normalized_messages,
        "max_tokens": 1024,
        "temperature": 0.2,
        "stream": false
    }).to_string();
    let config = format!(
        "header = \"Authorization: Bearer {api_key}\"\nheader = \"Content-Type: application/json\"\ndata = {}\n",
        serde_json::to_string(&body).map_err(|_| "SIDON could not prepare the NVIDIA inference request.".to_string())?
    );

    let mut child = Command::new("curl")
        .args([
            "--silent", "--show-error",
            "--connect-timeout", "10",
            "--max-time", "120",
            "--max-filesize", "2097152",
            "--config", "-",
            "--write-out", "\\n%{http_code}",
            NVIDIA_CHAT_URL
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "SIDON could not start the HTTPS client required for NVIDIA inference.".to_string())?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(config.as_bytes()).map_err(|_| "SIDON could not submit the NVIDIA inference request.".to_string())?;
    }
    let output = child.wait_with_output().map_err(|_| "SIDON could not complete NVIDIA inference.".to_string())?;
    if !output.status.success() {
        return Err("NVIDIA NIM could not be reached or the response exceeded the allowed size. Check your connection and retry.".to_string());
    }

    let response = String::from_utf8(output.stdout)
        .map_err(|_| "NVIDIA NIM returned an unreadable response.".to_string())?;
    let (response_body, status) = response.rsplit_once('\n')
        .ok_or_else(|| "NVIDIA NIM returned an unexpected response.".to_string())?;
    match status.trim() {
        "200" => {
            if response_body.len() > 2 * 1024 * 1024 {
                return Err("NVIDIA NIM returned a response larger than SIDON allows.".to_string());
            }
            let parsed: Value = serde_json::from_str(response_body)
                .map_err(|_| "NVIDIA NIM returned an invalid chat response.".to_string())?;
            let content = parsed.pointer("/choices/0/message/content").and_then(Value::as_str)
                .ok_or_else(|| "NVIDIA NIM returned an incomplete chat response.".to_string())?
                .trim();
            if content.is_empty() || content.len() > 16_000 {
                return Err("NVIDIA NIM returned an empty or oversized assistant response.".to_string());
            }
            Ok(content.to_string())
        }
        "401" | "403" => Err("NVIDIA rejected the stored API key or this account does not have access to the selected model.".to_string()),
        "404" => Err("The selected NVIDIA model endpoint is unavailable. Refresh the Model Hub catalogue and choose another verified model.".to_string()),
        "429" => Err("NVIDIA's free endpoint rate limit has been reached. Wait and try again, or select a local Ollama model.".to_string()),
        "408" | "504" => Err("NVIDIA inference timed out. Try a smaller model or shorter request.".to_string()),
        "500" | "502" | "503" => Err("NVIDIA's model service is temporarily unavailable. Try again later.".to_string()),
        _ => Err("NVIDIA NIM did not accept this inference request. Check model availability and try again.".to_string()),
    }
}

#[cfg(not(target_os = "linux"))]
pub fn generate_nvidia_chat(_model_id: &str, _messages: &[Value]) -> Result<String, String> {
    Err("Secure NVIDIA credential access and inference are currently implemented for Linux desktop only.".to_string())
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
    use super::{validate_api_key, validate_nvidia_chat_model};

    #[test]
    fn accepts_only_catalogued_nvidia_chat_models() {
        assert!(validate_nvidia_chat_model("nvidia/nemotron-3.5-bolt-e4b").is_ok());
        assert!(validate_nvidia_chat_model("nvidia/nemotron-3.5-embed-1b").is_err());
        assert!(validate_nvidia_chat_model("unknown/model").is_err());
    }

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
