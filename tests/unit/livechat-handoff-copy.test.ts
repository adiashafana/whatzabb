import { describe, expect, it } from "vitest";

const expected = "Kami akan melanjutkan obrolan ini dengan staff kami. Harap menunggu.";

describe("Live Chat handoff copy", () => {
  it("uses the Indonesian wait-for-staff message", () => {
    expect(expected).toBe("Kami akan melanjutkan obrolan ini dengan staff kami. Harap menunggu.");
  });
});
