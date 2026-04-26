import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import {
  Loader2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  fetchAuditList,
  toAdminFetchError,
  type AuditListItem,
  type AuditListParams,
  type AuditStatusFilter,
} from "@/lib/admin-audits";
import {
  buildSearchFromFilters,
  parseFiltersFromSearch,
} from "@/lib/admin-audits-url";

const PAGE_SIZE = 50;

/**
 * Sort keys mirror the columns where ranking actually helps triage. The
 * server returns rows in `updatedAt desc` already; this is a *within-page*
 * client-side reorder so an operator can quickly pivot the same 50 rows by
 * the most pressing dimension (e.g. sort by hits to find the worst
 * regressions in the current window) without round-tripping the API.
 */
type SortKey = "updatedAt" | "wordCount" | "forbiddenHitsCount" | "reasonsCount";
type SortDir = "asc" | "desc";

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
}

/**
 * Convert an ISO-8601 timestamp into the `YYYY-MM-DDTHH:mm` string a
 * `<input type="datetime-local">` expects. Browsers expose datetime-local
 * inputs in the user's local zone, so we project the moment into local
 * time and trim seconds — operators don't pick second-precision triage
 * windows. Returns "" for empty / invalid input so the input renders as
 * "no value".
 */
function isoToDateTimeLocal(iso: string): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  // Build "YYYY-MM-DDTHH:mm" in local time. Cannot use `toISOString` here
  // because that's UTC; we want the value the operator typed, in their
  // own zone.
  const pad = (n: number) => String(n).padStart(2, "0");
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const hh = pad(d.getHours());
  const mi = pad(d.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

/**
 * Inverse of `isoToDateTimeLocal`: take a `datetime-local` input value
 * (interpreted as local time, the same way browsers do) and produce a
 * canonical ISO-8601 string. Returns "" for empty or unparseable input
 * so clearing the field round-trips to "no bound".
 */
function dateTimeLocalToIso(local: string): string {
  if (!local) return "";
  const ms = Date.parse(local);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toISOString();
}

/**
 * Quick-window presets surface the most common triage spans (last hour,
 * last 24h, last 7d) as a single click. Each preset sets `updatedAfter`
 * to "now minus N hours" and clears `updatedBefore` so the window is
 * "from then until now" — open-ended on the right is what an operator
 * actually wants when chasing a regression that just landed.
 */
const QUICK_WINDOW_PRESETS: ReadonlyArray<{
  label: string;
  hours: number;
}> = [
  { label: "Last 1h", hours: 1 },
  { label: "Last 24h", hours: 24 },
  { label: "Last 7d", hours: 24 * 7 },
];

function shortId(id: string, head = 8): string {
  return id.length <= head ? id : `${id.slice(0, head)}…`;
}

function PassBadge({ row }: { row: AuditListItem }) {
  // The triage page shows a single status pill that combines the row status
  // and the audit's pass/fail bit. status=error → FAIL regardless of audit
  // (the generation gave up). status=ready + passed=true → PASS. status=ready
  // + passed=false → FAIL (legacy/defensive — should not normally happen).
  // status=generating or unknown audit → in-flight pill.
  if (row.status === "error") {
    return (
      <Badge variant="destructive" data-testid={`badge-status-${row.id}`}>
        FAIL
      </Badge>
    );
  }
  if (row.status === "generating") {
    return (
      <Badge variant="secondary" data-testid={`badge-status-${row.id}`}>
        Generating
      </Badge>
    );
  }
  if (row.passed === true) {
    return (
      <Badge
        variant="outline"
        className="border-emerald-500/40 text-emerald-400"
        data-testid={`badge-status-${row.id}`}
      >
        PASS
      </Badge>
    );
  }
  if (row.passed === false) {
    return (
      <Badge variant="destructive" data-testid={`badge-status-${row.id}`}>
        FAIL
      </Badge>
    );
  }
  return (
    <Badge variant="outline" data-testid={`badge-status-${row.id}`}>
      —
    </Badge>
  );
}

function ErrorBlock({
  status,
  message,
}: {
  status: number | null;
  message: string;
}) {
  let title = "Couldn't load audits";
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
  }
  return (
    <div
      className="mx-auto max-w-lg rounded-md border border-border bg-card p-8 text-center"
      data-testid="admin-audits-error"
    >
      <h2 className="font-serif text-xl text-foreground">{title}</h2>
      <p className="mt-3 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

function compareForSort(
  a: AuditListItem,
  b: AuditListItem,
  key: SortKey,
  dir: SortDir,
): number {
  let av: number;
  let bv: number;
  if (key === "updatedAt") {
    av = new Date(a.updatedAt).getTime();
    bv = new Date(b.updatedAt).getTime();
  } else {
    av = a[key];
    bv = b[key];
  }
  if (av === bv) return 0;
  return dir === "asc" ? av - bv : bv - av;
}

function SortableHeader({
  label,
  sortKey,
  active,
  dir,
  onClick,
  align = "left",
}: {
  label: string;
  sortKey: SortKey;
  active: SortKey;
  dir: SortDir;
  onClick: (k: SortKey) => void;
  align?: "left" | "right";
}) {
  const isActive = active === sortKey;
  const Icon = !isActive ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onClick(sortKey)}
      className={`group inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider transition-colors ${
        isActive
          ? "text-foreground"
          : "text-muted-foreground hover:text-foreground"
      } ${align === "right" ? "flex-row-reverse" : ""}`}
      data-testid={`sort-${sortKey}`}
      aria-sort={isActive ? (dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <span>{label}</span>
      <Icon
        size={12}
        className={isActive ? "opacity-100" : "opacity-40 group-hover:opacity-70"}
      />
    </button>
  );
}

export default function AdminFoundationAudits() {
  const search = useSearch();
  const [location, setLocation] = useLocation();

  // Initialise from URL once. Subsequent URL pushes are driven by state
  // changes below — we deliberately don't re-read `search` on every render
  // because the user's typing in the user-id input would race with the URL
  // sync and cause focus/cursor jumps.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: read URL once
  const initial = useMemo(() => parseFiltersFromSearch(search), []);

  const [statusFilter, setStatusFilter] = useState<AuditStatusFilter>(
    initial.statusFilter,
  );
  const [failedOnly, setFailedOnly] = useState<boolean>(initial.failedOnly);
  const [retriedOnly, setRetriedOnly] = useState<boolean>(initial.retriedOnly);
  const [clerkUserId, setClerkUserId] = useState<string>(initial.clerkUserId);
  // The text input is a separate piece of state so the operator can type
  // without firing a query on every keystroke; it commits to `clerkUserId`
  // on submit (Enter / Apply button) or via the row-pin shortcut.
  const [userIdDraft, setUserIdDraft] = useState<string>(initial.clerkUserId);
  // Time-window filters are stored as ISO-8601 strings in URL/state so the
  // shared link is stable; the inputs render local-time `datetime-local`
  // values, converted on the fly with `isoToDateTimeLocal` /
  // `dateTimeLocalToIso`. Empty string means "no bound".
  const [updatedAfter, setUpdatedAfter] = useState<string>(initial.updatedAfter);
  const [updatedBefore, setUpdatedBefore] = useState<string>(
    initial.updatedBefore,
  );
  const [offset, setOffset] = useState<number>(initial.offset);
  // Default sort mirrors the API's own `updatedAt desc` ordering so the
  // initial render is identical to what the server returns; clicking a
  // sortable header pivots only the in-memory page.
  const [sortKey, setSortKey] = useState<SortKey>("updatedAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Push filters back to the URL whenever they change so the active triage
  // view is shareable / refresh-survivable. We use replaceState (wouter's
  // `replace: true`) to avoid polluting browser history with a new entry
  // every time the operator toggles a checkbox.
  const lastPushedSearch = useRef<string | null>(null);
  useEffect(() => {
    const next = buildSearchFromFilters({
      statusFilter,
      failedOnly,
      retriedOnly,
      clerkUserId,
      updatedAfter,
      updatedBefore,
      offset,
    });
    if (lastPushedSearch.current === next) return;
    lastPushedSearch.current = next;
    const target = next.length > 0 ? `${location}?${next}` : location;
    setLocation(target, { replace: true });
  }, [
    statusFilter,
    failedOnly,
    retriedOnly,
    clerkUserId,
    updatedAfter,
    updatedBefore,
    offset,
    location,
    setLocation,
  ]);

  const params: AuditListParams = useMemo(
    () => ({
      status: statusFilter,
      failedOnly,
      retriedOnly,
      clerkUserId: clerkUserId.length > 0 ? clerkUserId : null,
      updatedAfter: updatedAfter.length > 0 ? updatedAfter : null,
      updatedBefore: updatedBefore.length > 0 ? updatedBefore : null,
      limit: PAGE_SIZE,
      offset,
    }),
    [
      statusFilter,
      failedOnly,
      retriedOnly,
      clerkUserId,
      updatedAfter,
      updatedBefore,
      offset,
    ],
  );

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["admin-foundation-audits", params],
    queryFn: () => fetchAuditList(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

  const rawItems = data?.items ?? [];
  const items = useMemo(
    () => [...rawItems].sort((a, b) => compareForSort(a, b, sortKey, sortDir)),
    [rawItems, sortKey, sortDir],
  );
  const apiError = error ? toAdminFetchError(error) : null;

  function handleSort(k: SortKey): void {
    if (k === sortKey) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(k);
      // Numeric columns are most useful starting from the largest value
      // (worst regressions first); the timestamp column starts newest-first.
      setSortDir(k === "updatedAt" ? "desc" : "desc");
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <header className="mb-8 flex flex-col gap-2 border-b border-border/60 pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Operator
            </p>
            <h1 className="mt-1 font-serif text-3xl text-foreground">
              Foundation Audits
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Recent Foundation Reading generations and their audit verdicts.
            </p>
          </div>
          <Link href="/today">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground"
            >
              Back to app
            </Button>
          </Link>
        </header>

        {apiError ? (
          <ErrorBlock status={apiError.status} message={apiError.message} />
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="status-filter"
                  className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
                >
                  Status
                </label>
                <Select
                  value={statusFilter}
                  onValueChange={(v) => {
                    setStatusFilter(v as AuditStatusFilter);
                    setOffset(0);
                  }}
                >
                  <SelectTrigger
                    id="status-filter"
                    className="w-[160px]"
                    data-testid="select-status"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="ready">Ready</SelectItem>
                    <SelectItem value="generating">Generating</SelectItem>
                    <SelectItem value="error">Error</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                <Checkbox
                  checked={failedOnly}
                  onCheckedChange={(c) => {
                    setFailedOnly(c === true);
                    setOffset(0);
                  }}
                  data-testid="checkbox-failed-only"
                />
                Failed only
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                <Checkbox
                  checked={retriedOnly}
                  onCheckedChange={(c) => {
                    setRetriedOnly(c === true);
                    setOffset(0);
                  }}
                  data-testid="checkbox-retried-only"
                />
                Retried only
              </label>

              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  // Commit the typed value to the active filter, trimming
                  // whitespace so a stray newline from a paste doesn't
                  // silently kill the result set.
                  const trimmed = userIdDraft.trim();
                  setClerkUserId(trimmed);
                  setUserIdDraft(trimmed);
                  setOffset(0);
                }}
              >
                <label
                  htmlFor="user-filter"
                  className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
                >
                  User
                </label>
                <Input
                  id="user-filter"
                  value={userIdDraft}
                  onChange={(e) => setUserIdDraft(e.target.value)}
                  placeholder="user_…"
                  className="h-8 w-[220px] font-mono text-xs"
                  data-testid="input-user-filter"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  data-testid="button-apply-user-filter"
                >
                  Apply
                </Button>
              </form>

              <div className="ml-auto flex items-center gap-3">
                {isFetching && !isLoading && (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => refetch()}
                  className="gap-2 text-muted-foreground hover:text-foreground"
                  data-testid="button-refresh"
                >
                  <RefreshCw size={14} />
                  Refresh
                </Button>
              </div>
            </div>

            <div className="mb-6 flex flex-wrap items-end gap-4">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="updated-after"
                  className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
                >
                  Updated after
                </label>
                <Input
                  id="updated-after"
                  type="datetime-local"
                  value={isoToDateTimeLocal(updatedAfter)}
                  onChange={(e) => {
                    setUpdatedAfter(dateTimeLocalToIso(e.target.value));
                    setOffset(0);
                  }}
                  className="h-8 w-[220px] text-xs"
                  data-testid="input-updated-after"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="updated-before"
                  className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
                >
                  Updated before
                </label>
                <Input
                  id="updated-before"
                  type="datetime-local"
                  value={isoToDateTimeLocal(updatedBefore)}
                  onChange={(e) => {
                    setUpdatedBefore(dateTimeLocalToIso(e.target.value));
                    setOffset(0);
                  }}
                  className="h-8 w-[220px] text-xs"
                  data-testid="input-updated-before"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {QUICK_WINDOW_PRESETS.map((preset) => (
                  <Button
                    key={preset.label}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    onClick={() => {
                      // Snap "now" once per click so the after/before pair
                      // stays internally consistent even if React batches
                      // the two state updates on a slow tick.
                      const now = Date.now();
                      setUpdatedAfter(
                        new Date(now - preset.hours * 3600_000).toISOString(),
                      );
                      setUpdatedBefore("");
                      setOffset(0);
                    }}
                    data-testid={`button-preset-${preset.hours}h`}
                  >
                    {preset.label}
                  </Button>
                ))}
                {(updatedAfter || updatedBefore) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setUpdatedAfter("");
                      setUpdatedBefore("");
                      setOffset(0);
                    }}
                    data-testid="button-clear-time-window"
                  >
                    <X size={12} className="mr-1" />
                    Clear window
                  </Button>
                )}
              </div>
            </div>

            {clerkUserId.length > 0 && (
              <div
                className="mb-4 flex items-center gap-2 rounded-md border border-border/60 bg-muted/40 px-3 py-2 text-xs"
                data-testid="active-user-filter"
              >
                <span className="text-muted-foreground">Filtering by user</span>
                <span className="font-mono text-foreground">{clerkUserId}</span>
                <button
                  type="button"
                  onClick={() => {
                    setClerkUserId("");
                    setUserIdDraft("");
                    setOffset(0);
                  }}
                  className="ml-1 inline-flex items-center gap-1 rounded px-2 py-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                  data-testid="button-clear-user-filter"
                  aria-label="Clear user filter"
                >
                  <X size={12} />
                  Clear
                </button>
              </div>
            )}

            <div className="overflow-hidden rounded-md border border-border bg-card">
              <Table data-testid="table-audits">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[120px]">Status</TableHead>
                    <TableHead>
                      <SortableHeader
                        label="Updated"
                        sortKey="updatedAt"
                        active={sortKey}
                        dir={sortDir}
                        onClick={handleSort}
                      />
                    </TableHead>
                    <TableHead>User</TableHead>
                    <TableHead className="text-right">
                      <SortableHeader
                        label="Words"
                        sortKey="wordCount"
                        active={sortKey}
                        dir={sortDir}
                        onClick={handleSort}
                        align="right"
                      />
                    </TableHead>
                    <TableHead className="text-right">
                      <SortableHeader
                        label="Hits"
                        sortKey="forbiddenHitsCount"
                        active={sortKey}
                        dir={sortDir}
                        onClick={handleSort}
                        align="right"
                      />
                    </TableHead>
                    <TableHead className="text-right">Uncited</TableHead>
                    <TableHead className="text-right">Advisories</TableHead>
                    <TableHead className="text-right">
                      <SortableHeader
                        label="Reasons"
                        sortKey="reasonsCount"
                        active={sortKey}
                        dir={sortDir}
                        onClick={handleSort}
                        align="right"
                      />
                    </TableHead>
                    <TableHead>Retried</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead className="w-[100px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={11} className="py-12 text-center">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                      </TableCell>
                    </TableRow>
                  ) : items.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={11}
                        className="py-12 text-center text-sm text-muted-foreground"
                        data-testid="empty-state"
                      >
                        No audits match these filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((row) => (
                      <TableRow
                        key={row.id}
                        data-testid={`row-audit-${row.id}`}
                      >
                        <TableCell>
                          <PassBadge row={row} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                          {formatTimestamp(row.updatedAt)}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {row.clerkUserId === clerkUserId ? (
                            // Already pinned: render plain text so the cell
                            // doesn't look like an action when it would be
                            // a no-op.
                            <span title={row.clerkUserId}>
                              {shortId(row.clerkUserId, 12)}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setClerkUserId(row.clerkUserId);
                                setUserIdDraft(row.clerkUserId);
                                setOffset(0);
                              }}
                              title={`Filter by ${row.clerkUserId}`}
                              className="rounded px-1 py-0.5 text-left transition-colors hover:bg-muted hover:text-foreground"
                              data-testid={`button-pin-user-${row.id}`}
                            >
                              {shortId(row.clerkUserId, 12)}
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.wordCount}
                        </TableCell>
                        <TableCell
                          className={`text-right tabular-nums ${row.forbiddenHitsCount > 0 ? "text-destructive" : "text-muted-foreground"}`}
                        >
                          {row.forbiddenHitsCount}
                        </TableCell>
                        <TableCell
                          className={`text-right tabular-nums ${row.uncitedSectionsCount > 0 ? "text-destructive" : "text-muted-foreground"}`}
                        >
                          {row.uncitedSectionsCount}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {row.advisoriesCount}
                        </TableCell>
                        <TableCell
                          className={`text-right tabular-nums ${row.reasonsCount > 0 ? "text-destructive" : "text-muted-foreground"}`}
                        >
                          {row.reasonsCount}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {row.retried ? `yes (${row.attemptCount})` : "no"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {row.model ?? "—"}
                        </TableCell>
                        <TableCell>
                          <Link href={`/admin/foundation-audits/${row.id}`}>
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-xs"
                              data-testid={`button-view-${row.id}`}
                            >
                              View
                            </Button>
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
              <span data-testid="paging-summary">
                Showing {items.length === 0 ? 0 : offset + 1}–
                {offset + items.length}
                {" "}· page size {PAGE_SIZE}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset === 0 || isLoading}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                  className="gap-1"
                  data-testid="button-prev"
                >
                  <ChevronLeft size={14} /> Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={items.length < PAGE_SIZE || isLoading}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                  className="gap-1"
                  data-testid="button-next"
                >
                  Next <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
