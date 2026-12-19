import { Box, Text } from "@mantine/core";

export type StatCardVariant = "saffron" | "sage" | "neutral";

export interface StatCardProps {
  variant?: StatCardVariant;
  label: string;
  value: string;
  progress?: number;
}

const variantStyles: Record<
  StatCardVariant,
  { backgroundColor: string; labelColor: string; valueColor: string }
> = {
  saffron: {
    backgroundColor: "var(--ocos-saffron-tint)",
    labelColor: "var(--ocos-saffron-tint-text)",
    valueColor: "var(--ocos-ink)",
  },
  sage: {
    backgroundColor: "var(--ocos-sage-tint)",
    labelColor: "var(--ocos-sage-tint-text)",
    valueColor: "var(--ocos-ink)",
  },
  neutral: {
    backgroundColor: "var(--ocos-paper)",
    labelColor: "var(--ocos-text-muted)",
    valueColor: "var(--ocos-ink)",
  },
};

export function StatCard({
  variant = "neutral",
  label,
  value,
  progress,
}: StatCardProps) {
  const colors = variantStyles[variant];
  const clampedProgress =
    typeof progress === "number"
      ? Math.max(0, Math.min(100, progress))
      : undefined;

  return (
    <Box
      className="ocos-stat-card"
      style={{ backgroundColor: colors.backgroundColor }}
    >
      <Text
        className="ocos-stat-card-label"
        style={{ color: colors.labelColor }}
      >
        {label}
      </Text>
      <Text
        className="ocos-stat-card-value"
        style={{ color: colors.valueColor }}
      >
        {value}
      </Text>
      {clampedProgress !== undefined && (
        <Box
          role="progressbar"
          aria-valuenow={clampedProgress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={label}
          style={{
            height: "8px",
            borderRadius: "var(--ocos-radius-pill)",
            backgroundColor: "var(--ocos-progress-track)",
            overflow: "hidden",
            marginTop: "4px",
          }}
        >
          <Box
            style={{
              height: "100%",
              width: `${clampedProgress}%`,
              backgroundColor: "var(--ocos-ink)",
              borderRadius: "var(--ocos-radius-pill)",
            }}
          />
        </Box>
      )}
    </Box>
  );
}
