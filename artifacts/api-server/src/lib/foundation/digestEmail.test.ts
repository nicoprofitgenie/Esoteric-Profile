import { describe, expect, it } from "vitest";

import {
  renderDigestSubject,
  renderDigestText,
  renderDigestHtml,
} from "./digestEmail";
import type {
  FoundationFailureDigest,
  DigestItem,
} from "./digest";

const NOW = new Date("2026-04-26T12:00:00.000Z");
const SINCE = new Date("2026-04-25T12:00:00.000Z");

function gateFailureItem(): DigestItem {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    clerkUserId: "user_alex",
    chartHash: "abcdef0123456789",
    status: "error",
    passed: false,
    retried: true,
    attemptCount: 2,
    wordCount: 4321,
    model: "claude-sonnet-4-5",
    error: "Foundation quality gate failed after retry",
    reasons: [
      "Reading is 4321 words; PRD requires at least 5000",
      "Sections without any specific placement / number / gate citation: practiceSet",
    ],
    advisories: [
      "Section forwardCalendar is 280 words; target is ~550 (±35%).",
    ],
    forbiddenHits: [
      {
        phrase: "you are special",
        sectionKey: "bigThree",
        snippet: "…remember that you are special and the cosmos…",
      },
    ],
    uncitedSectionKeys: ["practiceSet"],
    missingSectionKeys: [],
    updatedAt: new Date("2026-04-26T08:30:00.000Z"),
  };
}

function nonGateFailureItem(): DigestItem {
  return {
    id: "22222222-2222-2222-2222-222222222222",
    clerkUserId: "user_iris",
    chartHash: "0123456789abcdefXYZ",
    status: "error",
    passed: null,
    retried: false,
    attemptCount: 0,
    wordCount: 0,
    model: null,
    error: "Anthropic 529 — overloaded",
    reasons: [],
    advisories: [],
    forbiddenHits: [],
    uncitedSectionKeys: [],
    missingSectionKeys: [],
    updatedAt: new Date("2026-04-26T05:12:00.000Z"),
  };
}

function digestWith(items: DigestItem[]): FoundationFailureDigest {
  let gate = 0;
  let nonGate = 0;
  let forbidden = 0;
  let advisories = 0;
  for (const it of items) {
    if (it.passed === false) gate += 1;
    if (it.passed === null) nonGate += 1;
    forbidden += it.forbiddenHits.length;
    advisories += it.advisories.length;
  }
  return {
    window: { since: SINCE, until: NOW },
    items,
    totals: {
      failures: items.length,
      gateFailures: gate,
      nonGateFailures: nonGate,
      forbiddenHits: forbidden,
      advisories,
    },
  };
}

describe("renderDigestSubject", () => {
  it("uses the all-clear subject when there are no failures", () => {
    const subject = renderDigestSubject(digestWith([]));
    expect(subject).toContain("no failures");
    // ISO yyyy-mm-dd of the window's `until`.
    expect(subject).toContain("2026-04-26");
  });

  it("breaks the count into gate / non-gate buckets", () => {
    const subject = renderDigestSubject(
      digestWith([gateFailureItem(), nonGateFailureItem()]),
    );
    expect(subject).toContain("2 failures");
    expect(subject).toContain("1 gate");
    expect(subject).toContain("1 non-gate");
  });

  it("singularises 'failure' for one item", () => {
    const subject = renderDigestSubject(digestWith([gateFailureItem()]));
    expect(subject).toContain("1 failure ");
    expect(subject).not.toContain("1 failures");
  });
});

describe("renderDigestText", () => {
  it("renders all triage fields for a gate failure", () => {
    const text = renderDigestText(digestWith([gateFailureItem()]));
    expect(text).toContain("FAILED audit");
    expect(text).toContain("retried=true");
    expect(text).toContain("attempts=2");
    expect(text).toContain("words=4321");
    expect(text).toContain("model=claude-sonnet-4-5");
    expect(text).toContain("Foundation quality gate failed after retry");
    expect(text).toContain(
      "Reading is 4321 words; PRD requires at least 5000",
    );
    expect(text).toContain("Section forwardCalendar is 280 words");
    expect(text).toContain("you are special");
    expect(text).toContain("[bigThree]");
    expect(text).toContain("uncited sections: practiceSet");
  });

  it("labels non-gate failures distinctly and shows their error", () => {
    const text = renderDigestText(digestWith([nonGateFailureItem()]));
    expect(text).toContain("non-gate failure (no audit)");
    expect(text).toContain("Anthropic 529 — overloaded");
    expect(text).toContain("model=n/a");
  });

  it("emits an explicit 'no failures' line when the window is empty", () => {
    const text = renderDigestText(digestWith([]));
    expect(text).toContain("No failed-after-retry generations");
  });
});

describe("renderDigestHtml", () => {
  it("escapes HTML-dangerous content from forbidden snippets and errors", () => {
    const item = gateFailureItem();
    item.error = "boom <script>alert(1)</script>";
    item.forbiddenHits = [
      {
        phrase: "<bad>",
        sectionKey: "bigThree",
        snippet: "before <script>x</script> after",
      },
    ];
    const html = renderDigestHtml(digestWith([item]));
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("&lt;bad&gt;");
  });

  it("includes the window in ISO form for both bounds", () => {
    const html = renderDigestHtml(digestWith([gateFailureItem()]));
    expect(html).toContain("2026-04-25T12:00:00.000Z");
    expect(html).toContain("2026-04-26T12:00:00.000Z");
  });
});
