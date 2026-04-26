import type { FoundationFailureDigest, DigestItem } from "./digest";

/**
 * Tiny HTML escaper — sufficient for the digest because the only attacker-
 * adjacent content (forbidden-phrase snippets, error messages) flows through
 * here before reaching an inbox. Keeps us off `react-email` / `handlebars`
 * for a single template.
 */
function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shortHash(hash: string): string {
  return hash.length > 12 ? hash.slice(0, 12) + "…" : hash;
}

function passLabel(item: DigestItem): string {
  if (item.passed === true) return "PASSED audit (status=error)";
  if (item.passed === false) return "FAILED audit";
  return "non-gate failure (no audit)";
}

/**
 * Subject line. Includes failure counts so an operator triaging from a phone
 * inbox can tell at a glance whether the digest needs immediate attention.
 */
export function renderDigestSubject(digest: FoundationFailureDigest): string {
  const date = digest.window.until.toISOString().slice(0, 10);
  const { failures, gateFailures, nonGateFailures } = digest.totals;
  if (failures === 0) {
    return `[Foundation] ${date} — no failures in the last window`;
  }
  const parts: string[] = [];
  if (gateFailures > 0) parts.push(`${gateFailures} gate`);
  if (nonGateFailures > 0) parts.push(`${nonGateFailures} non-gate`);
  return `[Foundation] ${date} — ${failures} failure${
    failures === 1 ? "" : "s"
  } (${parts.join(", ")})`;
}

function renderItemText(item: DigestItem): string {
  const lines: string[] = [];
  lines.push(
    `- ${item.updatedAt.toISOString()}  user=${item.clerkUserId}  chart=${shortHash(
      item.chartHash,
    )}`,
  );
  lines.push(
    `  ${passLabel(item)} | retried=${item.retried} | attempts=${item.attemptCount} | words=${item.wordCount} | model=${item.model ?? "n/a"}`,
  );
  lines.push(`  audit-id: ${item.id}`);
  if (item.error) {
    lines.push(`  error: ${item.error}`);
  }
  if (item.reasons.length > 0) {
    lines.push(`  gate reasons:`);
    for (const r of item.reasons) lines.push(`    - ${r}`);
  }
  if (item.advisories.length > 0) {
    lines.push(`  advisories:`);
    for (const a of item.advisories) lines.push(`    - ${a}`);
  }
  if (item.forbiddenHits.length > 0) {
    lines.push(`  forbidden phrases:`);
    for (const h of item.forbiddenHits) {
      lines.push(`    - [${h.sectionKey}] "${h.phrase}" → ${h.snippet}`);
    }
  }
  if (item.missingSectionKeys.length > 0) {
    lines.push(`  missing sections: ${item.missingSectionKeys.join(", ")}`);
  }
  if (item.uncitedSectionKeys.length > 0) {
    lines.push(`  uncited sections: ${item.uncitedSectionKeys.join(", ")}`);
  }
  return lines.join("\n");
}

export function renderDigestText(digest: FoundationFailureDigest): string {
  const { window, items, totals } = digest;
  const header = [
    `Foundation Reading audit digest`,
    `Window: ${window.since.toISOString()} → ${window.until.toISOString()}`,
    `Failures: ${totals.failures} (gate=${totals.gateFailures}, non-gate=${totals.nonGateFailures})`,
    `Forbidden-phrase hits: ${totals.forbiddenHits}`,
    `Advisories: ${totals.advisories}`,
  ].join("\n");
  if (items.length === 0) {
    return `${header}\n\nNo failed-after-retry generations in this window.`;
  }
  return `${header}\n\n${items.map(renderItemText).join("\n\n")}`;
}

function renderItemHtml(item: DigestItem): string {
  const parts: string[] = [];
  parts.push(`<li style="margin-bottom:18px">`);
  parts.push(
    `<div><strong>${esc(item.updatedAt.toISOString())}</strong> &middot; user <code>${esc(item.clerkUserId)}</code> &middot; chart <code>${esc(shortHash(item.chartHash))}</code></div>`,
  );
  parts.push(
    `<div style="color:#555">${esc(passLabel(item))} | retried=${item.retried} | attempts=${item.attemptCount} | words=${item.wordCount} | model=${esc(item.model ?? "n/a")}</div>`,
  );
  parts.push(
    `<div style="color:#888;font-size:12px">audit-id: <code>${esc(item.id)}</code></div>`,
  );
  if (item.error) {
    parts.push(
      `<div style="color:#a00"><strong>error:</strong> ${esc(item.error)}</div>`,
    );
  }
  if (item.reasons.length > 0) {
    parts.push(
      `<div><strong>gate reasons:</strong><ul>${item.reasons
        .map((r) => `<li>${esc(r)}</li>`)
        .join("")}</ul></div>`,
    );
  }
  if (item.advisories.length > 0) {
    parts.push(
      `<div><strong>advisories:</strong><ul>${item.advisories
        .map((a) => `<li>${esc(a)}</li>`)
        .join("")}</ul></div>`,
    );
  }
  if (item.forbiddenHits.length > 0) {
    parts.push(`<div><strong>forbidden phrases:</strong><ul>`);
    for (const h of item.forbiddenHits) {
      parts.push(
        `<li><code>${esc(h.sectionKey)}</code>: "<em>${esc(h.phrase)}</em>" &rarr; ${esc(h.snippet)}</li>`,
      );
    }
    parts.push(`</ul></div>`);
  }
  if (item.missingSectionKeys.length > 0) {
    parts.push(
      `<div><strong>missing sections:</strong> ${esc(item.missingSectionKeys.join(", "))}</div>`,
    );
  }
  if (item.uncitedSectionKeys.length > 0) {
    parts.push(
      `<div><strong>uncited sections:</strong> ${esc(item.uncitedSectionKeys.join(", "))}</div>`,
    );
  }
  parts.push(`</li>`);
  return parts.join("");
}

export function renderDigestHtml(digest: FoundationFailureDigest): string {
  const { window, items, totals } = digest;
  const header = `
    <h2 style="margin:0 0 8px 0;font-family:system-ui,sans-serif">Foundation Reading audit digest</h2>
    <div style="color:#555;font-family:system-ui,sans-serif">
      Window: <code>${esc(window.since.toISOString())}</code> &rarr; <code>${esc(window.until.toISOString())}</code>
    </div>
    <div style="margin:8px 0;font-family:system-ui,sans-serif">
      <strong>Failures:</strong> ${totals.failures}
      (gate=${totals.gateFailures}, non-gate=${totals.nonGateFailures})
      &middot; <strong>Forbidden hits:</strong> ${totals.forbiddenHits}
      &middot; <strong>Advisories:</strong> ${totals.advisories}
    </div>
  `;
  const body =
    items.length === 0
      ? `<p style="font-family:system-ui,sans-serif">No failed-after-retry generations in this window.</p>`
      : `<ul style="font-family:system-ui,sans-serif;padding-left:20px">${items
          .map(renderItemHtml)
          .join("")}</ul>`;
  return `<!doctype html><html><body style="margin:0;padding:16px;background:#fff;color:#111">${header}${body}</body></html>`;
}
