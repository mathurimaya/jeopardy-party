import { describe, expect, it } from "vitest";
// Imported through the "@/*" path alias to prove the alias works in tests.
import { APP_NAME, pageTitle } from "@/lib/brand";

describe("brand", () => {
  it("uses the Eureka! name", () => {
    expect(APP_NAME).toBe("Eureka!");
  });

  it("builds page titles", () => {
    expect(pageTitle()).toBe("Eureka!");
    expect(pageTitle("My Games")).toBe("My Games · Eureka!");
  });
});
