import { describe, expect, test } from "vitest";
import type { Application } from "../api";
import {
  APPLICATION_STATUS_ORDER,
  countActiveApplications,
  groupApplicationsByStatus,
  isNextActionOverdue,
} from "./applicationsHelpers";

function app(
  partial: Pick<Application, "id" | "status"> & Partial<Application>,
): Application {
  return {
    company: "Co",
    role: null,
    url: null,
    applied_on: null,
    next_action: null,
    next_action_on: null,
    notes: null,
    cv_version_id: null,
    cv_snapshot_json: null,
    created_at: "",
    updated_at: "2026-01-01",
    deleted_at: null,
    ...partial,
  };
}

describe("groupApplicationsByStatus", () => {
  test("places each application in its status bucket", () => {
    const items = [
      app({ id: "a", status: "applied" }),
      app({ id: "b", status: "saved" }),
      app({ id: "c", status: "applied" }),
    ];
    const groups = groupApplicationsByStatus(items);
    expect(groups.saved.map((x) => x.id)).toEqual(["b"]);
    expect(groups.applied.map((x) => x.id)).toEqual(["a", "c"]);
    for (const status of APPLICATION_STATUS_ORDER) {
      expect(groups[status]).toBeDefined();
    }
  });
});

describe("countActiveApplications", () => {
  test("counts applied and interview only", () => {
    const items = [
      app({ id: "1", status: "applied" }),
      app({ id: "2", status: "interview" }),
      app({ id: "3", status: "offer" }),
      app({ id: "4", status: "saved" }),
    ];
    expect(countActiveApplications(items)).toBe(2);
  });
});

describe("isNextActionOverdue", () => {
  test("detects past due dates", () => {
    expect(isNextActionOverdue("2026-01-01", "2026-01-02")).toBe(true);
    expect(isNextActionOverdue("2026-01-02", "2026-01-02")).toBe(false);
    expect(isNextActionOverdue(null, "2026-01-02")).toBe(false);
  });
});
