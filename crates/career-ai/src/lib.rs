//! Blocking, platform-independent BYOK provider clients.
mod anthropic;
mod gemini;
mod http;
mod openai;
mod storage;
use serde::{Deserialize, Serialize};
pub use storage::{validate_key, AiSettings, FileSecretStore, MemorySecretStore, SecretStore};
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum ProviderId {
    OpenAi,
    Anthropic,
    Gemini,
    Local,
    Custom,
}
impl ProviderId {
    pub const ALL: [Self; 5] = [
        Self::OpenAi,
        Self::Anthropic,
        Self::Gemini,
        Self::Local,
        Self::Custom,
    ];
    pub fn default_base_url(self) -> &'static str {
        match self {
            Self::OpenAi => "https://api.openai.com/v1",
            Self::Anthropic => "https://api.anthropic.com",
            Self::Gemini => "https://generativelanguage.googleapis.com",
            Self::Local => "http://127.0.0.1:1234/v1",
            Self::Custom => "",
        }
    }
    pub fn needs_key(self) -> bool {
        self != Self::Local
    }
    pub fn display_name(self) -> &'static str {
        match self {
            Self::OpenAi => "OpenAI",
            Self::Anthropic => "Anthropic",
            Self::Gemini => "Google Gemini",
            Self::Local => "Local",
            Self::Custom => "Custom (OpenAI-compatible)",
        }
    }
    pub fn as_str(self) -> &'static str {
        match self {
            Self::OpenAi => "openai",
            Self::Anthropic => "anthropic",
            Self::Gemini => "gemini",
            Self::Local => "local",
            Self::Custom => "custom",
        }
    }
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    User,
    Assistant,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct ChatTurn {
    pub role: Role,
    pub content: String,
}
#[derive(Clone)]
pub struct ChatRequest {
    /// Prior turns, before the final `user` message.
    pub history: Vec<ChatTurn>,
    pub system: Option<String>,
    pub user: String,
    pub max_tokens: u32,
    pub temperature: Option<f32>,
    pub json: bool,
}
#[derive(Debug, Serialize)]
pub struct ChatResponse {
    pub text: String,
    pub model: String,
}
#[derive(Debug, Serialize)]
pub struct ModelInfo {
    pub id: String,
    pub label: String,
}
pub trait LlmClient: Send + Sync {
    fn complete(&self, req: &ChatRequest) -> Result<ChatResponse, AiError>;
    fn list_models(&self) -> Result<Vec<ModelInfo>, AiError>;
    fn complete_with_tools(
        &self,
        _turns: &[TurnMsg],
        _tools: &[ToolSpec],
        _opts: &ToolOptions,
    ) -> Result<ToolTurn, AiError> {
        Err(AiError::Unsupported)
    }
    fn supports_tools(&self) -> Result<bool, AiError> {
        Ok(false)
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ToolCall {
    pub call_id: String,
    pub name: String,
    pub arguments: serde_json::Value,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum ToolContent {
    Text { text: String },
    Call(ToolCall),
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "role", rename_all = "lowercase")]
pub enum TurnMsg {
    System {
        text: String,
    },
    User {
        text: String,
    },
    Assistant {
        content: Vec<ToolContent>,
        continuation: Option<serde_json::Value>,
    },
    Tool {
        call_id: String,
        text: String,
    },
}
#[derive(Clone, Debug)]
pub struct ToolSpec {
    pub name: String,
    pub description: String,
    pub input_schema: serde_json::Value,
}
#[derive(Clone, Debug)]
pub struct ToolOptions {
    pub max_tokens: u32,
    pub timeout: std::time::Duration,
}
impl Default for ToolOptions {
    fn default() -> Self {
        Self {
            max_tokens: 4096,
            timeout: std::time::Duration::from_secs(60),
        }
    }
}
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct TokenUsage {
    pub input_tokens: Option<u64>,
    pub output_tokens: Option<u64>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ToolTurn {
    pub content: Vec<ToolContent>,
    pub finish_reason: Option<String>,
    pub usage: TokenUsage,
    pub continuation: Option<serde_json::Value>,
}
pub struct ClientConfig {
    pub provider: ProviderId,
    pub model: String,
    pub base_url: Option<String>,
    pub api_key: Option<String>,
}
#[derive(Debug, thiserror::Error)]
pub enum AiError {
    #[error("AI configuration: {0}")]
    Config(String),
    #[error("{provider:?} HTTP {status}: {message}")]
    Http {
        provider: ProviderId,
        status: u16,
        message: String,
    },
    #[error("AI network: {0}")]
    Network(String),
    #[error("AI response: {0}")]
    Parse(String),
    #[error("Unsupported AI operation")]
    Unsupported,
}
pub fn validate_base_url(p: ProviderId, url: &str, has_key: bool) -> Result<(), AiError> {
    http::validate_url(p, url, has_key, false)
}
/// Validated host of the effective provider URL, without port, path or credentials.
pub fn provider_host(cfg: &ClientConfig) -> Result<String, AiError> {
    let base = cfg
        .base_url
        .as_deref()
        .unwrap_or(cfg.provider.default_base_url());
    validate_base_url(cfg.provider, base, cfg.api_key.is_some())?;
    let uri: ureq::http::Uri = base
        .parse()
        .map_err(|_| AiError::Config("Invalid provider URL".into()))?;
    Ok(uri
        .host()
        .ok_or_else(|| AiError::Config("Invalid provider URL".into()))?
        .trim_matches(['[', ']'])
        .to_ascii_lowercase())
}
pub fn build_client(cfg: ClientConfig) -> Result<Box<dyn LlmClient>, AiError> {
    build(cfg, false)
}
fn build(mut cfg: ClientConfig, test_http: bool) -> Result<Box<dyn LlmClient>, AiError> {
    if cfg.model.trim().is_empty() {
        return Err(AiError::Config("Select a model".into()));
    }
    cfg.api_key = cfg.api_key.as_deref().map(validate_key).transpose()?;
    if cfg.provider.needs_key() && cfg.api_key.is_none() {
        return Err(AiError::Config("No key saved; add your API key".into()));
    }
    let base = cfg
        .base_url
        .as_deref()
        .unwrap_or(cfg.provider.default_base_url())
        .trim_end_matches('/')
        .to_owned();
    http::validate_url(cfg.provider, &base, cfg.api_key.is_some(), test_http)?;
    let h = http::Http {
        cfg,
        base,
        test_http,
    };
    Ok(match h.cfg.provider {
        ProviderId::OpenAi | ProviderId::Local | ProviderId::Custom => Box::new(openai::Client(h)),
        ProviderId::Anthropic => Box::new(anthropic::Client(h)),
        ProviderId::Gemini => Box::new(gemini::Client(h)),
    })
}
#[cfg(test)]
mod tests;
