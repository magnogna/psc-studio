import { describe, expect, it } from "vitest";
import { parseSectionXml } from "@/lib/dsf2/xml";
import { sampleXml } from "@/test/dsf2-fixture";

describe("parseSectionXml check", () => {
  it("parses each sampleXml string", () => {
    for (const xml of sampleXml) {
      const el = parseSectionXml(xml);
      expect(el).toBeDefined();
    }
  });
});
