import { describe, expect, it } from "vitest";
import { toProviderSchema } from "@/lib/ai/client";
import { EvaluationResultSchema } from "@/lib/ai/schemas/evaluation";
import { HintSchema, TutorReplySchema } from "@/lib/ai/schemas/tasks";

type Node = Record<string, unknown>;
function keywords(n: unknown, acc: Set<string> = new Set()): Set<string> {
  if (Array.isArray(n)) n.forEach((x) => keywords(x, acc));
  else if (n && typeof n === "object") for (const [k, v] of Object.entries(n as Node)) {
    if (k === "properties") Object.values(v as Node).forEach((x) => keywords(x, acc)); else { acc.add(k); keywords(v, acc); }
  }
  return acc;
}

describe("provider schema (real Gemini rejected the full schema: 'too many states', 2026-12-10)", () => {
  for (const [name, s] of [["evaluation", EvaluationResultSchema], ["hint", HintSchema], ["tutor", TutorReplySchema]] as const) {
    it(`${name}: no length/count/range/pattern keywords, but structure, enums and required are kept`, () => {
      const js = toProviderSchema(s);
      const k = keywords(js);
      for (const banned of ["maxLength", "minLength", "maxItems", "minItems", "minimum", "maximum", "pattern", "format", "$schema"]) expect(k.has(banned), banned).toBe(false);
      expect(k.has("required")).toBe(true);
      expect(k.has("type")).toBe(true);
    });
  }
  it("property names that look like keywords survive (rule.pattern) and enums stay", () => {
    const s = JSON.stringify(toProviderSchema(EvaluationResultSchema));
    expect(s).toContain('"pattern":{"type":"string"}');
    expect(s).toContain('"has_errors"');
  });
});
