import type { ReactNode } from "react";

export type TagVariant = "neutral" | "positive" | "attention";

export interface TagProps {
  variant?: TagVariant;
  children: ReactNode;
}

const variantStyles: Record<
  TagVariant,
  { backgroundColor: string; color: string }
> = {
  neutral: {
    backgroundColor: "var(--ocos-cream)",
    color: "var(--ocos-text)",
  },
  positive: {
    backgroundColor: "var(--ocos-sage-tint)",
    color: "var(--ocos-sage-tint-text)",
  },
  attention: {
    backgroundColor: "var(--ocos-coral-tint)",
    color: "var(--ocos-coral-tint-text)",
  },
};

export function Tag({ variant = "neutral", children }: TagProps) {
  const colors = variantStyles[variant];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "4px 10px",
        borderRadius: "var(--ocos-radius-pill)",
        fontSize: "12px",
        fontWeight: 500,
        lineHeight: 1.4,
        backgroundColor: colors.backgroundColor,
        color: colors.color,
      }}
    >
      {children}
    </span>
  );
}
