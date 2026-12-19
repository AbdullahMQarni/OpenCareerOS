use crate::{AiError, ClientConfig, ProviderId};
use serde_json::Value;
use std::{net::IpAddr, time::Duration};
pub(crate) fn validate_url(
    p: ProviderId,
    url: &str,
    key: bool,
    test_http: bool,
) -> Result<(), AiError> {
    if p == ProviderId::Custom && url.trim().is_empty() {
        return Err(AiError::Config("Enter the provider's base URL".into()));
    }
    let invalid = || AiError::Config("Invalid or unsafe provider base URL".into());
    let uri: ureq::http::Uri = url.parse().map_err(|_| invalid())?;
    let host = uri
        .host()
        .ok_or_else(invalid)?
        .trim_matches(['[', ']'])
        .to_ascii_lowercase();
    if uri.authority().is_none_or(|a| a.as_str().contains('@'))
        || uri.query().is_some()
        || url.contains('#')
        || url.contains('\\')
    {
        return Err(invalid());
    }
    let ip = host.parse::<IpAddr>().ok();
    let loopback = host == "localhost" || ip.is_some_and(|i| i.is_loopback());
    let private = match ip {
        Some(IpAddr::V4(i)) => i.is_private(),
        Some(IpAddr::V6(i)) => {
            (i.segments()[0] & 0xffc0 == 0xfe80) || (i.segments()[0] & 0xff00 == 0xfd00)
        }
        None => host.ends_with(".local"),
    };
    match uri.scheme_str() {
        Some("https") => Ok(()),
        Some("http")
            if (p == ProviderId::Local && (loopback || private) && (!key || loopback))
                || (p == ProviderId::Custom && loopback)
                || (cfg!(test) && test_http && loopback) =>
        {
            Ok(())
        }
        _ => Err(invalid()),
    }
}
pub(crate) struct Http {
    pub cfg: ClientConfig,
    pub base: String,
    pub test_http: bool,
}
impl Http {
    pub fn send(&self, path: &str, body: Option<Value>) -> Result<Value, AiError> {
        self.send_with_timeout(path, body, Duration::from_secs(60))
    }
    pub fn send_with_timeout(
        &self,
        path: &str,
        body: Option<Value>,
        timeout: Duration,
    ) -> Result<Value, AiError> {
        let url = format!("{}{path}", self.base);
        validate_url(
            self.cfg.provider,
            &url,
            self.cfg.api_key.is_some(),
            self.test_http,
        )?;
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .timeout_global(Some(timeout.min(Duration::from_secs(60))))
            .timeout_connect(Some(Duration::from_secs(10)))
            .max_redirects(0)
            .max_redirects_will_error(false)
            .http_status_as_error(false)
            // Keep local traffic direct; never send a loopback key through an environment proxy.
            .proxy(None)
            .build()
            .into();
        let headers = |mut b: ureq::http::request::Builder| {
            if let Some(key) = &self.cfg.api_key {
                b = match self.cfg.provider {
                    ProviderId::Anthropic => b.header("x-api-key", key),
                    ProviderId::Gemini => b.header("x-goog-api-key", key),
                    _ => b.header("Authorization", format!("Bearer {key}")),
                };
            }
            if self.cfg.provider == ProviderId::Anthropic {
                b = b.header("anthropic-version", "2023-06-01");
            }
            b
        };
        let mut response = if let Some(body) = body {
            let bytes =
                serde_json::to_vec(&body).map_err(|_| AiError::Config("Invalid request".into()))?;
            agent.run(
                headers(ureq::http::Request::builder().method("POST").uri(&url))
                    .header("Content-Type", "application/json")
                    .body(bytes)
                    .map_err(|_| AiError::Config("Invalid request".into()))?,
            )
        } else {
            agent.run(
                headers(ureq::http::Request::builder().method("GET").uri(&url))
                    .body(())
                    .map_err(|_| AiError::Config("Invalid request".into()))?,
            )
        }
        .map_err(|_| AiError::Network("Request failed or timed out".into()))?;
        let status = response.status().as_u16();
        if !(200..300).contains(&status) {
            // Providers can echo prompts and credentials even inside error.message.
            // Use fixed messages and never expose their error body or transport diagnostics.
            let message = match status {
                401 | 403 => "Check your API key",
                404 => "Model not found",
                429 => "Rate limited / quota exceeded",
                300..=399 => "Redirect rejected",
                _ => "Provider request failed",
            };
            return Err(AiError::Http {
                provider: self.cfg.provider,
                status,
                message: message.into(),
            });
        }
        let bytes = response
            .body_mut()
            .with_config()
            .limit(4 * 1024 * 1024)
            .read_to_vec()
            .map_err(|_| AiError::Network("Response unreadable or exceeds 4 MiB".into()))?;
        serde_json::from_slice(&bytes).map_err(|_| parse_error())
    }
}
pub(crate) fn parse_error() -> AiError {
    AiError::Parse("Unexpected provider response".into())
}
pub(crate) fn models(v: &Value, label: &str) -> Result<Vec<crate::ModelInfo>, AiError> {
    v["data"]
        .as_array()
        .ok_or_else(parse_error)?
        .iter()
        .map(|m| {
            let id = m["id"].as_str().ok_or_else(parse_error)?.to_owned();
            Ok(crate::ModelInfo {
                label: m[label].as_str().unwrap_or(&id).into(),
                id,
            })
        })
        .collect()
}

/// Final assistant text: reasoning (`<think>…</think>`) is removed and an empty answer is an
/// error with a hint (reasoning models can spend the whole token budget thinking).
pub(crate) fn answer_text(raw: &str, finish: Option<&str>) -> Result<String, AiError> {
    let mut out = String::new();
    let mut rest = raw;
    while let Some(start) = rest.find("<think>") {
        out.push_str(&rest[..start]);
        match rest[start..].find("</think>") {
            Some(end) => rest = &rest[start + end + "</think>".len()..],
            None => {
                rest = "";
                break;
            }
        }
    }
    out.push_str(rest);
    let out = out.trim();
    if out.is_empty() {
        let why = match finish {
            Some(f) if !f.is_empty() => format!(" (finish reason: {f})"),
            _ => String::new(),
        };
        return Err(AiError::Parse(format!(
            "The model returned an empty answer{why}. A reasoning model may have used its whole token budget thinking; try a non-reasoning model or ask again."
        )));
    }
    Ok(out.to_owned())
}
