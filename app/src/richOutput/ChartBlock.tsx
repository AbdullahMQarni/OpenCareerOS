import { Box, Button, Group, Stack, Table, Text } from "@mantine/core";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  buildLinearScale,
  CHART_PALETTE,
  computeTicks,
  describeArc,
  LINE_DASH_PATTERNS,
  pieSliceAngles,
  sanitizeChartValue,
} from "./chartMath";
import type { ChartBlock as ChartBlockData } from "./schema";

interface ChartBlockProps {
  block: ChartBlockData;
  showModelBadge: boolean;
}

export function ChartBlock({ block, showModelBadge }: ChartBlockProps) {
  const { t } = useTranslation();
  const [showData, setShowData] = useState(false);
  const ariaLabel = t("assistantPage.rich.chartAria", {
    title: block.title ?? block.kind,
    count: block.labels.length,
  });

  return (
    <Stack gap="xs">
      {block.title && (
        <Text fw={600} size="sm" dir="auto">
          {block.title}
        </Text>
      )}
      {showModelBadge && (
        <Text size="xs" c="var(--ocos-text-muted)">
          {t("assistantPage.rich.modelNumbersNote")}
        </Text>
      )}
      <Box w="100%" style={{ maxWidth: "100%" }}>
        <svg
          role="img"
          aria-label={ariaLabel}
          width="100%"
          viewBox="0 0 400 220"
          preserveAspectRatio="xMidYMid meet"
          style={{ display: "block" }}
        >
          {block.kind === "pie" ? (
            <PieSvg block={block} />
          ) : block.kind === "bar" ? (
            <BarSvg block={block} />
          ) : (
            <LineSvg block={block} />
          )}
        </svg>
      </Box>
      <Legend block={block} />
      <Button
        type="button"
        variant="subtle"
        size="compact-xs"
        onClick={() => setShowData((v) => !v)}
      >
        {showData
          ? t("assistantPage.rich.hideData")
          : t("assistantPage.rich.showData")}
      </Button>
      {showData && <ChartDataTable block={block} />}
    </Stack>
  );
}

function Legend({ block }: { block: ChartBlockData }) {
  const series =
    block.kind === "pie"
      ? block.series[0]
        ? [block.series[0]]
        : []
      : block.series;
  return (
    <Group gap="sm" wrap="wrap">
      {series.map((s, idx) => (
        <Group key={s.name} gap={6}>
          <Box
            w={12}
            h={12}
            style={{
              borderRadius: 2,
              backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length],
              border:
                block.kind === "line" ? "2px solid var(--ocos-ink)" : undefined,
            }}
          />
          <Text size="xs" dir="auto">
            {s.name}
            {block.unit ? ` (${block.unit})` : ""}
          </Text>
        </Group>
      ))}
    </Group>
  );
}

