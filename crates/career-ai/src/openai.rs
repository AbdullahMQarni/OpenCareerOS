use crate::{
    http::{answer_text, models, parse_error, Http},
    *,
};
use serde_json::{json, Value};
pub(crate) struct Client(pub Http);
impl LlmClient for Client {
    fn complete_with_tools(
        &self,
        turns: &[TurnMsg],
        tools: &[ToolSpec],
        opts: &ToolOptions,
    ) -> Result<ToolTurn, AiError> {
        self.tools_request(turns, tools, opts, false)
    }
    fn supports_tools(&self) -> Result<bool, AiError> {
        self.probe_tools()
    }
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
        let choice = &v["choices"][0];
        let raw = match &choice["message"]["content"] {
            Value::String(s) => s.clone(),
            // Some servers return content parts: [{"type":"text","text":"…"}].
            Value::Array(parts) => parts.iter().filter_map(|p| p["text"].as_str()).collect(),
            Value::Null => String::new(),
            _ => return Err(parse_error()),
        };
        Ok(ChatResponse {
            text: answer_text(&raw, choice["finish_reason"].as_str())?,
            model: v["model"].as_str().unwrap_or(&self.0.cfg.model).into(),
        })
    }
    fn list_models(&self) -> Result<Vec<ModelInfo>, AiError> {
        models(&self.0.send("/models", None)?, "id")
    }
}

impl Client {
    fn tools_request(
        &self,
        turns: &[TurnMsg],
        tools: &[ToolSpec],
        opts: &ToolOptions,
        probe: bool,
    ) -> Result<ToolTurn, AiError> {
        let messages:Vec<Value>=turns.iter().map(|turn|match turn {
            TurnMsg::System{text}=>json!({"role":"system","content":text}),
            TurnMsg::User{text}=>json!({"role":"user","content":text}),
            TurnMsg::Tool{call_id,text}=>json!({"role":"tool","tool_call_id":call_id,"content":text}),
            TurnMsg::Assistant{content,..}=>{
                let text:String=content.iter().filter_map(|b|if let ToolContent::Text{text}=b{Some(text.as_str())}else{None}).collect();
                let calls:Vec<Value>=content.iter().filter_map(|b|if let ToolContent::Call(c)=b{Some(json!({"id":c.call_id,"type":"function","function":{"name":c.name,"arguments":c.arguments.to_string()}}))}else{None}).collect();
                let mut msg=json!({"role":"assistant","content":if text.is_empty(){Value::Null}else{json!(text)}});
                if !calls.is_empty(){msg["tool_calls"]=json!(calls);} msg
            }
        }).collect();
        let specs:Vec<Value>=tools.iter().map(|t|json!({"type":"function","function":{"name":t.name,"description":t.description,"parameters":t.input_schema}})).collect();
        let mut body = json!({"model":self.0.cfg.model,"messages":messages,"tools":specs,"max_tokens":opts.max_tokens});
        if probe {
            body["tool_choice"] = json!({"type":"function","function":{"name":"capability_check"}});
        }
        let v = self
            .0
            .send_with_timeout("/chat/completions", Some(body), opts.timeout)
            .map_err(|e| match e {
                AiError::Http {
                    status: 400 | 422 | 501,
                    ..
                } => AiError::Unsupported,
                other => other,
            })?;
        let choice = &v["choices"][0];
        let msg = &choice["message"];
        let mut content = vec![];
        match &msg["content"] {
            Value::String(text) if !text.trim().is_empty() => {
                if let Ok(text) = answer_text(text, None) {
                    content.push(ToolContent::Text { text });
                }
            }
            Value::Array(parts) => {
                for part in parts {
                    if let Some(text) = part["text"].as_str() {
                        if let Ok(text) = answer_text(text, None) {
                            content.push(ToolContent::Text { text });
                        }
                    }
                }
            }
            Value::String(_) | Value::Null => {}
            _ => return Err(parse_error()),
        }
        let mut ids = std::collections::HashSet::new();
        if let Some(calls) = msg.get("tool_calls").filter(|v| !v.is_null()) {
            for call in calls.as_array().ok_or_else(parse_error)? {
                let name = call["function"]["name"].as_str().ok_or_else(parse_error)?;
                if !tools.iter().any(|t| t.name == name) {
                    return Err(AiError::Parse("Provider returned an unknown tool".into()));
                }
                let id = call["id"]
                    .as_str()
                    .filter(|id| !id.is_empty() && id.len() <= 200)
                    .ok_or_else(parse_error)?;
                if !ids.insert(id) {
                    return Err(parse_error());
                }
                let args = &call["function"]["arguments"];
                let arguments = if let Some(s) = args.as_str() {
                    // Preserve invalid argument text as a JSON string. The registry
                    // rejects it as a structured validation result without executing it.
                    serde_json::from_str(s).unwrap_or_else(|_| Value::String(s.to_owned()))
                } else {
                    args.clone()
                };
                content.push(ToolContent::Call(ToolCall {
                    call_id: id.into(),
                    name: name.into(),
                    arguments,
                }));
            }
        }
        if content.is_empty() {
            return Err(AiError::Parse("The model returned an empty answer".into()));
        }
        // OpenAI content precedes tool_calls; no additional opaque continuation is needed.
        Ok(ToolTurn {
            content,
            finish_reason: choice["finish_reason"].as_str().map(str::to_owned),
            usage: TokenUsage {
                input_tokens: v["usage"]["prompt_tokens"].as_u64(),
                output_tokens: v["usage"]["completion_tokens"].as_u64(),
            },
            continuation: None,
        })
    }
    fn probe_tools(&self) -> Result<bool, AiError> {
        use std::sync::{Mutex, OnceLock};
        static CACHE: OnceLock<Mutex<std::collections::HashMap<String, bool>>> = OnceLock::new();
        let key = format!(
            "{}|{}|{}",
            self.0.cfg.provider.as_str(),
            self.0.base,
            self.0.cfg.model
        );
        let cache = CACHE.get_or_init(Default::default);
        if let Some(result) = cache
            .lock()
            .map_err(|_| AiError::Config("Capability cache unavailable".into()))?
            .get(&key)
        {
            return Ok(*result);
        }
        let result = match self.tools_request(
            &[TurnMsg::User {
                text: "Call capability_check with {}. No user data is included.".into(),
            }],
            &[ToolSpec {
                name: "capability_check".into(),
                description: "Check tool support".into(),
                input_schema: json!({"type":"object","properties":{},"additionalProperties":false}),
            }],
            &ToolOptions { max_tokens: 512, ..Default::default() },
            true,
        ) {
            Ok(turn) => turn.content.iter().any(|c|matches!(c, ToolContent::Call(call) if call.name == "capability_check" && call.arguments.is_object())),
            Err(AiError::Unsupported) => false,
            Err(e) => return Err(e),
        };
        cache
            .lock()
            .map_err(|_| AiError::Config("Capability cache unavailable".into()))?
            .insert(key, result);
        Ok(result)
    }
}
