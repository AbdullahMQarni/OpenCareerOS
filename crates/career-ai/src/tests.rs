use super::*;
use serde_json::{json, Value};
use std::{sync::Arc, thread, time::Duration};
use tiny_http::{Header, Response, Server};
const KEY: &str = "secret-test-key-123";
fn config(p: ProviderId, base: String) -> ClientConfig {
    ClientConfig {
        provider: p,
        model: "test-model".into(),
        base_url: Some(base),
        api_key: Some(KEY.into()),
    }
}
fn request(json: bool) -> ChatRequest {
    ChatRequest {
        history: vec![],
        system: Some("system text".into()),
        user: "user text".into(),
        max_tokens: 17,
        temperature: Some(0.25),
        json,
    }
}
fn conversation(p: ProviderId) {
    let response = match p {
        ProviderId::Anthropic => json!({"content":[{"type":"text","text":"OK"}]}),
        ProviderId::Gemini => json!({"candidates":[{"content":{"parts":[{"text":"OK"}]}}]}),
        _ => json!({"choices":[{"message":{"content":"OK"}}]}),
    };
    let mut req = request(false);
    req.history = vec![
        ChatTurn {
            role: Role::User,
            content: "earlier question".into(),
        },
        ChatTurn {
            role: Role::Assistant,
            content: "earlier answer".into(),
        },
    ];
    let (result, _, _, _, body) = exchange(p, response, |c| c.complete(&req));
    assert_eq!(result.unwrap().text, "OK");
    if p == ProviderId::Gemini {
        assert_eq!(
            body["contents"],
            json!([
                {"role":"user","parts":[{"text":"earlier question"}]},
                {"role":"model","parts":[{"text":"earlier answer"}]},
                {"role":"user","parts":[{"text":"user text"}]}
            ])
        );
    } else {
        let mut expected = vec![];
        if p != ProviderId::Anthropic {
            expected.push(json!({"role":"system","content":"system text"}));
        }
        expected.extend([
            json!({"role":"user","content":"earlier question"}),
            json!({"role":"assistant","content":"earlier answer"}),
            json!({"role":"user","content":"user text"}),
        ]);
        assert_eq!(body["messages"], json!(expected));
    }
    assert_eq!(
        serde_json::from_value::<ChatTurn>(json!({"role":"assistant","content":"earlier answer"}))
            .unwrap(),
        req.history[1]
    );
}
#[test]
fn openai_history() {
    conversation(ProviderId::OpenAi);
}
#[test]
fn local_history() {
    conversation(ProviderId::Local);
}
#[test]
fn custom_history() {
    conversation(ProviderId::Custom);
}
#[test]
fn anthropic_history() {
    conversation(ProviderId::Anthropic);
}
#[test]
fn anthropic_consecutive_turns_keep_order_in_alternating_messages() {
    let mut req = request(false);
    req.history = vec![
        ChatTurn {
            role: Role::User,
            content: "first".into(),
        },
        ChatTurn {
            role: Role::User,
            content: "second".into(),
        },
        ChatTurn {
            role: Role::Assistant,
            content: "answer".into(),
        },
        ChatTurn {
            role: Role::User,
            content: "follow-up".into(),
        },
    ];
    let (result, _, _, _, body) = exchange(
        ProviderId::Anthropic,
        json!({"content":[{"type":"text","text":"OK"}]}),
        |c| c.complete(&req),
    );
    result.unwrap();
    assert_eq!(
        body["messages"],
        json!([
            {"role":"user","content":[{"type":"text","text":"first"},{"type":"text","text":"second"}]},
            {"role":"assistant","content":"answer"},
            {"role":"user","content":[{"type":"text","text":"follow-up"},{"type":"text","text":"user text"}]}
        ])
    );
}
#[test]
fn gemini_history() {
    conversation(ProviderId::Gemini);
}
// Only the built-in cloud providers need a test-only bypass for loopback HTTP.
fn mock_client(p: ProviderId, base: String) -> Box<dyn LlmClient> {
    if p == ProviderId::Custom {
        build_client(config(p, base)).unwrap()
    } else {
        build(config(p, base), true).unwrap()
    }
}
fn exchange<T>(
    p: ProviderId,
    response: Value,
    call: impl FnOnce(&dyn LlmClient) -> T,
) -> (T, String, String, Vec<(String, String)>, Value) {
    let server = Server::http("127.0.0.1:0").unwrap();
    let base = format!("http://{}/", server.server_addr());
    let handle = thread::spawn(move || {
        let mut r = server
            .recv_timeout(Duration::from_secs(5))
            .unwrap()
            .expect("mock request");
        let method = r.method().as_str().to_owned();
        let path = r.url().to_owned();
        let headers = r
            .headers()
            .iter()
            .map(|h| {
                (
                    h.field.to_string().to_ascii_lowercase(),
                    h.value.to_string(),
                )
            })
            .collect();
        let mut bytes = String::new();
        r.as_reader().read_to_string(&mut bytes).unwrap();
        let body = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_str(&bytes).unwrap()
        };
        r.respond(Response::from_string(response.to_string()))
            .unwrap();
        (method, path, headers, body)
    });
    let result = call(mock_client(p, base).as_ref());
    let (method, path, headers, body) = handle.join().unwrap();
    (result, method, path, headers, body)
}
fn completion(p: ProviderId, json_mode: bool) {
    let response = match p {
        ProviderId::Anthropic => {
            json!({"model":"returned","content":[{"type":"text","text":"O"},{"type":"thinking","thinking":"ignored"},{"type":"text","text":"K"}]})
        }
        ProviderId::Gemini => {
            json!({"modelVersion":"returned","candidates":[{"content":{"parts":[{"text":"O"},{"text":"K"}]}}]})
        }
        _ => json!({"model":"returned","choices":[{"message":{"content":"OK"}}]}),
    };
    let (result, method, path, headers, b) =
        exchange(p, response, |c| c.complete(&request(json_mode)).unwrap());
    assert_eq!(result.text, "OK");
    assert_eq!(result.model, "returned");
    assert_eq!(method, "POST");
    let header = |name: &str| {
        headers
            .iter()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.as_str())
    };
    assert_eq!(header("content-type"), Some("application/json"));
    assert!(!path.contains(KEY));
    match p {
        ProviderId::OpenAi | ProviderId::Local | ProviderId::Custom => {
            assert_eq!(path, "/chat/completions");
            assert_eq!(
                header("authorization"),
                Some(format!("Bearer {KEY}").as_str())
            );
            assert_eq!(b["model"], "test-model");
            assert_eq!(b["max_tokens"], 17);
            assert_eq!(b["temperature"], 0.25);
            assert_eq!(
                b["messages"],
                json!([{"role":"system","content":"system text"},{"role":"user","content":"user text"}])
            );
            assert_eq!(b.get("response_format").is_some(), json_mode);
            if json_mode {
                assert_eq!(b["response_format"], json!({"type":"json_object"}));
            }
        }
        ProviderId::Anthropic => {
            assert_eq!(path, "/v1/messages");
            assert_eq!(header("x-api-key"), Some(KEY));
            assert_eq!(header("anthropic-version"), Some("2023-06-01"));
            assert_eq!(b["model"], "test-model");
            assert_eq!(b["max_tokens"], 17);
            assert_eq!(b["temperature"], 0.25);
            assert_eq!(
                b["messages"],
                json!([{"role":"user","content":"user text"}])
            );
            assert_eq!(
                b["system"],
                if json_mode {
                    "system text\nRespond with a single valid JSON object only."
                } else {
                    "system text"
                }
            );
        }
        ProviderId::Gemini => {
            assert_eq!(path, "/v1beta/models/test-model:generateContent");
            assert_eq!(header("x-goog-api-key"), Some(KEY));
            assert_eq!(
                b["systemInstruction"],
                json!({"parts":[{"text":"system text"}]})
            );
            assert_eq!(
                b["contents"],
                json!([{"role":"user","parts":[{"text":"user text"}]}])
            );
            assert_eq!(b["generationConfig"]["maxOutputTokens"], 17);
            assert_eq!(b["generationConfig"]["temperature"], 0.25);
            assert_eq!(
                b["generationConfig"].get("responseMimeType").is_some(),
                json_mode
            );
            if json_mode {
                assert_eq!(
                    b["generationConfig"]["responseMimeType"],
                    "application/json"
                );
            }
        }
    }
}
#[test]
fn openai_completion() {
    completion(ProviderId::OpenAi, false)
}
#[test]
fn openai_json() {
    completion(ProviderId::OpenAi, true)
}
#[test]
fn local_completion() {
    completion(ProviderId::Local, false)
}
#[test]
fn local_json() {
    completion(ProviderId::Local, true)
}
#[test]
fn custom_completion() {
    completion(ProviderId::Custom, false)
}
#[test]
fn custom_json() {
    completion(ProviderId::Custom, true)
}
#[test]
fn anthropic_completion() {
    completion(ProviderId::Anthropic, false)
}
#[test]
fn anthropic_json() {
    completion(ProviderId::Anthropic, true)
}
#[test]
fn gemini_completion() {
    completion(ProviderId::Gemini, false)
}
#[test]
fn gemini_json() {
    completion(ProviderId::Gemini, true)
}
fn model_list(p: ProviderId) {
    let response = if p == ProviderId::Gemini {
        json!({"models":[{"name":"models/test-model","displayName":"Friendly","supportedGenerationMethods":["generateContent"]},{"name":"models/embed","supportedGenerationMethods":["embedContent"]}]})
    } else {
        json!({"data":[{"id":"test-model","display_name":"Friendly"}]})
    };
    let (result, method, path, headers, b) = exchange(p, response, |c| c.list_models().unwrap());
    assert_eq!(method, "GET");
    assert!(b.is_null());
    assert_eq!(result.len(), 1);
    assert_eq!(result[0].id, "test-model");
    assert_eq!(
        result[0].label,
        if matches!(p, ProviderId::Anthropic | ProviderId::Gemini) {
            "Friendly"
        } else {
            "test-model"
        }
    );
    assert_eq!(
        path,
        match p {
            ProviderId::Anthropic => "/v1/models",
            ProviderId::Gemini => "/v1beta/models",
            _ => "/models",
        }
    );
    let name = match p {
        ProviderId::Anthropic => "x-api-key",
        ProviderId::Gemini => "x-goog-api-key",
        _ => "authorization",
    };
    assert!(headers.iter().any(|(k, v)| k == name && v.contains(KEY)));
    assert!(!path.contains(KEY));
}
#[test]
fn openai_models() {
    model_list(ProviderId::OpenAi)
}
#[test]
fn local_models() {
    model_list(ProviderId::Local)
}
#[test]
fn custom_models() {
    model_list(ProviderId::Custom)
}
#[test]
fn anthropic_models() {
    model_list(ProviderId::Anthropic)
}
#[test]
fn gemini_models_filter_and_strip() {
    model_list(ProviderId::Gemini)
}
fn raw_error(p: ProviderId, status: u16, body: String) -> AiError {
    let server = Server::http("127.0.0.1:0").unwrap();
    let base = format!("http://{}", server.server_addr());
    let handle = thread::spawn(move || {
        let r = server
            .recv_timeout(Duration::from_secs(5))
            .unwrap()
            .unwrap();
        let _ = r.respond(Response::from_string(body).with_status_code(status));
    });
    let error = mock_client(p, base).complete(&request(false)).unwrap_err();
    handle.join().unwrap();
    error
}
#[test]
fn http_status_mapping_and_redaction() {
    for (status, message) in [
        (401, "Check your API key"),
        (403, "Check your API key"),
        (404, "Model not found"),
        (429, "Rate limited / quota exceeded"),
        (500, "Provider request failed"),
    ] {
        let error = raw_error(
            ProviderId::OpenAi,
            status,
            json!({"error":{"message":format!("{KEY} user text {}","x".repeat(1000))}}).to_string(),
        );
        assert!(error.to_string().contains(message));
        assert!(!format!("{error} {error:?}").contains(KEY));
        assert!(!format!("{error} {error:?}").contains("user text"));
        assert!(matches!(error,AiError::Http{status:s,..}if s==status));
    }
}
#[test]
fn malformed_response_redacted() {
    let e = raw_error(ProviderId::OpenAi, 200, format!("{KEY} user text"));
    assert!(matches!(e, AiError::Parse(_)));
    assert!(!format!("{e} {e:?}").contains(KEY));
}
#[test]
fn response_body_capped() {
    let e = raw_error(ProviderId::OpenAi, 200, "x".repeat(4 * 1024 * 1024 + 1));
    assert!(e.to_string().contains("4 MiB"));
}
#[test]
fn redirect_not_followed() {
    let target = Server::http("127.0.0.1:0").unwrap();
    let server = Server::http("127.0.0.1:0").unwrap();
    let base = format!("http://{}", server.server_addr());
    let location = format!("http://{}/stolen", target.server_addr());
    let handle = thread::spawn(move || {
        server
            .recv_timeout(Duration::from_secs(5))
            .unwrap()
            .unwrap()
            .respond(
                Response::empty(302).with_header(Header::from_bytes("Location", location).unwrap()),
            )
            .unwrap();
    });
    let e = mock_client(ProviderId::Local, base)
        .list_models()
        .unwrap_err();
    assert!(matches!(e, AiError::Http { status: 302, .. }));
    handle.join().unwrap();
    assert!(target
        .recv_timeout(Duration::from_millis(100))
        .unwrap()
        .is_none());
}
#[test]
fn cloud_http_rejected() {
    for p in [
        ProviderId::OpenAi,
        ProviderId::Anthropic,
        ProviderId::Gemini,
    ] {
        assert!(build_client(config(p, "http://127.0.0.1:1234".into())).is_err());
        assert!(build_client(config(p, "https://example.invalid".into())).is_ok());
    }
}
#[test]
fn custom_url_rules() {
    for host in ["localhost", "127.0.0.1", "[::1]"] {
        assert!(build_client(config(ProviderId::Custom, format!("http://{host}/v1"))).is_ok());
    }
    for host in [
        "example.com",
        "8.8.8.8",
        "10.1.2.3",
        "172.16.0.1",
        "192.168.1.1",
        "[fe80::1]",
        "[fd00::1]",
        "server.local",
        "localhost.evil",
    ] {
        for has_key in [false, true] {
            assert!(
                validate_base_url(ProviderId::Custom, &format!("http://{host}/v1"), has_key)
                    .is_err()
            );
            assert!(
                validate_base_url(ProviderId::Custom, &format!("https://{host}/v1"), has_key)
                    .is_ok()
            );
        }
    }
    for url in [
        "ftp://localhost",
        "https://user:secret@example.com",
        "https://example.com?key=secret",
        "https://example.com/#secret",
        "localhost",
        "http://127.0.0.1\\@evil",
    ] {
        assert!(validate_base_url(ProviderId::Custom, url, true).is_err());
    }
}
#[test]
fn custom_base_url_required() {
    for base_url in [None, Some("".into()), Some(" \t".into())] {
        let mut cfg = config(ProviderId::Custom, String::new());
        cfg.base_url = base_url;
        let e = build_client(cfg).err().unwrap();
        assert!(matches!(e, AiError::Config(_)));
        assert!(e.to_string().contains("Enter the provider's base URL"));
    }
}
#[test]
fn custom_errors_redacted() {
    for status in [200, 302, 401, 403, 404, 429, 500] {
        let e = raw_error(ProviderId::Custom, status, format!("{KEY} user text"));
        assert!(!format!("{e} {e:?}").contains(KEY));
        assert!(!format!("{e} {e:?}").contains("user text"));
    }
}
#[test]
fn local_url_rules() {
    for host in [
        "127.0.0.1",
        "localhost",
        "[::1]",
        "10.1.2.3",
        "172.16.0.1",
        "172.31.255.255",
        "192.168.1.1",
        "[fe80::1]",
        "[febf::1]",
        "[fd00::1]",
        "server.local",
    ] {
        assert!(
            validate_base_url(ProviderId::Local, &format!("http://{host}:1234/v1"), false).is_ok(),
            "{host}"
        );
    }
    for host in [
        "example.com",
        "8.8.8.8",
        "172.15.0.1",
        "172.32.0.1",
        "192.169.1.1",
        "[fc00::1]",
        "[fec0::1]",
        "localhost.evil",
    ] {
        assert!(
            validate_base_url(ProviderId::Local, &format!("http://{host}"), false).is_err(),
            "{host}"
        );
    }
    for host in [
        "10.1.1.1",
        "172.20.1.1",
        "192.168.1.1",
        "server.local",
        "[fd00::1]",
    ] {
        assert!(validate_base_url(ProviderId::Local, &format!("http://{host}"), true).is_err());
    }
    for url in [
        "ftp://localhost",
        "https://user:secret@example.com",
        "https://example.com?key=secret",
        "https://example.com/#secret",
        "localhost",
        "http://127.0.0.1\\@evil",
    ] {
        assert!(validate_base_url(ProviderId::Local, url, false).is_err());
    }
    assert!(validate_base_url(ProviderId::Local, "http://127.0.0.1:1234/v1", true).is_ok());
}
#[test]
fn http_helper_rechecks_url() {
    let h = http::Http {
        cfg: config(ProviderId::Local, "http://10.1.1.1".into()),
        base: "http://10.1.1.1".into(),
        test_http: false,
    };
    assert!(matches!(h.send("/models", None), Err(AiError::Config(_))));
}
#[test]
fn missing_key_and_model_rejected() {
    let mut cfg = config(ProviderId::OpenAi, "https://example.invalid".into());
    cfg.api_key = None;
    assert!(build_client(cfg).is_err());
    let mut cfg = config(ProviderId::Local, "http://localhost".into());
    cfg.model = " ".into();
    assert!(build_client(cfg).is_err());
}
#[test]
fn local_without_key_and_optional_fields() {
    let server = Server::http("127.0.0.1:0").unwrap();
    let base = format!("http://{}/v1///", server.server_addr());
    let handle = thread::spawn(move || {
        let mut r = server
            .recv_timeout(Duration::from_secs(5))
            .unwrap()
            .unwrap();
        assert_eq!(r.url(), "/v1/chat/completions");
        assert!(!r.headers().iter().any(|h| h.field.equiv("Authorization")));
        let b: Value = serde_json::from_reader(r.as_reader()).unwrap();
        assert_eq!(b["messages"].as_array().unwrap().len(), 1);
        assert!(b.get("temperature").is_none());
        assert!(b.get("response_format").is_none());
        r.respond(Response::from_string(
            json!({"choices":[{"message":{"content":"OK"}}]}).to_string(),
        ))
        .unwrap();
    });
    let mut cfg = config(ProviderId::Local, base);
    cfg.api_key = None;
    let c = build_client(cfg).unwrap();
    let mut r = request(false);
    r.system = None;
    r.temperature = None;
    assert_eq!(c.complete(&r).unwrap().model, "test-model");
    handle.join().unwrap();
}
#[test]
fn settings_roundtrip_atomic_and_corrupt() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("ai.json");
    assert_eq!(AiSettings::load(&path).unwrap(), AiSettings::default());
    let s = AiSettings {
        provider: Some(ProviderId::Custom),
        model: Some("model".into()),
        base_url: Some("http://localhost/v1".into()),
    };
    s.save(&path).unwrap();
    s.save(&path).unwrap();
    assert_eq!(AiSettings::load(&path).unwrap(), s);
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    std::fs::write(&path, KEY).unwrap();
    let e = AiSettings::load(path).unwrap_err();
    assert!(!format!("{e} {e:?}").contains(KEY));
}
#[test]
fn concurrent_atomic_settings_saves() {
    let dir = tempfile::tempdir().unwrap();
    let path = Arc::new(dir.path().join("ai.json"));
    let handles: Vec<_> = (0..8)
        .map(|i| {
            let path = path.clone();
            thread::spawn(move || {
                AiSettings {
                    model: Some(i.to_string()),
                    ..Default::default()
                }
                .save(path.as_ref())
                .unwrap();
            })
        })
        .collect();
    for h in handles {
        h.join().unwrap();
    }
    assert!(AiSettings::load(path.as_ref()).unwrap().model.is_some());
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
}
fn secret_behavior(store: &dyn SecretStore) {
    assert_eq!(store.get(ProviderId::OpenAi).unwrap(), None);
    store.delete(ProviderId::OpenAi).unwrap();
    store.set(ProviderId::OpenAi, " key-one ").unwrap();
    assert_eq!(
        store.get(ProviderId::OpenAi).unwrap().as_deref(),
        Some("key-one")
    );
    store.set(ProviderId::Gemini, "key-two").unwrap();
    store.set(ProviderId::Custom, "custom-key").unwrap();
    store.set(ProviderId::OpenAi, "replacement").unwrap();
    store.delete(ProviderId::OpenAi).unwrap();
    assert_eq!(store.get(ProviderId::OpenAi).unwrap(), None);
    assert_eq!(
        store.get(ProviderId::Custom).unwrap().as_deref(),
        Some("custom-key")
    );
    assert_eq!(
        store.get(ProviderId::Gemini).unwrap().as_deref(),
        Some("key-two")
    );
    for key in ["", " ", "with space", "a\nb", "a\tb", "a\0b"] {
        assert!(store.set(ProviderId::Local, key).is_err());
    }
    assert!(store.set(ProviderId::Local, &"x".repeat(513)).is_err());
}
#[test]
fn memory_secret_store() {
    secret_behavior(&MemorySecretStore::new());
}
#[test]
fn file_secret_store() {
    let dir = tempfile::tempdir().unwrap();
    secret_behavior(&FileSecretStore::new(dir.path()));
    let store = FileSecretStore::new(dir.path());
    assert_eq!(
        store.get(ProviderId::Gemini).unwrap().as_deref(),
        Some("key-two")
    );
    assert!(dir.path().join("ai-keys.json").is_file());
}
#[test]
fn corrupt_secret_file_redacted() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(dir.path().join("ai-keys.json"), KEY).unwrap();
    let e = FileSecretStore::new(dir.path())
        .get(ProviderId::OpenAi)
        .unwrap_err();
    assert!(!format!("{e} {e:?}").contains(KEY));
}
#[test]
fn key_validation() {
    assert_eq!(validate_key(" \tkey\r\n").unwrap(), "key");
    assert!(validate_key(&"x".repeat(512)).is_ok());
    assert!(validate_key("key\u{7f}").is_err());
    assert!(validate_key("a\u{2003}b").is_err());
}
#[test]
fn provider_serialization_and_defaults() {
    assert_eq!(serde_json::to_value(ProviderId::Custom).unwrap(), "custom");
    for p in ProviderId::ALL {
        assert_eq!(serde_json::to_value(p).unwrap(), p.as_str());
        assert_eq!(
            serde_json::from_value::<ProviderId>(json!(p.as_str())).unwrap(),
            p
        );
        assert!(!p.display_name().is_empty());
        assert_eq!(
            validate_base_url(p, p.default_base_url(), p.needs_key()).is_ok(),
            p != ProviderId::Custom
        );
    }
}
#[cfg(unix)]
#[test]
fn secret_file_permissions() {
    use std::os::unix::fs::PermissionsExt;
    let dir = tempfile::tempdir().unwrap();
    FileSecretStore::new(dir.path())
        .set(ProviderId::Local, "key")
        .unwrap();
    assert_eq!(
        std::fs::metadata(dir.path().join("ai-keys.json"))
            .unwrap()
            .permissions()
            .mode()
            & 0o777,
        0o600
    );
}

