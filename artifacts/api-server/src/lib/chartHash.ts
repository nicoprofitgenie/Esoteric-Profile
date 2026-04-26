import { createHash } from "node:crypto";

export interface BirthInputs {
  dailyName: string;
  birthDate: string;
  birthTime: string | null;
  birthHasTime: boolean;
  birthLat: number;
  birthLon: number;
  birthTimezone: string;
}

export function computeChartHash(inputs: BirthInputs): string {
  const payload = [
    inputs.dailyName.trim().toLowerCase(),
    inputs.birthDate,
    inputs.birthHasTime ? inputs.birthTime ?? "" : "",
    inputs.birthHasTime ? "1" : "0",
    inputs.birthLat.toFixed(4),
    inputs.birthLon.toFixed(4),
    inputs.birthTimezone,
  ].join("|");
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}
