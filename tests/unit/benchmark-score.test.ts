import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { scoreCase, emptySummary, addCase, type Case } from "../benchmark/score";
import { segmentSentences } from "@/lib/text/segment";

const golden = JSON.parse(readFileSync(path.join(import.meta.dirname, "../benchmark/golden-set.json"), "utf8")) as { cases: Case[] };
const issue = { kind: "grammar_error", confidence: "high" };

describe("benchmark scoring (B-3)", () => {
  it("golden set: unique ids and one expectation per segmented sentence", () => {
    expect(new Set(golden.cases.map((c) => c.id)).size).toBe(golden.cases.length);
    for (const c of golden.cases) expect(segmentSentences(c.en_text).length, c.id).toBe(c.expect.length);
  });
  it("fixed needs every word group; detection alone is not a fix", () => {
    const c: Case = { id: "x", level: "A2", id_text: "", en_text: "Yesterday I go to the market.", expect: [{ status: "error", fix: [["went"]] }] };
    expect(scoreCase(c, { meaning: { preserved: "yes" }, sentences: [{ status: "has_errors", corrected: "Yesterday I went to the market.", issues: [issue] }] }).sentences[0]).toMatchObject({ detected: true, fixed: true });
    expect(scoreCase(c, { meaning: { preserved: "yes" }, sentences: [{ status: "has_errors", corrected: "Yesterday I going to the market.", issues: [issue] }] }).sentences[0]).toMatchObject({ detected: true, fixed: false });
    expect(scoreCase(c, { meaning: { preserved: "yes" }, sentences: [{ status: "correct", corrected: "Yesterday I go to the market.", issues: [] }] }).sentences[0]).toMatchObject({ detected: false });
  });
  it("word match is whole-word: 'went' does not match 'wentworth'", () => {
    const c: Case = { id: "x", level: "A2", id_text: "", en_text: "a.", expect: [{ status: "error", fix: [["went"]] }] };
    expect(scoreCase(c, { meaning: { preserved: "yes" }, sentences: [{ status: "has_errors", corrected: "Wentworth.", issues: [issue] }] }).sentences[0].fixed).toBe(false);
  });
  it("naturalness or low-confidence notes are not false alarms; real issues are", () => {
    const c: Case = { id: "x", level: "A2", id_text: "", en_text: "a.", expect: [{ status: "correct" }] };
    const s = (issues: { kind: string; confidence: string }[], status = "suggestion_only") => scoreCase(c, { meaning: { preserved: "yes" }, sentences: [{ status, corrected: "a.", issues }] }).sentences[0].falsePositive;
    expect(s([{ kind: "naturalness", confidence: "high" }])).toBe(false);
    expect(s([{ kind: "grammar_error", confidence: "low" }])).toBe(false);
    expect(s([issue], "has_errors")).toBe(true);
  });
  it("summary counts failures separately from quality", () => {
    const m = emptySummary("m");
    addCase(m, null, "INVALID_OUTPUT", 1000, 10);
    addCase(m, { sentences: [{ kind: "error", detected: true, fixed: true, falsePositive: false }], meaningExpected: true, meaningFlagged: true }, null, 2000, 20);
    expect(m).toMatchObject({ cases: 2, valid: 1, failures: { INVALID_OUTPUT: 1 }, errorSentences: 1, fixed: 1, mismatchFlagged: 1 });
  });
});