#[test]
fn network_failure_redacted() {
    let server = Server::http("127.0.0.1:0").unwrap();
    let base = format!("http://{}", server.server_addr());
    drop(server);
    let e = mock_client(ProviderId::OpenAi, base)
        .list_models()
        .unwrap_err();
    assert!(matches!(e, AiError::Network(_)));
    assert!(!format!("{e} {e:?}").contains(KEY));
}

#[test]
fn config_errors_redacted() {
    for p in [ProviderId::OpenAi, ProviderId::Custom] {
        for base in [
            format!("http://{KEY}.example.invalid"),
            format!("https://user:{KEY}@example.invalid"),
        ] {
            let e = build_client(config(p, base)).err().unwrap();
            assert!(matches!(e, AiError::Config(_)));
            assert!(!format!("{e} {e:?}").contains(KEY));
        }
        let mut cfg = config(p, "https://example.invalid".into());
        cfg.api_key = Some(format!("{KEY} invalid"));
        let e = build_client(cfg).err().unwrap();
        assert!(!format!("{e} {e:?}").contains(KEY));
    }
}

#[test]
fn unexpected_response_shape_redacted() {
    for p in ProviderId::ALL {
        let (result, ..) = exchange(p, json!({"unexpected":KEY}), |c| {
            c.complete(&request(false))
        });
        let e = result.unwrap_err();
        assert!(matches!(e, AiError::Parse(_)));
        assert!(!format!("{e} {e:?}").contains(KEY));
    }
}

