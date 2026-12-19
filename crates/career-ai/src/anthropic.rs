use crate::{
    http::{models, parse_error, Http},
    *,
};
use serde_json::json;
pub(crate) struct Client(pub Http);
impl LlmClient for Client {
    fn complete(&self, r: &ChatRequest) -> Result<ChatResponse, AiError> {
        let mut b = json!({"model":self.0.cfg.model,"max_tokens":r.max_tokens,"messages":[{"role":"user","content":r.user}]});
        let mut system = r.system.clone().unwrap_or_default();
        if r.json {
            if !system.is_empty() {
                system.push('\n');
            }
            system.push_str("Respond with a single valid JSON object only.");
        }
        if r.system.is_some() || r.json {
            b["system"] = json!(system);
        }
        if let Some(t) = r.temperature {
            b["temperature"] = json!(t);
        }
        let v = self.0.send("/v1/messages", Some(b))?;
        let blocks = v["content"].as_array().ok_or_else(parse_error)?;
        let mut text = String::new();
        for block in blocks {
            if block["type"] == "text" {
                text.push_str(block["text"].as_str().ok_or_else(parse_error)?);
            }
        }
        if !blocks.iter().any(|b| b["type"] == "text") {
            return Err(parse_error());
        }
        Ok(ChatResponse {
            text,
            model: v["model"].as_str().unwrap_or(&self.0.cfg.model).into(),
        })
    }
    fn list_models(&self) -> Result<Vec<ModelInfo>, AiError> {
        models(&self.0.send("/v1/models", None)?, "display_name")
    }
}
