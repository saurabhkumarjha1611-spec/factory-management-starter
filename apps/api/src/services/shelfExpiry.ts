// Calendar months/years clamp to the last day of the target month.
export function calculateShelfExpiry(manufactured: Date, policy: unknown): Date | null {
  if (!policy || typeof policy !== "object") return null;
  const p = policy as {enabled?: boolean; duration?: number; unit?: string};
  if (!p.enabled) return null;
  const n = p.duration;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 100000) throw new Error("Invalid shelf-life duration.");
  const d = new Date(manufactured.getTime());
  if (p.unit === "HOURS" || p.unit === "DAYS") d.setTime(d.getTime() + n * (p.unit === "HOURS" ? 3600000 : 86400000));
  else if (p.unit === "MONTHS" || p.unit === "YEARS") {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + n * (p.unit === "YEARS" ? 12 : 1));
    const last = new Date(d.getTime());
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    d.setUTCDate(Math.min(day, last.getUTCDate()));
  } else throw new Error("Invalid shelf-life unit.");
  if (!Number.isFinite(d.getTime()) || d.getUTCFullYear() > 9999) throw new Error("Calculated expiry is outside supported dates.");
  return d;
}
