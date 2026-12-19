use crate::{
    http::{answer_text, models, parse_error, Http},
    *,
};
use serde_json::json;
pub(crate) struct Client(pub Http);
impl LlmClient for Client {
    fn complete(&self, r: &ChatRequest) -> Result<ChatResponse, AiError> {
        let mut messages: Vec<serde_json::Value> = Vec::new();
        for (role, content) in r
            .history
            .iter()
            .map(|t| (t.role, t.content.as_str()))
            .chain(std::iter::once((Role::User, r.user.as_str())))
        {
            // Anthropic requires alternating roles. Preserve consecutive turns as
            // ordered text blocks instead of rejecting otherwise valid chat input.
            if let Some(last) = messages.last_mut().filter(|m| m["role"] == json!(role)) {
                if let Some(previous) = last["content"].as_str() {
                    last["content"] = json!([{"type":"text","text":previous}]);
                }
                if let Some(blocks) = last["content"].as_array_mut() {
                    blocks.push(json!({"type":"text","text":content}));
                }
            } else {
                messages.push(json!({"role":role,"content":content}));
            }
        }
        let mut b = json!({"model":self.0.cfg.model,"max_tokens":r.max_tokens,"messages":messages});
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
            text: answer_text(&text, v["stop_reason"].as_str())?,
            model: v["model"].as_str().unwrap_or(&self.0.cfg.model).into(),
        })
    }
    fn list_models(&self) -> Result<Vec<ModelInfo>, AiError> {
        models(&self.0.send("/v1/models", None)?, "display_name")
    }
}
