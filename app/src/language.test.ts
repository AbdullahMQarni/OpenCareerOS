import { expect, test } from "vitest";
import { languageDirection } from "./language";

test("Arabic locales use RTL; English and unsupported locales use LTR", () => {
  expect(languageDirection("ar")).toBe("rtl");
  expect(languageDirection("ar-SA")).toBe("rtl");
  expect(languageDirection("AR_eg")).toBe("rtl");
  expect(languageDirection("en-US")).toBe("ltr");
  expect(languageDirection("fr")).toBe("ltr");
});
