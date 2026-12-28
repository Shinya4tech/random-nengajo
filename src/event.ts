export const eventId = "nenga-2027",
  cutoff = Date.parse("2026-12-31T23:00:00+09:00"),
  delivery = cutoff + 3600000,
  day = 86400000,
  archive = delivery + day,
  results = delivery + 6 * day,
  end = delivery + 7 * day;
export type State = {
  clock: number | null;
  sealed: number;
  ready: number;
  stopped: number;
  paused: number;
  total: number;
  approved: number;
};
export function event(s: State, now = s.clock ?? Date.now()) {
  const phase =
    now >= end
      ? "CLOSED"
      : now >= delivery
        ? !s.ready || s.paused
          ? "DELAYED"
          : now >= results
            ? "RESULTS"
            : now >= archive
              ? "ARCHIVE"
              : "DELIVERING"
        : s.ready
          ? "READY"
          : s.sealed
            ? "SEALED"
            : now >= cutoff || s.stopped || s.total >= 10000
              ? "CLOSED_REVIEW"
              : "OPEN";
  return { phase, now, cutoff, delivery, end, open: phase === "OPEN" };
}
