import { afterEach, describe, expect, it } from "vitest";

import {
  runFoundationDigestOnce,
  startFoundationDigestScheduler,
  stopFoundationDigestScheduler,
} from "./digestScheduler";

describe("foundation digest scheduler — config gating", () => {
  afterEach(() => {
    stopFoundationDigestScheduler();
    delete process.env.OPERATOR_DIGEST_EMAILS;
    delete process.env.OPERATOR_DIGEST_CRON;
    delete process.env.OPERATOR_DIGEST_LOOKBACK_HOURS;
    delete process.env.OPERATOR_DIGEST_TIMEZONE;
  });

  it("startFoundationDigestScheduler is a no-op when OPERATOR_DIGEST_EMAILS is unset", () => {
    delete process.env.OPERATOR_DIGEST_EMAILS;
    const status = startFoundationDigestScheduler();
    expect(status.enabled).toBe(false);
    expect(status.recipientsCount).toBe(0);
    expect(status.reason).toContain("OPERATOR_DIGEST_EMAILS");
  });

  it("startFoundationDigestScheduler refuses an invalid cron expression", () => {
    process.env.OPERATOR_DIGEST_EMAILS = "ops@example.com";
    process.env.OPERATOR_DIGEST_CRON = "not-a-cron";
    const status = startFoundationDigestScheduler();
    expect(status.enabled).toBe(false);
    expect(status.reason).toBe("invalid cron expression");
  });

  it("startFoundationDigestScheduler enables itself with valid config", () => {
    process.env.OPERATOR_DIGEST_EMAILS = "ops@example.com,oncall@example.com";
    process.env.OPERATOR_DIGEST_CRON = "0 9 * * *";
    process.env.OPERATOR_DIGEST_LOOKBACK_HOURS = "12";
    process.env.OPERATOR_DIGEST_TIMEZONE = "America/New_York";
    const status = startFoundationDigestScheduler();
    expect(status.enabled).toBe(true);
    expect(status.recipientsCount).toBe(2);
    expect(status.cronExpression).toBe("0 9 * * *");
    expect(status.lookbackHours).toBe(12);
    expect(status.timezone).toBe("America/New_York");
  });

  it("runFoundationDigestOnce skips with a clear reason when recipients are empty", async () => {
    delete process.env.OPERATOR_DIGEST_EMAILS;
    const result = await runFoundationDigestOnce({ recipients: [] });
    expect(result.attempted).toBe(false);
    expect(result.sent).toBe(false);
    expect(result.failures).toBe(0);
    expect(result.skipReason).toContain("OPERATOR_DIGEST_EMAILS");
  });
});