#[test]
fn answer_text_strips_reasoning_and_rejects_empty() {
    use crate::http::answer_text;
    assert_eq!(
        answer_text("<think>plan</think>Hello", None).unwrap(),
        "Hello"
    );
    assert_eq!(
        answer_text("A<think>x</think> B<think>y</think>", None).unwrap(),
        "A B"
    );
    assert_eq!(answer_text("  ok \n", None).unwrap(), "ok");
    // Unclosed reasoning (cut off) leaves nothing to show.
    let e = answer_text("<think>still thinking", Some("length")).unwrap_err();
    assert!(e.to_string().contains("finish reason: length"));
    assert!(answer_text("", None).is_err());
    assert!(answer_text("   ", Some("stop")).is_err());
}

#[test]
fn empty_answers_are_errors_on_every_adapter() {
    let cases = [
        (
            ProviderId::Local,
            json!({"model":"m","choices":[{"message":{"content":""},"finish_reason":"length"}]}),
        ),
        (
            ProviderId::Local,
            json!({"model":"m","choices":[{"message":{"content":null,"reasoning_content":"thoughts"},"finish_reason":"length"}]}),
        ),
        (
            ProviderId::Anthropic,
            json!({"model":"m","content":[{"type":"text","text":""}],"stop_reason":"max_tokens"}),
        ),
        (
            ProviderId::Gemini,
            json!({"modelVersion":"m","candidates":[{"content":{"parts":[{"text":""}]},"finishReason":"MAX_TOKENS"}]}),
        ),
    ];
    for (p, response) in cases {
        let (err, ..) = exchange(p, response, |c| c.complete(&request(false)).unwrap_err());
        assert!(err.to_string().contains("empty answer"), "{p:?}: {err}");
        assert!(!err.to_string().contains(KEY));
    }
}

