import { useMediaQuery } from "@mantine/hooks";

/** Breakpoint pixel mins — keep in sync with theme.css media queries. */
export const BREAKPOINT_MIN = {
  medium: 768,
  wide: 1100,
  ultra: 1600,
} as const;

export type Breakpoint = "compact" | "medium" | "wide" | "ultra";

const BREAKPOINT_RANK: Record<Breakpoint, number> = {
  compact: 0,
  medium: 1,
  wide: 2,
  ultra: 3,
};

export function breakpointFromWidth(width: number): Breakpoint {
  if (width >= BREAKPOINT_MIN.ultra) return "ultra";
  if (width >= BREAKPOINT_MIN.wide) return "wide";
  if (width >= BREAKPOINT_MIN.medium) return "medium";
  return "compact";
}

export function isBreakpointAtLeast(
  current: Breakpoint,
  minimum: Breakpoint,
): boolean {
  return BREAKPOINT_RANK[current] >= BREAKPOINT_RANK[minimum];
}

export function useBreakpoint(): Breakpoint {
  const isUltra = useMediaQuery(
    `(min-width: ${BREAKPOINT_MIN.ultra}px)`,
    false,
  );
  const isWide = useMediaQuery(`(min-width: ${BREAKPOINT_MIN.wide}px)`, false);
  const isMedium = useMediaQuery(
    `(min-width: ${BREAKPOINT_MIN.medium}px)`,
    true,
  );

  if (isUltra) return "ultra";
  if (isWide) return "wide";
  if (isMedium) return "medium";
  return "compact";
}
