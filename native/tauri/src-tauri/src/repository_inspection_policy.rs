//! Conservative content filtering for future repository inspection.
//!
//! This is a defence-in-depth preparation layer, not a complete secret
//! detector. Sensitive paths are excluded before reading; binary and invalid
//! UTF-8 content is rejected; suspicious lines and PEM blocks are redacted.
//! Repository content must not reach an agent until the governed broker uses
//! this module and records the resulting evidence.

pub(crate) const MAX_INSPECTED_TEXT_BYTES: usize = 256 * 1024;

pub(crate) fn is_excluded_path(relative_path: &str) -> bool {
    if relative_path.is_empty()
        || relative_path.starts_with('/')
        || relative_path.contains('\0')
        || relative_path.split(['/', '\\']).any(|part| part == "." || part == "..")
    {
        return true;
    }

    for value in relative_path.split(['/', '\\']) {
        if value.is_empty() { return true; }
        let name = value.to_ascii_lowercase();
        if name == ".git"
            || name == ".hg"
            || name == ".svn"
            || name == ".env"
            || name.starts_with(".env.")
            || name == "node_modules"
            || name == "vendor"
            || name == ".venv"
            || name == "venv"
            || name == ".tox"
            || name == ".terraform"
            || name == "target"
            || name == "dist"
            || name == "build"
            || name == ".next"
            || name == ".turbo"
            || name == ".cache"
            || name == "coverage"
            || name == "__pycache__"
            || name == ".gradle"
            || name == "deriveddata"
            || name == ".ssh"
            || name == ".aws"
            || name == ".azure"
            || name == ".kube"
            || name == "secrets"
            || name == "secret"
            || name == "credentials"
            || name == "credential"
            || name == ".npmrc"
            || name == ".pypirc"
            || name == ".netrc"
            || name == "kubeconfig"
            || name == "id_rsa"
            || name == "id_ed25519"
            || name == "service-account.json"
            || name == "credentials.json"
            || name == "token.json"
            || name == "certs"
            || name == "certificates"
            || name == "private"
            || name == "keys"
            || name.ends_with(".pem")
            || name.ends_with(".key")
            || name.ends_with(".crt")
            || name.ends_with(".cer")
            || name.ends_with(".der")
            || name.ends_with(".p8")
            || name.ends_with(".p12")
            || name.ends_with(".pfx")
            || name.ends_with(".keystore")
            || name.ends_with(".jks")
        {
            return true;
        }
    }
    false
}

pub(crate) fn decode_text(bytes: &[u8]) -> Result<String, String> {
    if bytes.is_empty() {
        return Ok(String::new());
    }
    if bytes.contains(&0) {
        return Err("Binary repository content is not included in inspection.".into());
    }
    let text = std::str::from_utf8(bytes)
        .map_err(|_| "Repository content is not valid UTF-8 text.".to_string())?;
    if text.len() > MAX_INSPECTED_TEXT_BYTES {
        return Err("Repository text exceeds the inspection output limit.".into());
    }
    Ok(text.to_string())
}

fn suspicious_secret_line(line: &str) -> bool {
    let lower = line.to_ascii_lowercase();
    let trimmed = lower.trim_start();
    let assignment = [
        "password", "passwd", "secret", "api_key", "apikey", "access_key",
        "private_key", "client_secret", "token", "database_url", "connection_string", "dsn",
    ].iter().any(|needle| {
        lower.contains(needle)
            && (lower.contains('=') || lower.contains(':'))
            && !lower.contains("tokenizer")
    });
    let bearer = trimmed.starts_with("authorization:")
        && lower.contains("bearer ");
    let cloud_key = lower.contains("akia") && lower.chars().filter(|c| c.is_ascii_alphanumeric()).count() >= 20;
    let github_token = ["ghp_", "gho_", "ghu_", "ghs_", "ghr_"].iter().any(|prefix| lower.contains(prefix));
    let common_provider_key = lower.contains("sk_live_")
        || lower.contains("sk_test_")
        || lower.contains("xoxb-")
        || lower.contains("xoxp-")
        || lower.contains("github_pat_")
        || lower.contains("aiza")
        || lower.contains("npm_")
        || lower.contains("pypi-")
        || lower.contains("sg.");
    assignment || bearer || cloud_key || github_token || common_provider_key
}

pub(crate) fn redact_secrets(text: &str) -> String {
    let mut output = String::with_capacity(text.len().min(MAX_INSPECTED_TEXT_BYTES));
    let mut in_pem_block = false;
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("-----BEGIN ") && trimmed.ends_with("-----") {
            in_pem_block = true;
            output.push_str("[REDACTED PEM BLOCK]\n");
            continue;
        }
        if in_pem_block {
            if trimmed.starts_with("-----END ") && trimmed.ends_with("-----") {
                in_pem_block = false;
            }
            continue;
        }
        if suspicious_secret_line(line) {
            output.push_str("[REDACTED SENSITIVE LINE]\n");
        } else {
            output.push_str(line);
            output.push('\n');
        }
        if output.len() > MAX_INSPECTED_TEXT_BYTES {
            return "[REDACTED: inspection output limit exceeded]\n".to_string();
        }
    }
    output
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn excludes_credentials_and_generated_dependency_trees() {
        for path in [
            ".env", ".env.production", ".git/config", "src/.ssh/id_rsa",
            "secrets/cloud.json", "credentials/account.json", "certs/client.pem",
            "keys/signing.key", "release.p12", r"src\.env.production",
            r"src\credentials\cloud.json", "node_modules/pkg/index.js",
            "vendor/dependency/file.go", "private/identity.txt",
            ".venv/lib/python/site.py", "target/debug/app", ".next/cache/data",
            ".terraform/providers/plugin", ".npmrc", ".pypirc", ".netrc",
            "id_ed25519", "certs/chain.crt", "signing/client.p8",
        ] {
            assert!(is_excluded_path(path), "{path}");
        }
        assert!(!is_excluded_path("src/main.rs"));
        assert!(!is_excluded_path("docs/architecture.md"));
    }

    #[test]
    fn rejects_binary_and_invalid_utf8() {
        assert!(decode_text(b"hello\0world").is_err());
        assert!(decode_text(&[0xff, 0xfe]).is_err());
        assert_eq!(decode_text(b"hello").unwrap(), "hello");
    }

    #[test]
    fn redacts_common_secret_assignments_and_provider_tokens() {
        let input = "DATABASE_URL=postgres://user:pass@host/db\napi_key: sk_live_123456\nAuthorization: Bearer abc.def\nGITHUB_TOKEN=github_pat_secret\nGOOGLE_API_KEY=AIza-secret\nordinary = true\n";
        let output = redact_secrets(input);
        assert!(!output.contains("postgres://"));
        assert!(!output.contains("sk_live_123456"));
        assert!(!output.contains("abc.def"));
        assert!(!output.contains("github_pat_secret"));
        assert!(!output.contains("AIza-secret"));
        assert!(output.contains("ordinary = true"));
    }

    #[test]
    fn redacts_multiline_pem_material() {
        let input = "before\n-----BEGIN PRIVATE KEY-----\nsecret-material\n-----END PRIVATE KEY-----\nafter\n";
        let output = redact_secrets(input);
        assert!(!output.contains("secret-material"));
        assert!(output.contains("before"));
        assert!(output.contains("after"));
    }

    #[test]
    fn rejects_traversal_and_absolute_paths() {
        assert!(is_excluded_path("../outside"));
        assert!(is_excluded_path("src/../../outside"));
        assert!(is_excluded_path("/etc/passwd"));
        assert!(is_excluded_path(r"src\..\outside"));
    }
}
