//! Tool-only ADR 0005 blocks. Fixed schemas, validated sizes, finite numeric data.
use serde::{Deserialize, Serialize};
use serde_json::Value;
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Series {
    pub name: String,
    pub values: Vec<u64>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Stat {
    pub label: String,
    pub value: u64,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum ToolBlock {
    Chart {
        kind: String,
        title: String,
        labels: Vec<String>,
        series: Vec<Series>,
        data_ref: String,
    },
    Stats {
        items: Vec<Stat>,
        data_ref: String,
    },
}
impl ToolBlock {
    pub fn valid(&self) -> bool {
        let text = |s: &str| !s.is_empty() && s.chars().count() <= 2000;
        match self {
            Self::Chart {
                kind,
                title,
                labels,
                series,
                data_ref,
            } => {
                matches!(kind.as_str(), "bar" | "line" | "pie")
                    && text(title)
                    && text(data_ref)
                    && (1..=50).contains(&labels.len())
                    && labels.iter().all(|s| text(s))
                    && (1..=6).contains(&series.len())
                    && series
                        .iter()
                        .all(|s| text(&s.name) && s.values.len() == labels.len())
            }
            Self::Stats { items, data_ref } => {
                text(data_ref)
                    && (1..=8).contains(&items.len())
                    && items.iter().all(|s| text(&s.label))
            }
        }
    }
}
pub fn stats_blocks(result: &Value) -> Vec<ToolBlock> {
    let weeks = result["per_week"].as_array().cloned().unwrap_or_default();
    let counts = result["by_status"].as_object().cloned().unwrap_or_default();
    let blocks = vec![
        ToolBlock::Chart {
            kind: "bar".into(),
            title: "Applications per week".into(),
            labels: weeks
                .iter()
                .map(|w| w["week"].as_str().unwrap_or("").into())
                .collect(),
            series: vec![Series {
                name: "Applications".into(),
                values: weeks
                    .iter()
                    .map(|w| w["count"].as_u64().unwrap_or(0))
                    .collect(),
            }],
            data_ref: "application_stats.per_week".into(),
        },
        ToolBlock::Stats {
            items: counts
                .into_iter()
                .map(|(label, v)| Stat {
                    label,
                    value: v.as_u64().unwrap_or(0),
                })
                .collect(),
            data_ref: "application_stats.by_status".into(),
        },
    ];
    blocks.into_iter().filter(ToolBlock::valid).collect()
}
