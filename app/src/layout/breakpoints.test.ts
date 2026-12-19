import { expect, test } from "vitest";
import { BREAKPOINT_MIN, breakpointFromWidth } from "./breakpoints";

test("breakpoint boundaries match design tokens", () => {
  expect(BREAKPOINT_MIN.medium).toBe(768);
  expect(BREAKPOINT_MIN.wide).toBe(1100);
  expect(BREAKPOINT_MIN.ultra).toBe(1600);

  expect(breakpointFromWidth(767)).toBe("compact");
  expect(breakpointFromWidth(768)).toBe("medium");
  expect(breakpointFromWidth(1099)).toBe("medium");
  expect(breakpointFromWidth(1100)).toBe("wide");
  expect(breakpointFromWidth(1599)).toBe("wide");
  expect(breakpointFromWidth(1600)).toBe("ultra");
});
