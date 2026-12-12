import { Box, Text } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";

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
  const isDesktop = useMediaQuery("(min-width: 768px)", true);
  const colors = variantStyles[variant];
  const clampedProgress =
    typeof progress === "number"
      ? Math.max(0, Math.min(100, progress))
      : undefined;

  return (
    <Box
      style={{
        backgroundColor: colors.backgroundColor,
        borderRadius: "var(--ocos-radius-card)",
        padding: isDesktop ? "20px 22px" : "16px 18px",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
      }}
    >
      <Text
        style={{
          fontSize: "14px",
          fontWeight: 500,
          color: colors.labelColor,
          lineHeight: 1.4,
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          fontFamily: "var(--mantine-font-family-headings)",
          fontSize: isDesktop ? "34px" : "26px",
          fontWeight: 900,
          lineHeight: 1.2,
          color: colors.valueColor,
        }}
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
