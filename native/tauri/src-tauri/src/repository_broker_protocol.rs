//! Versioned, bounded wire contract for the native repository broker.
//!
//! This module is deliberately transport-agnostic. It validates two fixed,
//! bounded repository operations and length-prefixes frames before JSON decoding.
//! It does not open files, resolve roots, or authorize agent invocations; those
//! remain responsibilities of the native broker and governed runtime respectively.

use serde::{Deserialize, Serialize};
use std::io::{Read, Write};

pub const PROTOCOL_VERSION: u16 = 1;
pub const MAX_REQUEST_FRAME_BYTES: usize = 16 * 1024;
pub const MAX_RESPONSE_FRAME_BYTES: usize = 1_500 * 1024;
pub const MAX_RELATIVE_PATH_BYTES: usize = 4096;
pub const MAX_FILE_BYTES: usize = 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RepositoryReadRequest {
    pub version: u16,
    pub request_id: String,
    pub capability: String,
    pub operation: String,
    pub organization_id: String,
    pub venture_id: String,
    pub project_id: String,
    pub root_id: String,
    pub root_version: u64,
    pub invocation_id: String,
    pub relative_path: String,
    pub max_bytes: usize,
}

impl RepositoryReadRequest {
    pub(crate) fn validate(&self, expected_capability: &[u8]) -> Result<(), String> {
        if self.version != PROTOCOL_VERSION || self.operation != "repository.read" {
            return Err("Unsupported repository broker protocol operation.".into());
        }
        for value in [
            &self.request_id,
            &self.organization_id,
            &self.venture_id,
            &self.project_id,
            &self.root_id,
            &self.invocation_id,
        ] {
            if value.trim().is_empty() || value.len() > 128 {
                return Err("Repository broker request contains an invalid identifier.".into());
            }
        }
        let path_is_safe = !self.relative_path.is_empty()
            && self.relative_path.len() <= MAX_RELATIVE_PATH_BYTES
            && !self.relative_path.as_bytes().contains(&0)
            && !self.relative_path.starts_with('/')
            && !self.relative_path.starts_with('\\')
            && !self.relative_path.contains(':')
            && !self.relative_path.split(['/', '\\']).any(|part| {
                part.is_empty() || part == "." || part == ".."
            });
        if self.root_version == 0
            || !path_is_safe
            || self.max_bytes == 0
            || self.max_bytes > MAX_FILE_BYTES
        {
            return Err("Repository broker request exceeds a supported limit.".into());
        }
        if self.capability.len() != 64
            || expected_capability.len() != 64
            || !self.capability.bytes().all(|byte| byte.is_ascii_hexdigit())
        {
            return Err("Repository broker authentication failed.".into());
        }
        let supplied = self.capability.as_bytes();
        if !constant_time_equal(supplied, expected_capability) {
            return Err("Repository broker authentication failed.".into());
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RepositoryInventoryRequest {
    pub version: u16,
    pub request_id: String,
    pub capability: String,
    pub operation: String,
    pub organization_id: String,
    pub venture_id: String,
    pub project_id: String,
    pub root_id: String,
    pub root_version: u64,
    pub invocation_id: String,
    pub max_depth: usize,
    pub max_entries: usize,
}

impl RepositoryInventoryRequest {
    pub(crate) fn validate(&self, expected_capability: &[u8]) -> Result<(), String> {
        if self.version != PROTOCOL_VERSION || self.operation != "repository.inventory" {
            return Err("Unsupported repository broker protocol operation.".into());
        }
        for value in [
            &self.request_id, &self.organization_id, &self.venture_id,
            &self.project_id, &self.root_id, &self.invocation_id,
        ] {
            if value.trim().is_empty() || value.len() > 128 {
                return Err("Repository broker request contains an invalid identifier.".into());
            }
        }
        if self.root_version == 0 || !(1..=8).contains(&self.max_depth) ||
            !(1..=5000).contains(&self.max_entries) {
            return Err("Repository inventory request exceeds a supported limit.".into());
        }
        if self.capability.len() != 64 || expected_capability.len() != 64 ||
            !self.capability.bytes().all(|byte| byte.is_ascii_hexdigit()) ||
            !constant_time_equal(self.capability.as_bytes(), expected_capability) {
            return Err("Repository broker authentication failed.".into());
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RepositoryReadResponse {
    pub version: u16,
    pub request_id: String,
    pub ok: bool,
    pub content_base64: Option<String>,
    pub error: Option<String>,
}

impl RepositoryReadResponse {
    pub(crate) fn validate(&self, expected_request_id: &str) -> Result<(), String> {
        if self.version != PROTOCOL_VERSION
            || self.request_id != expected_request_id
            || self.request_id.trim().is_empty()
            || self.request_id.len() > 128
        {
            return Err("Repository broker response identity is invalid.".into());
        }
        match (self.ok, self.content_base64.as_ref(), self.error.as_ref()) {
            (true, Some(content), None) if content.len() <= ((MAX_FILE_BYTES + 2) / 3) * 4 => {
                let bytes = content.as_bytes();
                if bytes.len() % 4 != 0 {
                    return Err("Repository broker returned malformed encoded content.".into());
                }
                let padding = bytes.iter().rev().take_while(|byte| **byte == b'=').count();
                if padding > 2
                    || bytes[..bytes.len().saturating_sub(padding)].iter().any(|byte| {
                        !(byte.is_ascii_alphanumeric() || *byte == b'+' || *byte == b'/')
                    })
                {
                    return Err("Repository broker returned malformed encoded content.".into());
                }
                Ok(())
            }
            (false, None, Some(error)) if !error.trim().is_empty() && error.len() <= 512 => Ok(()),
            _ => Err("Repository broker response does not match the protocol contract.".into()),
        }
    }
}

pub(crate) fn constant_time_equal(left: &[u8], right: &[u8]) -> bool {
    let mut difference = left.len() ^ right.len();
    let max = left.len().max(right.len());
    for index in 0..max {
        let a = left.get(index).copied().unwrap_or(0);
        let b = right.get(index).copied().unwrap_or(0);
        difference |= (a ^ b) as usize;
    }
    difference == 0
}

/// Read exactly one bounded frame: a four-byte big-endian length then JSON.
pub(crate) fn read_frame<R: Read>(reader: &mut R) -> Result<Vec<u8>, String> {
    read_frame_with_limit(reader, MAX_REQUEST_FRAME_BYTES)
}

pub(crate) fn read_response_frame<R: Read>(reader: &mut R) -> Result<Vec<u8>, String> {
    read_frame_with_limit(reader, MAX_RESPONSE_FRAME_BYTES)
}

fn read_frame_with_limit<R: Read>(reader: &mut R, maximum: usize) -> Result<Vec<u8>, String> {
    let mut header = [0_u8; 4];
    reader.read_exact(&mut header)
        .map_err(|_| "Repository broker frame header is incomplete.".to_string())?;
    let length = u32::from_be_bytes(header) as usize;
    if length == 0 || length > maximum {
        return Err("Repository broker frame exceeds the protocol limit.".into());
    }
    let mut payload = vec![0_u8; length];
    reader.read_exact(&mut payload)
        .map_err(|_| "Repository broker frame is incomplete.".to_string())?;
    Ok(payload)
}

pub(crate) fn write_frame<W: Write>(writer: &mut W, payload: &[u8]) -> Result<(), String> {
    write_frame_with_limit(writer, payload, MAX_REQUEST_FRAME_BYTES)
}

pub(crate) fn write_response_frame<W: Write>(writer: &mut W, payload: &[u8]) -> Result<(), String> {
    write_frame_with_limit(writer, payload, MAX_RESPONSE_FRAME_BYTES)
}

fn write_frame_with_limit<W: Write>(writer: &mut W, payload: &[u8], maximum: usize) -> Result<(), String> {
    if payload.is_empty() || payload.len() > maximum || payload.len() > u32::MAX as usize {
        return Err("Repository broker response exceeds the protocol limit.".into());
    }
    writer.write_all(&(payload.len() as u32).to_be_bytes())
        .and_then(|_| writer.write_all(payload))
        .and_then(|_| writer.flush())
        .map_err(|_| "Repository broker response could not be delivered.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn request() -> RepositoryReadRequest {
        RepositoryReadRequest {
            version: PROTOCOL_VERSION,
            request_id: "request-1".into(),
            capability: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa".into(),
            operation: "repository.read".into(),
            organization_id: "org".into(),
            venture_id: "venture".into(),
            project_id: "project".into(),
            root_id: "root".into(),
            root_version: 1,
            invocation_id: "invocation".into(),
            relative_path: "src/main.rs".into(),
            max_bytes: 4096,
        }
    }

    #[test]
    fn accepts_only_the_fixed_authenticated_read_contract() {
        assert!(request().validate(b"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").is_ok());
        assert!(request().validate(b"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb").is_err());
        let mut unknown = request();
        unknown.operation = "filesystem.read".into();
        assert!(unknown.validate(b"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").is_err());
        let mut stale = request();
        stale.version += 1;
        assert!(stale.validate(b"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").is_err());
    }

    #[test]
    fn rejects_invalid_scope_identifiers_and_limits() {
        let mut invalid = request();
        invalid.project_id.clear();
        assert!(invalid.validate(b"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").is_err());
        let mut invalid = request();
        invalid.relative_path = "../outside".into();
        assert!(invalid.validate(b"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").is_err());
        let mut invalid = request();
        invalid.relative_path = r"src\..\outside".into();
        assert!(invalid.validate(b"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").is_err());
        let mut invalid = request();
        invalid.relative_path = "x".repeat(MAX_RELATIVE_PATH_BYTES + 1);
        assert!(invalid.validate(b"fresh-secret").is_err());
        let mut invalid = request();
        invalid.max_bytes = MAX_FILE_BYTES + 1;
        assert!(invalid.validate(b"fresh-secret").is_err());
    }

    #[test]
    fn inventory_request_is_separately_authenticated_and_bounded() {
        let request = RepositoryInventoryRequest {
            version: PROTOCOL_VERSION,
            request_id: "inventory-1".into(),
            capability: "a".repeat(64),
            operation: "repository.inventory".into(),
            organization_id: "org".into(),
            venture_id: "venture".into(),
            project_id: "project".into(),
            root_id: "root".into(),
            root_version: 1,
            invocation_id: "invocation".into(),
            max_depth: 8,
            max_entries: 5000,
        };
        assert!(request.validate("a".repeat(64).as_bytes()).is_ok());
        let mut invalid = request.clone();
        invalid.operation = "repository.read".into();
        assert!(invalid.validate("a".repeat(64).as_bytes()).is_err());
        let mut invalid = request.clone();
        invalid.max_depth = 9;
        assert!(invalid.validate("a".repeat(64).as_bytes()).is_err());
        let mut invalid = request.clone();
        invalid.max_entries = 5001;
        assert!(invalid.validate("a".repeat(64).as_bytes()).is_err());
        let mut invalid = request;
        invalid.project_id.clear();
        assert!(invalid.validate("a".repeat(64).as_bytes()).is_err());
    }

    #[test]
    fn response_validation_binds_request_and_enforces_bounded_exclusive_shapes() {
        let response = RepositoryReadResponse {
            version: PROTOCOL_VERSION,
            request_id: "request-1".into(),
            ok: true,
            content_base64: Some("YWJj".into()),
            error: None,
        };
        assert!(response.validate("request-1").is_ok());
        assert!(response.validate("request-2").is_err());

        let invalid = RepositoryReadResponse {
            error: Some("failed".into()),
            ..response.clone()
        };
        assert!(invalid.validate("request-1").is_err());

        let oversized = RepositoryReadResponse {
            content_base64: Some("A".repeat(((MAX_FILE_BYTES + 2) / 3) * 4 + 1)),
            ..response
        };
        assert!(oversized.validate("request-1").is_err());
    }

    #[test]
    fn requires_expected_capability_encoding_length() {
        assert!(request().validate(b"fresh-secret").is_err());
    }

    #[test]
    fn compares_capabilities_without_early_exit() {
        assert!(constant_time_equal(b"same", b"same"));
        assert!(!constant_time_equal(b"same", b"samf"));
        assert!(!constant_time_equal(b"short", b"longer"));
    }

    #[test]
    fn frames_are_length_prefixed_and_bounded() {
        let payload = br#"{"version":1}"#;
        let mut encoded = Vec::new();
        write_frame(&mut encoded, payload).unwrap();
        assert_eq!(read_frame(&mut Cursor::new(encoded)).unwrap(), payload);

        let large_payload = vec![b'x'; 32 * 1024];
        let mut large_encoded = Vec::new();
        write_response_frame(&mut large_encoded, &large_payload).unwrap();
        assert_eq!(read_response_frame(&mut Cursor::new(large_encoded)).unwrap(), large_payload);

        let mut oversized = Cursor::new(((MAX_REQUEST_FRAME_BYTES + 1) as u32).to_be_bytes().to_vec());
        assert!(read_frame(&mut oversized).is_err());
        let mut empty = Cursor::new(0_u32.to_be_bytes().to_vec());
        assert!(read_frame(&mut empty).is_err());
        assert!(write_frame(&mut Vec::new(), &vec![0; MAX_REQUEST_FRAME_BYTES + 1]).is_err());
    }

    #[test]
    fn rejects_unknown_json_fields() {
        let json = br#"{"version":1,"requestId":"r","capability":"c","operation":"repository.read","organizationId":"o","ventureId":"v","projectId":"p","rootId":"root","rootVersion":1,"invocationId":"i","relativePath":"a.txt","maxBytes":1,"shell":"true"}"#;
        assert!(serde_json::from_slice::<RepositoryReadRequest>(json).is_err());
    }
}