function ChartDataTable({ block }: { block: ChartBlockData }) {
  return (
    <Box style={{ overflowX: "auto" }}>
      <Table striped fz="sm" withTableBorder>
        <Table.Thead>
          <Table.Tr>
            <Table.Th dir="auto">
              {block.kind === "pie" ? "Label" : "Label"}
            </Table.Th>
            {block.series.map((s) => (
              <Table.Th key={s.name} dir="auto" ta="end">
                {s.name}
              </Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {block.labels.map((label, li) => (
            <Table.Tr key={label}>
              <Table.Td dir="auto">{label}</Table.Td>
              {block.series.map((s) => (
                <Table.Td key={s.name} dir="auto" ta="end">
                  {formatChartNumber(s.values[li] ?? Number.NaN)}
                </Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function formatChartNumber(v: number): string {
  const n = sanitizeChartValue(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function BarSvg({ block }: { block: ChartBlockData }) {
  const padding = { top: 16, right: 12, bottom: 36, left: 40 };
  const width = 400;
  const height = 220;
  const innerW = width - padding.left - padding.right;
  const allValues = block.series.flatMap((s) => s.values);
  const scale = buildLinearScale(allValues, { includeZero: true });
  const ticks = computeTicks(scale.min, scale.max);
  const groupCount = block.labels.length;
  const seriesCount = block.series.length;
  const groupW = innerW / Math.max(groupCount, 1);
  const barW = (groupW * 0.7) / Math.max(seriesCount, 1);

  return (
    <g>
      {ticks.map((tick) => {
        const y = scale.toY(tick, height, padding.top);
        return (
          <g key={tick}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={y}
              y2={y}
              stroke="var(--ocos-sand)"
              strokeWidth={1}
            />
            <text
              x={padding.left - 6}
              y={y + 4}
              textAnchor="end"
              fontSize={10}
              fill="var(--ocos-text-muted)"
            >
              {formatChartNumber(tick)}
            </text>
          </g>
        );
      })}
      {block.labels.map((label, gi) => {
        const groupX = padding.left + gi * groupW + groupW * 0.15;
        return (
          <g key={label}>
            {block.series.map((s, si) => {
              const v = sanitizeChartValue(s.values[gi] ?? Number.NaN);
              const barH = Math.max(
                0,
                scale.toY(scale.min, height, padding.top) -
                  scale.toY(v, height, padding.top),
              );
              const x = groupX + si * barW;
              const y = scale.toY(v, height, padding.top);
              return (
                <rect
                  key={s.name}
                  x={x}
                  y={y}
                  width={barW - 2}
                  height={barH}
                  fill={CHART_PALETTE[si % CHART_PALETTE.length]}
                  stroke="var(--ocos-ink)"
                  strokeWidth={0.5}
                />
              );
            })}
            <text
              x={groupX + (barW * seriesCount) / 2}
              y={height - padding.bottom + 14}
              textAnchor="middle"
              fontSize={10}
              fill="var(--ocos-text)"
            >
              {label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function LineSvg({ block }: { block: ChartBlockData }) {
  const padding = { top: 16, right: 12, bottom: 36, left: 40 };
  const width = 400;
  const height = 220;
  const innerW = width - padding.left - padding.right;
  const allValues = block.series.flatMap((s) => s.values);
  const scale = buildLinearScale(allValues, { includeZero: true });
  const ticks = computeTicks(scale.min, scale.max);
  const stepX = innerW / Math.max(block.labels.length - 1, 1);

  return (
    <g>
      {ticks.map((tick) => {
        const y = scale.toY(tick, height, padding.top);
        return (
          <g key={tick}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={y}
              y2={y}
              stroke="var(--ocos-sand)"
              strokeWidth={1}
            />
            <text
              x={padding.left - 6}
              y={y + 4}
              textAnchor="end"
              fontSize={10}
              fill="var(--ocos-text-muted)"
            >
              {formatChartNumber(tick)}
            </text>
          </g>
        );
      })}
      {block.series.map((s, si) => {
        const points = block.labels.map((_, li) => {
          const x = padding.left + li * stepX;
          const y = scale.toY(
            sanitizeChartValue(s.values[li] ?? Number.NaN),
            height,
            padding.top,
          );
          return { x, y };
        });
        const d = points
          .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
          .join(" ");
        return (
          <g key={s.name}>
            <path
              d={d}
              fill="none"
              stroke={CHART_PALETTE[si % CHART_PALETTE.length]}
              strokeWidth={2}
              strokeDasharray={
                LINE_DASH_PATTERNS[si % LINE_DASH_PATTERNS.length]
              }
            />
            {points.map((p, pi) => (
              <circle
                key={`${s.name}-${block.labels[pi] ?? pi}`}
                cx={p.x}
                cy={p.y}
                r={4}
                fill="var(--ocos-paper)"
                stroke={CHART_PALETTE[si % CHART_PALETTE.length]}
                strokeWidth={2}
              />
            ))}
          </g>
        );
      })}
      {block.labels.map((label, li) => (
        <text
          key={label}
          x={padding.left + li * stepX}
          y={height - padding.bottom + 14}
          textAnchor="middle"
          fontSize={10}
          fill="var(--ocos-text)"
        >
          {label}
        </text>
      ))}
    </g>
  );
}

function PieSvg({ block }: { block: ChartBlockData }) {
  const series = block.series[0];
  if (!series) return null;
  const cx = 200;
  const cy = 100;
  const r = 72;
  const angles = pieSliceAngles(series.values);

  return (
    <g>
      {block.labels.map((label, i) => {
        const slice = angles[i] ?? { start: 0, end: 0 };
        const { start, end } = slice;
        const mid = (start + end) / 2;
        const lx = cx + (r + 18) * Math.cos(mid);
        const ly = cy + (r + 18) * Math.sin(mid);
        const val = sanitizeChartValue(series.values[i] ?? Number.NaN);
        return (
          <g key={label}>
            <path
              d={describeArc(cx, cy, r, start, end)}
              fill={CHART_PALETTE[i % CHART_PALETTE.length]}
              stroke="var(--ocos-paper)"
              strokeWidth={1}
            />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              fontSize={9}
              fill="var(--ocos-text)"
            >
              {`${label}: ${formatChartNumber(val)}`}
            </text>
          </g>
        );
      })}
    </g>
  );
}
