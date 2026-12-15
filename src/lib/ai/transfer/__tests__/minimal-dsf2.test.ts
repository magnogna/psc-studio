import { describe, expect, it } from "vitest";
import { parseDsf2 } from "@/lib/dsf2/container";
import { sampleDsf2 } from "@/test/dsf2-fixture";

describe("minimal DSF2 check", () => {
  it("parseDsf2 works with sampleDsf2", () => {
    const raw = sampleDsf2();
    const f = parseDsf2(raw);
    expect(f.sections.length).toBeGreaterThan(0);
    expect(f.sections.map((s) => s.rootTag)).toContain("CollectionLavorazioni");
  });
});
