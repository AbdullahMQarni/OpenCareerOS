use crate::{
    http::{answer_text, parse_error, Http},
    *,
};
use serde_json::json;
pub(crate) struct Client(pub Http);
impl LlmClient for Client {
    fn complete(&self, r: &ChatRequest) -> Result<ChatResponse, AiError> {
        let mut contents: Vec<_> = r.history.iter().map(|t| json!({"role":match t.role { Role::User => "user", Role::Assistant => "model" },"parts":[{"text":t.content}]})).collect();
        contents.push(json!({"role":"user","parts":[{"text":r.user}]}));
        let mut b =
            json!({"contents":contents,"generationConfig":{"maxOutputTokens":r.max_tokens}});
        if let Some(s) = &r.system {
            b["systemInstruction"] = json!({"parts":[{"text":s}]});
        }
        if let Some(t) = r.temperature {
            b["generationConfig"]["temperature"] = json!(t);
        }
        if r.json {
            b["generationConfig"]["responseMimeType"] = json!("application/json");
        }
        let v = self.0.send(
            &format!("/v1beta/models/{}:generateContent", self.0.cfg.model),
            Some(b),
        )?;
        let parts = v["candidates"][0]["content"]["parts"]
            .as_array()
            .ok_or_else(parse_error)?;
        if !parts.iter().any(|p| p["text"].is_string()) {
            return Err(parse_error());
        }
        Ok(ChatResponse {
            text: answer_text(
                &parts
                    .iter()
                    .filter_map(|p| p["text"].as_str())
                    .collect::<String>(),
                v["candidates"][0]["finishReason"].as_str(),
            )?,
            model: v["modelVersion"]
                .as_str()
                .unwrap_or(&self.0.cfg.model)
                .into(),
        })
    }
    fn list_models(&self) -> Result<Vec<ModelInfo>, AiError> {
        let v = self.0.send("/v1beta/models", None)?;
        v["models"]
            .as_array()
            .ok_or_else(parse_error)?
            .iter()
            .filter(|m| {
                m["supportedGenerationMethods"]
                    .as_array()
                    .is_some_and(|a| a.iter().any(|v| v == "generateContent"))
            })
            .map(|m| {
                let name = m["name"].as_str().ok_or_else(parse_error)?;
                let id = name.strip_prefix("models/").unwrap_or(name).to_owned();
                Ok(ModelInfo {
                    label: m["displayName"].as_str().unwrap_or(&id).into(),
                    id,
                })
            })
            .collect()
    }
}
