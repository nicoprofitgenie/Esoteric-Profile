import { Link, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Loader2, ChevronLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  fetchAuditDetail,
  toAdminFetchError,
  SECTION_LABELS,
  type AuditDetailResponse,
  type FoundationAuditReport,
  type FoundationSectionKey,
} from "@/lib/admin-audits";

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function VerdictBadge({
  status,
  passed,
}: {
  status: string;
  passed: boolean | null;
}) {
  if (status === "error" || passed === false) {
    return (
      <Badge variant="destructive" data-testid="badge-verdict">
        FAIL
      </Badge>
    );
  }
  if (status === "generating") {
    return (
      <Badge variant="secondary" data-testid="badge-verdict">
        Generating
      </Badge>
    );
  }
  if (passed === true) {
    return (
      <Badge
        variant="outline"
        className="border-emerald-500/40 text-emerald-400"
        data-testid="badge-verdict"
      >
        PASS
      </Badge>
    );
  }
  return (
    <Badge variant="outline" data-testid="badge-verdict">
      —
    </Badge>
  );
}

function MetaRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/50 py-2 text-sm last:border-b-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-mono text-xs text-foreground break-all">
        {value}
      </span>
    </div>
  );
}

function StringList({
  items,
  testId,
  emptyText,
  variant = "neutral",
}: {
  items: string[];
  testId: string;
  emptyText: string;
  variant?: "neutral" | "danger";
}) {
  if (items.length === 0) {
    return (
      <p
        className="text-sm italic text-muted-foreground"
        data-testid={`${testId}-empty`}
      >
        {emptyText}
      </p>
    );
  }
  return (
    <ul className="space-y-2" data-testid={testId}>
      {items.map((item, i) => (
        <li
          key={i}
          className={`rounded-md border px-3 py-2 text-sm ${
            variant === "danger"
              ? "border-destructive/30 bg-destructive/10 text-foreground"
              : "border-border bg-card text-muted-foreground"
          }`}
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

function ForbiddenHitsSection({
  hits,
}: {
  hits: FoundationAuditReport["forbiddenHits"];
}) {
  if (hits.length === 0) {
    return (
      <p
        className="text-sm italic text-muted-foreground"
        data-testid="forbidden-hits-empty"
      >
        No forbidden phrases found.
      </p>
    );
  }
  return (
    <ul className="space-y-3" data-testid="forbidden-hits-list">
      {hits.map((hit, i) => (
        <li
          key={i}
          className="rounded-md border border-destructive/40 bg-destructive/10 p-3"
          data-testid={`forbidden-hit-${i}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="destructive">{hit.phrase}</Badge>
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              in
            </span>
            <Badge variant="outline">
              {SECTION_LABELS[hit.sectionKey] ?? hit.sectionKey}
            </Badge>
          </div>
          <blockquote className="mt-3 border-l-2 border-destructive/40 pl-3 text-sm italic text-foreground/90">
            {hit.snippet || "(no snippet available)"}
          </blockquote>
        </li>
      ))}
    </ul>
  );
}

function SectionAuditsTable({
  audits,
  uncited,
}: {
  audits: FoundationAuditReport["sectionAudits"];
  uncited: FoundationSectionKey[];
}) {
  const uncitedSet = new Set(uncited);
  return (
    <Table data-testid="table-section-audits">
      <TableHeader>
        <TableRow>
          <TableHead>Section</TableHead>
          <TableHead className="text-right">Words</TableHead>
          <TableHead className="text-right">Target</TableHead>
          <TableHead>Tolerance</TableHead>
          <TableHead>Cited</TableHead>
          <TableHead>Present</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {audits.map((s) => (
          <TableRow key={s.key} data-testid={`section-row-${s.key}`}>
            <TableCell className="font-medium">
              {SECTION_LABELS[s.key] ?? s.key}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {s.wordCount}
            </TableCell>
            <TableCell className="text-right tabular-nums text-muted-foreground">
              {s.targetWordCount}
            </TableCell>
            <TableCell>
              {s.withinTolerance ? (
                <Badge
                  variant="outline"
                  className="border-emerald-500/40 text-emerald-400"
                >
                  ok
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 text-amber-400"
                >
                  out
                </Badge>
              )}
            </TableCell>
            <TableCell>
              {uncitedSet.has(s.key) ? (
                <Badge variant="destructive">uncited</Badge>
              ) : s.cited ? (
                <span className="text-xs text-muted-foreground">yes</span>
              ) : (
                <span className="text-xs text-muted-foreground">—</span>
              )}
            </TableCell>
            <TableCell>
              {s.present ? (
                <span className="text-xs text-muted-foreground">yes</span>
              ) : (
                <Badge variant="destructive">missing</Badge>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function ErrorBlock({
  status,
  message,
}: {
  status: number | null;
  message: string;
}) {
  let title = "Couldn't load audit";
  let body = message;
  if (status === 401) {
    title = "Sign in required";
    body = "You need to be signed in to view this page.";
  } else if (status === 403) {
    title = "Not authorised";
    body =
      "Your account is not on the operator allowlist. Ask an admin to add your Clerk user ID to OPERATOR_USER_IDS.";
  } else if (status === 503) {
    title = "Operator surface not configured";
    body =
      "The OPERATOR_USER_IDS environment variable is unset on the API server, so this surface is disabled.";
  } else if (status === 404) {
    title = "Audit not found";
    body = "This generation ID does not exist (or has been deleted).";
  }
  return (
    <div
      className="mx-auto max-w-lg rounded-md border border-border bg-card p-8 text-center"
      data-testid="admin-audit-detail-error"
    >
      <h2 className="font-serif text-xl text-foreground">{title}</h2>
      <p className="mt-3 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

function DetailBody({ data }: { data: AuditDetailResponse }) {
  const audit = data.auditReport;

  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-md border border-border bg-card p-5">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Generation
          </h2>
          <MetaRow label="ID" value={data.id} />
          <MetaRow label="Status" value={data.status} />
          <MetaRow
            label="Verdict"
            value={
              <VerdictBadge
                status={data.status}
                passed={audit?.passed ?? null}
              />
            }
          />
          <MetaRow
            label="Word count"
            value={audit?.totalWordCount ?? data.wordCount}
          />
          <MetaRow label="Model" value={data.model ?? "—"} />
          <MetaRow
            label="Retried"
            value={data.retried ? `yes (${data.attemptCount} attempts)` : "no"}
          />
          <MetaRow
            label="Last quarter ref"
            value={data.lastQuarterRef ?? "—"}
          />
          <MetaRow label="Created" value={formatTimestamp(data.createdAt)} />
          <MetaRow label="Updated" value={formatTimestamp(data.updatedAt)} />
        </section>

        <section className="rounded-md border border-border bg-card p-5">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Identity
          </h2>
          <MetaRow label="Clerk user ID" value={data.clerkUserId} />
          <MetaRow label="Chart hash" value={data.chartHash} />
          {data.error && (
            <div className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 p-3">
              <p className="mb-1 text-xs font-medium uppercase tracking-widest text-destructive">
                Generation error
              </p>
              <p
                className="font-mono text-xs text-foreground"
                data-testid="generation-error"
              >
                {data.error}
              </p>
            </div>
          )}
        </section>
      </div>

      {!audit ? (
        <div className="mt-8 rounded-md border border-border bg-card p-6 text-sm text-muted-foreground">
          No audit report was persisted for this generation. This usually means
          it is a legacy row from before the audit was added, or the
          generation threw before the audit could run.
        </div>
      ) : (
        <>
          <section className="mt-8">
            <h2 className="mb-3 font-serif text-lg text-foreground">
              Reasons (gate-failing)
            </h2>
            <StringList
              items={audit.reasons}
              testId="reasons-list"
              emptyText="No gate-failing reasons."
              variant="danger"
            />
          </section>

          <section className="mt-8">
            <h2 className="mb-3 font-serif text-lg text-foreground">
              Advisories (review-only)
            </h2>
            <StringList
              items={audit.advisories}
              testId="advisories-list"
              emptyText="No advisories."
            />
          </section>

          <section className="mt-8">
            <h2 className="mb-3 font-serif text-lg text-foreground">
              Forbidden phrase hits
            </h2>
            <ForbiddenHitsSection hits={audit.forbiddenHits} />
          </section>

          <section className="mt-8">
            <h2 className="mb-3 font-serif text-lg text-foreground">
              Per-section audit
            </h2>
            <div className="overflow-hidden rounded-md border border-border bg-card">
              <SectionAuditsTable
                audits={audit.sectionAudits}
                uncited={audit.uncitedSectionKeys}
              />
            </div>
          </section>

          {audit.missingSectionKeys.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-3 font-serif text-lg text-foreground">
                Missing sections
              </h2>
              <div className="flex flex-wrap gap-2" data-testid="missing-list">
                {audit.missingSectionKeys.map((k) => (
                  <Badge key={k} variant="destructive">
                    {SECTION_LABELS[k] ?? k}
                  </Badge>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}

export default function AdminFoundationAuditDetail() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? "";

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-foundation-audit", id],
    queryFn: () => fetchAuditDetail(id),
    enabled: id.length > 0,
    retry: false,
  });

  const apiError = error ? toAdminFetchError(error) : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <header className="mb-8 border-b border-border/60 pb-6">
          <Link href="/admin/foundation-audits">
            <Button
              variant="ghost"
              size="sm"
              className="mb-4 gap-1 text-muted-foreground hover:text-foreground"
              data-testid="button-back"
            >
              <ChevronLeft size={14} /> Back to audits
            </Button>
          </Link>
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Operator
          </p>
          <h1 className="mt-1 font-serif text-3xl text-foreground">
            Foundation Audit Detail
          </h1>
          {data && (
            <p className="mt-2 font-mono text-xs text-muted-foreground">
              {data.id}
            </p>
          )}
        </header>

        {isLoading ? (
          <div
            className="flex h-[40vh] items-center justify-center"
            data-testid="detail-loading"
          >
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : apiError ? (
          <ErrorBlock status={apiError.status} message={apiError.message} />
        ) : data ? (
          <DetailBody data={data} />
        ) : null}
      </div>
    </div>
  );
}