#[test]
fn content_parts_array_is_accepted() {
    let (res, ..) = exchange(
        ProviderId::Local,
        json!({"model":"m","choices":[{"message":{"content":[{"type":"text","text":"Hel"},{"type":"text","text":"lo"}]}}]}),
        |c| c.complete(&request(false)).unwrap(),
    );
    assert_eq!(res.text, "Hello");
}

fn tool_specs() -> Vec<ToolSpec> {
    vec![ToolSpec {
        name: "lookup".into(),
        description: "Look up data".into(),
        input_schema: json!({"type":"object","properties":{"q":{"type":"string"}}}),
    }]
}
fn tools_turns() -> Vec<TurnMsg> {
    vec![
        TurnMsg::System {
            text: "system".into(),
        },
        TurnMsg::User {
            text: "question".into(),
        },
    ]
}
#[test]
fn tools_calls_arguments_and_multiple_calls() {
    for provider in [ProviderId::OpenAi, ProviderId::Custom, ProviderId::Local] {
        for args in [json!({"q":"rust"}), json!("{\"q\":\"rust\"}")] {
            let response = json!({"choices":[{"message":{"content":"Plan","tool_calls":[{"id":"one","type":"function","function":{"name":"lookup","arguments":args}},{"id":"two","type":"function","function":{"name":"lookup","arguments":"{}"}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":4}});
            let (result, _, _, _, body) = exchange(provider, response, |c| {
                c.complete_with_tools(&tools_turns(), &tool_specs(), &ToolOptions::default())
            });
            let turn = result.unwrap();
            assert_eq!(turn.content.len(), 3);
            assert!(
                matches!(&turn.content[1],ToolContent::Call(c) if c.call_id=="one"&&c.arguments==json!({"q":"rust"}))
            );
            assert_eq!(turn.usage.input_tokens, Some(12));
            assert_eq!(turn.finish_reason.as_deref(), Some("tool_calls"));
            assert_eq!(body["tools"][0]["type"], "function");
            assert_eq!(
                body["tools"][0]["function"]["parameters"],
                tool_specs()[0].input_schema
            );
        }
    }
}
#[test]
fn tools_round_trip_with_tool_call_id() {
    let server = Server::http("127.0.0.1:0").unwrap();
    let base = format!("http://{}", server.server_addr());
    let handle = thread::spawn(move || {
        for i in 0..2 {
            let mut r = server
                .recv_timeout(Duration::from_secs(5))
                .unwrap()
                .unwrap();
            let mut body = String::new();
            r.as_reader().read_to_string(&mut body).unwrap();
            let b: Value = serde_json::from_str(&body).unwrap();
            let response = if i == 0 {
                json!({"choices":[{"message":{"content":null,"tool_calls":[{"id":"c1","function":{"name":"lookup","arguments":"{}"}}]},"finish_reason":"tool_calls"}]})
            } else {
                assert_eq!(b["messages"][2]["tool_calls"][0]["id"], "c1");
                assert_eq!(
                    b["messages"][2]["tool_calls"][0]["function"]["arguments"],
                    "{}"
                );
                assert_eq!(
                    b["messages"][3],
                    json!({"role":"tool","tool_call_id":"c1","content":"{\"found\":true}"})
                );
                json!({"choices":[{"message":{"content":"Found"},"finish_reason":"stop"}]})
            };
            r.respond(Response::from_string(response.to_string()))
                .unwrap();
        }
    });
    let client = mock_client(ProviderId::OpenAi, base);
    let mut turns = tools_turns();
    let first = client
        .complete_with_tools(&turns, &tool_specs(), &ToolOptions::default())
        .unwrap();
    turns.push(TurnMsg::Assistant {
        content: first.content,
        continuation: first.continuation,
    });
    turns.push(TurnMsg::Tool {
        call_id: "c1".into(),
        text: "{\"found\":true}".into(),
    });
    let last = client
        .complete_with_tools(&turns, &tool_specs(), &ToolOptions::default())
        .unwrap();
    assert_eq!(
        last.content,
        vec![ToolContent::Text {
            text: "Found".into()
        }]
    );
    handle.join().unwrap();
}
#[test]
fn tools_unknown_malformed_and_empty_are_redacted() {
    for (name, args) in [
        ("unknown", json!({})),
        ("lookup", json!("{bad secret-test-key-123")),
        ("lookup", json!([1])),
    ] {
        let v = json!({"choices":[{"message":{"tool_calls":[{"id":"c","function":{"name":name,"arguments":args}}]}}]});
        let (result, _, _, _, _) = exchange(ProviderId::OpenAi, v, |c| {
            c.complete_with_tools(&tools_turns(), &tool_specs(), &ToolOptions::default())
        });
        if name == "unknown" {
            let e = result.unwrap_err();
            assert!(matches!(e, AiError::Parse(_)));
            assert!(!e.to_string().contains(KEY));
        } else {
            let turn = result.unwrap();
            assert!(matches!(&turn.content[0], ToolContent::Call(c) if !c.arguments.is_object()));
        }
    }
    for content in [Value::Null, json!(""), json!("<think>reasoning</think>")] {
        let (result, _, _, _, _) = exchange(
            ProviderId::Custom,
            json!({"choices":[{"message":{"content":content}}]}),
            |c| c.complete_with_tools(&tools_turns(), &tool_specs(), &ToolOptions::default()),
        );
        assert!(result.unwrap_err().to_string().contains("empty"));
    }
}
#[test]
fn tools_status_mapping_and_synthetic_capability_cache() {
    for status in [400, 422, 501, 401, 429] {
        let server = Server::http("127.0.0.1:0").unwrap();
        let base = format!("http://{}", server.server_addr());
        let handle = thread::spawn(move || {
            let r = server
                .recv_timeout(Duration::from_secs(5))
                .unwrap()
                .unwrap();
            r.respond(Response::from_string(KEY).with_status_code(status))
                .unwrap();
        });
        let c = mock_client(ProviderId::OpenAi, base);
        let e = c
            .complete_with_tools(&tools_turns(), &tool_specs(), &ToolOptions::default())
            .unwrap_err();
        handle.join().unwrap();
        if matches!(status, 400 | 422 | 501) {
            assert!(matches!(e, AiError::Unsupported));
        } else {
            assert!(matches!(e,AiError::Http{status:s,..} if s==status));
            assert!(!e.to_string().contains(KEY));
        }
    }
    for supported in [true, false] {
        let server = Server::http("127.0.0.1:0").unwrap();
        let base = format!("http://{}", server.server_addr());
        let handle = thread::spawn(move || {
            let mut r = server
                .recv_timeout(Duration::from_secs(5))
                .unwrap()
                .unwrap();
            let mut text = String::new();
            r.as_reader().read_to_string(&mut text).unwrap();
            let body: Value = serde_json::from_str(&text).unwrap();
            assert_eq!(body["tools"][0]["function"]["name"], "capability_check");
            assert_eq!(body["messages"].as_array().unwrap().len(), 1);
            assert!(!text.contains("career_facts"));
            let response = if supported {
                Response::from_string(json!({"choices":[{"message":{"tool_calls":[{"id":"probe","function":{"name":"capability_check","arguments":"{}"}}]}}]}).to_string())
            } else {
                Response::from_string("unsupported").with_status_code(400)
            };
            r.respond(response).unwrap();
            assert!(server
                .recv_timeout(Duration::from_millis(150))
                .unwrap()
                .is_none());
        });
        let c = mock_client(ProviderId::OpenAi, base);
        assert_eq!(c.supports_tools().unwrap(), supported);
        assert_eq!(c.supports_tools().unwrap(), supported);
        handle.join().unwrap();
    }
}
#[test]
fn non_openai_providers_keep_chat_but_do_not_support_tools() {
    for p in [ProviderId::Anthropic, ProviderId::Gemini] {
        let c = mock_client(p, "http://127.0.0.1:1".into());
        assert!(!c.supports_tools().unwrap());
        assert!(matches!(
            c.complete_with_tools(&tools_turns(), &tool_specs(), &ToolOptions::default()),
            Err(AiError::Unsupported)
        ));
    }
}
