use career_ai::{
    build_client, validate_base_url, validate_key, AiError, AiSettings, ChatRequest, ClientConfig,
    LlmClient, ModelInfo, ProviderId, SecretStore,
};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, path::PathBuf, time::Instant};
use tauri::State;
pub struct AiState {
    pub settings_path: PathBuf,
    pub secrets: Box<dyn SecretStore>,
}
impl AiState {
    pub fn new(directory: PathBuf) -> Self {
        #[cfg(desktop)]
        let secrets: Box<dyn SecretStore> = Box::new(KeyringStore);
        #[cfg(mobile)]
        let secrets: Box<dyn SecretStore> = Box::new(career_ai::FileSecretStore::new(&directory));
        Self {
            settings_path: directory.join("ai.json"),
            secrets,
        }
    }
}
#[cfg(desktop)]
struct KeyringStore;
#[cfg(desktop)]
fn keyring_error() -> AiError {
    AiError::Config("OS keychain unavailable; unlock or repair your keychain and retry".into())
}
#[cfg(desktop)]
impl KeyringStore {
    fn entry(p: ProviderId) -> Result<keyring::Entry, AiError> {
        keyring::Entry::new("io.github.opencareeros.app", &format!("ai-{}", p.as_str()))
            .map_err(|_| keyring_error())
    }
}
#[cfg(desktop)]
impl SecretStore for KeyringStore {
    fn get(&self, p: ProviderId) -> Result<Option<String>, AiError> {
        match Self::entry(p)?.get_password() {
            Ok(key) => Ok(Some(validate_key(&key)?)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(keyring_error()),
        }
    }
    fn set(&self, p: ProviderId, key: &str) -> Result<(), AiError> {
        Self::entry(p)?
            .set_password(&validate_key(key)?)
            .map_err(|_| keyring_error())
    }
    fn delete(&self, p: ProviderId) -> Result<(), AiError> {
        match Self::entry(p)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err(keyring_error()),
        }
    }
}
#[derive(Serialize)]
pub struct AiProviderInfo {
    id: ProviderId,
    name: String,
    needs_key: bool,
    default_base_url: String,
}
#[derive(Serialize)]
pub struct SettingsOutput {
    provider: Option<ProviderId>,
    model: Option<String>,
    base_url: Option<String>,
    keys: HashMap<ProviderId, bool>,
}
#[derive(Deserialize)]
pub struct AiSettingsInput {
    provider: ProviderId,
    model: String,
    base_url: Option<String>,
}
#[derive(Serialize)]
pub struct AiTestResult {
    ok: bool,
    latency_ms: u64,
    model: String,
    message: Option<String>,
}
impl AiTestResult {
    fn failure(model: String, message: String, start: Instant) -> Self {
        Self {
            ok: false,
            latency_ms: start.elapsed().as_millis() as u64,
            model,
            message: Some(message),
        }
    }
}
#[tauri::command]
pub fn ai_providers() -> Result<Vec<AiProviderInfo>, String> {
    Ok(ProviderId::ALL
        .into_iter()
        .map(|p| AiProviderInfo {
            id: p,
            name: p.display_name().into(),
            needs_key: p.needs_key(),
            default_base_url: p.default_base_url().into(),
        })
        .collect())
}
fn settings_output(state: &AiState, s: AiSettings) -> Result<SettingsOutput, String> {
    let mut keys = HashMap::new();
    for p in ProviderId::ALL {
        keys.insert(
            p,
            state.secrets.get(p).map_err(|e| e.to_string())?.is_some(),
        );
    }
    Ok(SettingsOutput {
        provider: s.provider,
        model: s.model,
        base_url: s.base_url,
        keys,
    })
}
#[tauri::command]
pub fn ai_settings_get(state: State<'_, AiState>) -> Result<SettingsOutput, String> {
    settings_output(
        &state,
        AiSettings::load(&state.settings_path).map_err(|e| e.to_string())?,
    )
}
fn validated_settings(input: AiSettingsInput) -> Result<AiSettings, String> {
    let model = input.model.trim().to_owned();
    if model.is_empty() {
        return Err("Select a model".into());
    }
    let base_url = if matches!(input.provider, ProviderId::Local | ProviderId::Custom) {
        input
            .base_url
            .map(|s| s.trim().trim_end_matches('/').to_owned())
    } else {
        None
    };
    if input.provider == ProviderId::Custom {
        validate_base_url(
            input.provider,
            base_url.as_deref().unwrap_or_default(),
            false,
        )
        .map_err(|e| e.to_string())?;
    } else if let Some(base) = &base_url {
        validate_base_url(input.provider, base, false).map_err(|e| e.to_string())?;
    }
    Ok(AiSettings {
        provider: Some(input.provider),
        model: Some(model),
        base_url,
    })
}
#[tauri::command]
pub fn ai_settings_save(
    state: State<'_, AiState>,
    input: AiSettingsInput,
) -> Result<SettingsOutput, String> {
    let s = validated_settings(input)?;
    // Fail explicitly before changing settings if the keychain is inaccessible.
    let output = settings_output(&state, s.clone())?;
    if let Some(provider @ (ProviderId::Local | ProviderId::Custom)) = s.provider {
        validate_base_url(
            provider,
            s.base_url.as_deref().unwrap_or(provider.default_base_url()),
            state
                .secrets
                .get(provider)
                .map_err(|e| e.to_string())?
                .is_some(),
        )
        .map_err(|e| e.to_string())?;
    }
    s.save(&state.settings_path).map_err(|e| e.to_string())?;
    Ok(output)
}
#[tauri::command]
pub fn ai_key_set(
    state: State<'_, AiState>,
    provider: ProviderId,
    key: String,
) -> Result<(), String> {
    let key = validate_key(&key).map_err(|e| e.to_string())?;
    state.secrets.set(provider, &key).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn ai_key_clear(state: State<'_, AiState>, provider: ProviderId) -> Result<(), String> {
    state.secrets.delete(provider).map_err(|e| e.to_string())
}
fn selected_config(state: &AiState) -> Result<ClientConfig, String> {
    let s = AiSettings::load(&state.settings_path).map_err(|e| e.to_string())?;
    let provider = s
        .provider
        .ok_or("No provider selected; select an AI provider first")?;
    let api_key = state.secrets.get(provider).map_err(|e| e.to_string())?;
    if provider.needs_key() && api_key.is_none() {
        return Err("No key saved; add your API key for the selected provider".into());
    }
    Ok(ClientConfig {
        provider,
        model: s.model.unwrap_or_default(),
        base_url: s.base_url,
        api_key,
    })
}
/// Lists models for `provider` (default: the saved one) using its stored key. The
/// form can ask before anything is saved; `base_url` is honoured for `local` and `custom`.
#[tauri::command]
pub async fn ai_models(
    state: State<'_, AiState>,
    provider: Option<ProviderId>,
    base_url: Option<String>,
) -> Result<Vec<ModelInfo>, String> {
    let mut cfg = match provider {
        None => selected_config(&state)?,
        Some(p) => {
            let api_key = state.secrets.get(p).map_err(|e| e.to_string())?;
            if p.needs_key() && api_key.is_none() {
                return Err("No key saved; add your API key for the selected provider".into());
            }
            ClientConfig {
                provider: p,
                model: String::new(),
                base_url: None,
                api_key,
            }
        }
    };
    if provider.is_some() && matches!(cfg.provider, ProviderId::Local | ProviderId::Custom) {
        cfg.base_url = base_url.filter(|u| !u.trim().is_empty());
    }
    // Listing models does not depend on the model; build_client only needs a non-empty one.
    if cfg.model.trim().is_empty() {
        cfg.model = "-".into();
    }
    tauri::async_runtime::spawn_blocking(move || {
        build_client(cfg)
            .and_then(|c| c.list_models())
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|_| "AI model-list task failed".to_owned())?
}
fn test_client(
    client: Result<Box<dyn LlmClient>, AiError>,
    model: String,
    start: Instant,
) -> AiTestResult {
    let result = client.and_then(|c| {
        c.complete(&ChatRequest {
            system: None,
            user: "Reply with OK".into(),
            max_tokens: 8,
            temperature: None,
            json: false,
        })
    });
    match result {
        Ok(r) => AiTestResult {
            ok: true,
            latency_ms: start.elapsed().as_millis() as u64,
            model: r.model,
            message: None,
        },
        Err(e) => AiTestResult::failure(model, e.to_string(), start),
    }
}
#[tauri::command]
pub async fn ai_test(state: State<'_, AiState>) -> Result<AiTestResult, String> {
    let start = Instant::now();
    let settings = match AiSettings::load(&state.settings_path) {
        Ok(settings) => settings,
        Err(e) => return Ok(AiTestResult::failure(String::new(), e.to_string(), start)),
    };
    let provider = settings
        .provider
        .ok_or("No provider selected; select an AI provider first")?;
    let model = settings.model.unwrap_or_default();
    let api_key = match state.secrets.get(provider) {
        Ok(key) => key,
        Err(e) => return Ok(AiTestResult::failure(model, e.to_string(), start)),
    };
    if provider.needs_key() && api_key.is_none() {
        return Err("No key saved; add your API key for the selected provider".into());
    }
    let cfg = ClientConfig {
        provider,
        model,
        base_url: settings.base_url,
        api_key,
    };
    let model = cfg.model.clone();
    let fallback_model = model.clone();
    Ok(
        tauri::async_runtime::spawn_blocking(move || test_client(build_client(cfg), model, start))
            .await
            .unwrap_or_else(|_| {
                AiTestResult::failure(
                    fallback_model,
                    "AI connection-test task failed".into(),
                    start,
                )
            }),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use career_ai::MemorySecretStore;

    fn state() -> AiState {
        AiState {
            settings_path: std::env::temp_dir()
                .join(format!("ocos-ai-missing-{}.json", std::process::id())),
            secrets: Box::new(MemorySecretStore::new()),
        }
    }
    #[test]
    fn provider_contract() {
        let providers = ai_providers().unwrap();
        assert_eq!(providers.len(), 5);
        assert_eq!(serde_json::to_value(&providers[0]).unwrap()["id"], "openai");
        assert!(!providers[3].needs_key);
        assert_eq!(
            serde_json::to_value(&providers[4]).unwrap(),
            serde_json::json!({
                "id":"custom",
                "name":"Custom (OpenAI-compatible)",
                "needs_key":true,
                "default_base_url":""
            })
        );
    }
    #[test]
    fn settings_validation_and_cloud_override() {
        for provider in ProviderId::ALL {
            assert!(validated_settings(AiSettingsInput {
                provider,
                model: " ".into(),
                base_url: None
            })
            .is_err());
        }
        let s = validated_settings(AiSettingsInput {
            provider: ProviderId::OpenAi,
            model: " model ".into(),
            base_url: Some("http://unsafe".into()),
        })
        .unwrap();
        assert_eq!(s.base_url, None);
        assert_eq!(s.model.as_deref(), Some("model"));
        let s = validated_settings(AiSettingsInput {
            provider: ProviderId::Local,
            model: "model".into(),
            base_url: Some(" http://192.168.1.1:1234/v1/// ".into()),
        })
        .unwrap();
        assert_eq!(s.base_url.as_deref(), Some("http://192.168.1.1:1234/v1"));
        assert!(validated_settings(AiSettingsInput {
            provider: ProviderId::Local,
            model: "model".into(),
            base_url: Some("http://example.com".into())
        })
        .is_err());
    }
    #[test]
    fn settings_output_exposes_presence_only() {
        let state = state();
        state
            .secrets
            .set(ProviderId::Anthropic, "secret-never-returned")
            .unwrap();
        state
            .secrets
            .set(ProviderId::Custom, "custom-secret")
            .unwrap();
        let output =
            serde_json::to_value(settings_output(&state, AiSettings::default()).unwrap()).unwrap();
        assert_eq!(
            output["keys"],
            serde_json::json!({"openai":false,"anthropic":true,"gemini":false,"local":false,"custom":true})
        );
        assert_eq!(output["keys"].as_object().unwrap().len(), 5);
        assert!(!output.to_string().contains("secret-never-returned"));
        assert!(!output.to_string().contains("custom-secret"));
    }
    #[test]
    fn custom_settings_validation() {
        for base_url in [None, Some("".into()), Some(" \t".into())] {
            let e = validated_settings(AiSettingsInput {
                provider: ProviderId::Custom,
                model: "model".into(),
                base_url,
            })
            .unwrap_err();
            assert!(e.contains("Enter the provider's base URL"));
        }
        for base in ["https://example.com/api/v1", "http://127.0.0.1:1234/v1"] {
            let s = validated_settings(AiSettingsInput {
                provider: ProviderId::Custom,
                model: "model".into(),
                base_url: Some(format!(" {base}/// ")),
            })
            .unwrap();
            assert_eq!(s.base_url.as_deref(), Some(base));
        }
        for base in ["http://example.com", "http://192.168.1.1/v1", "invalid"] {
            assert!(validated_settings(AiSettingsInput {
                provider: ProviderId::Custom,
                model: "model".into(),
                base_url: Some(base.into()),
            })
            .is_err());
        }
    }
    #[test]
    fn selected_provider_required() {
        assert!(selected_config(&state())
            .err()
            .unwrap()
            .contains("No provider selected"));
    }
    struct TestClient;
    impl LlmClient for TestClient {
        fn complete(&self, req: &ChatRequest) -> Result<career_ai::ChatResponse, AiError> {
            assert_eq!(req.user, "Reply with OK");
            assert!(req.system.is_none());
            assert_eq!(req.max_tokens, 8);
            assert!(!req.json);
            Ok(career_ai::ChatResponse {
                text: "OK".into(),
                model: "test-model".into(),
            })
        }
        fn list_models(&self) -> Result<Vec<ModelInfo>, AiError> {
            unreachable!()
        }
    }
    #[test]
    fn connection_test_success() {
        let r = test_client(
            Ok(Box::new(TestClient)),
            "test-model".into(),
            Instant::now(),
        );
        assert!(r.ok);
        assert_eq!(r.model, "test-model");
        assert!(r.message.is_none());
    }
    #[test]
    fn connection_test_failure_is_result() {
        let r = test_client(
            Err(AiError::Network("Request failed or timed out".into())),
            "test-model".into(),
            Instant::now(),
        );
        assert!(!r.ok);
        assert_eq!(r.model, "test-model");
        assert!(r.message.unwrap().contains("Request failed"));
    }
}
