use crate::{
    http::{models, parse_error, Http},
    *,
};
use serde_json::json;
pub(crate) struct Client(pub Http);
impl LlmClient for Client {
    fn complete(&self, r: &ChatRequest) -> Result<ChatResponse, AiError> {
        let mut messages = Vec::new();
        if let Some(s) = &r.system {
            messages.push(json!({"role":"system","content":s}));
        }
        messages.extend(
            r.history
                .iter()
                .map(|t| json!({"role":t.role,"content":t.content})),
        );
        messages.push(json!({"role":"user","content":r.user}));
        let mut b = json!({"model":self.0.cfg.model,"messages":messages,"max_tokens":r.max_tokens});
        if let Some(t) = r.temperature {
            b["temperature"] = json!(t);
        }
        if r.json {
            b["response_format"] = json!({"type":"json_object"});
        }
        let v = self.0.send("/chat/completions", Some(b))?;
        Ok(ChatResponse {
            text: v["choices"][0]["message"]["content"]
                .as_str()
                .ok_or_else(parse_error)?
                .into(),
            model: v["model"].as_str().unwrap_or(&self.0.cfg.model).into(),
        })
    }
    fn list_models(&self) -> Result<Vec<ModelInfo>, AiError> {
        models(&self.0.send("/models", None)?, "id")
    }
}
