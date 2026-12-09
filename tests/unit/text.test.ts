import { describe, expect, it } from "vitest";
import { segmentSentences } from "@/lib/text/segment";
import { wordDiff, differsOnlyByCase, normalizeAnswer } from "@/lib/text/diff";
import { countWords } from "@/lib/text/words";

describe("segmentSentences", () => {
  it("splits sentences", () => expect(segmentSentences("I go to school. She is happy! Are you ok?")).toEqual(["I go to school.", "She is happy!", "Are you ok?"]));
  it("keeps abbreviations", () => expect(segmentSentences("I met Mr. Budi today. He was kind.")).toEqual(["I met Mr. Budi today.", "He was kind."]));
  it("splits on newlines", () => expect(segmentSentences("first line\nsecond line")).toEqual(["first line", "second line"]));
  it("empty", () => expect(segmentSentences("   ")).toEqual([]));
});

describe("wordDiff", () => {
  it("marks minimal edits", () => {
    expect(wordDiff("I go yesterday", "I went yesterday")).toEqual([
      { type: "same", text: "I " }, { type: "del", text: "go" }, { type: "ins", text: "went" }, { type: "same", text: " yesterday" }]);
  });
  it("identity", () => expect(wordDiff("a b", "a b")).toEqual([{ type: "same", text: "a b" }]));
  it("HTML stays text", () => expect(wordDiff("<b>x</b>", "<i>y</i>").map((p) => p.text).join("")).toContain("<b>x</b>"));
});

describe("helpers", () => {
  it("case-only", () => { expect(differsOnlyByCase("i am", "I am")).toBe(true); expect(differsOnlyByCase("a", "b")).toBe(false); });
  it("normalize", () => expect(normalizeAnswer("  Went.  ")).toBe("went"));
  it("countWords matches DB rule", () => { expect(countWords("  I eat  rice ")).toBe(3); expect(countWords("")).toBe(0); });
});
