export const metrics = {
  manual: { title: "Manual points", labels: ["Total"], caps: [100] },
  schools: {
    title: "World Schools–inspired",
    labels: ["Content", "Style", "Strategy"],
    caps: [40, 40, 20],
  },
  decision: { title: "Win / loss", labels: ["Win"], caps: [1] },
  bp: { title: "BP placement", labels: ["Rank"], caps: [4] },
};
export type Metric = keyof typeof metrics;
export type Ballot = {
  metric: Metric;
  marks: number[][];
  reason: string;
  winner: string;
  totals: number[];
};
export const teamsFor = (f: number) =>
  f === 2
    ? [
        "Opening Government",
        "Opening Opposition",
        "Closing Government",
        "Closing Opposition",
      ]
    : ["Government", "Opposition"];
export function calculate(f: number, value: any): Ballot {
  const teams = teamsFor(f);
  const metric = value?.metric as Metric;
  if (!Object.hasOwn(metrics, metric) || (f === 2) !== (metric === "bp"))
    throw Error("Choose an appropriate scoring template.");
  const { caps } = metrics[metric];
  const marks = value.marks as number[][];
  if (
    !Array.isArray(marks) ||
    marks.length !== teams.length ||
    marks.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== caps.length ||
        row.some(
          (v, i) =>
            !Number.isInteger(v) || v < (f === 2 ? 1 : 0) || v > caps[i],
        ),
    )
  )
    throw Error("Complete all scores within the displayed limits.");
  const totals = marks.map((row) =>
    f === 2 ? 4 - row[0] : row.reduce((a, b) => a + b, 0),
  );
  if (new Set(totals).size !== teams.length)
    throw Error(
      f === 2
        ? "Assign each placement once."
        : "Resolve the tie before submitting.",
    );
  const reason =
    typeof value.reason === "string" ? value.reason.trim().slice(0, 3000) : "";
  if (!reason) throw Error("Explain the decisive clash.");
  return {
    metric,
    marks,
    reason,
    totals,
    winner: teams[totals.indexOf(Math.max(...totals))],
  };
}
export function judged(f: number, reason: string) {
  const teams = teamsFor(f);
  const first = reason.split(".")[0];
  if (f === 2) {
    const ranked = first.replace(/^From first to fourth, /, "").split(", ");
    return calculate(f, {
      metric: "bp",
      marks: teams.map((t) => [ranked.indexOf(t) + 1]),
      reason,
    });
  }
  return calculate(f, {
    metric: "decision",
    marks: teams.map((t) => [Number(first === t + " wins")]),
    reason,
  });
}
