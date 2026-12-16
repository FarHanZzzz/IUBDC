export const STANDARD_CHECKLIST = [
  { id: "case_setup", group: "Matter", label: "Clear case setup & framing", points: 10 },
  { id: "mechanisms", group: "Matter", label: "Strong logical mechanisms", points: 10 },
  { id: "rebuttal", group: "Matter", label: "Effective rebuttal & clash", points: 10 },
  { id: "examples", group: "Matter", label: "Compelling real-world examples", points: 10 },
  { id: "delivery", group: "Manner", label: "Confident, persuasive delivery", points: 10 },
  { id: "structure", group: "Manner", label: "Clear structure & signposting", points: 10 },
  { id: "pois", group: "Manner", label: "Composed POI handling", points: 10 },
  { id: "weighing", group: "Method", label: "Strong comparative weighing & impacts", points: 15 },
  { id: "teamwork", group: "Method", label: "Cohesive team roles & extension", points: 15 },
] as const;

export const metrics = {
  checklist: {
    title: "Standardized capability checklist",
    labels: STANDARD_CHECKLIST.map((c) => c.label),
    caps: STANDARD_CHECKLIST.map((c) => c.points),
  },
  custom: {
    title: "Custom judge rubric",
    labels: ["Criterion"],
    caps: [100],
  },
  schools: {
    title: "World Schools–inspired",
    labels: ["Content", "Style", "Strategy"],
    caps: [40, 40, 20],
  },
  manual: { title: "Manual points", labels: ["Total"], caps: [100] },
  decision: { title: "Win / loss", labels: ["Win"], caps: [1] },
  bp: { title: "BP placement", labels: ["Rank"], caps: [4] },
};

export type Metric = keyof typeof metrics;
export type CustomCriterion = { label: string; cap: number };

export type Ballot = {
  metric: Metric;
  marks: number[][];
  checked?: string[][];
  customCriteria?: CustomCriterion[];
  teamFeedback?: string[];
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
  if (!Object.hasOwn(metrics, metric)) {
    throw Error("Choose an appropriate scoring template.");
  }
  if (metric === "bp" && f !== 2) {
    throw Error("BP placement is only for British Parliamentary.");
  }

  const reason =
    typeof value?.reason === "string" ? value.reason.trim().slice(0, 3000) : "";
  if (!reason) throw Error("Explain the decisive clash or judge remarks.");

  const teamFeedback = Array.isArray(value?.teamFeedback)
    ? teams.map((_, i) =>
        typeof value.teamFeedback[i] === "string"
          ? value.teamFeedback[i].trim().slice(0, 500)
          : "",
      )
    : undefined;

  if (metric === "checklist") {
    const rawChecked = value?.checked as string[][];
    if (!Array.isArray(rawChecked) || rawChecked.length !== teams.length) {
      throw Error("Select checklist capabilities for each team.");
    }
    const validMap = new Map<string, number>(
      STANDARD_CHECKLIST.map((item) => [item.id, item.points]),
    );
    const checked: string[][] = rawChecked.map((arr) => {
      if (!Array.isArray(arr)) return [];
      return Array.from(
        new Set(arr.filter((id) => typeof id === "string" && validMap.has(id))),
      );
    });
    const bonuses: number[] = Array.isArray(value?.bonuses)
      ? teams.map((_, i) => {
          const n = Number(value.bonuses[i] || 0);
          return Number.isInteger(n) && n >= -5 && n <= 5 ? n : 0;
        })
      : teams.map(() => 0);

    const marks = checked.map((ids, i) => [
      ...STANDARD_CHECKLIST.map((item) => (ids.includes(item.id) ? item.points : 0)),
      bonuses[i],
    ]);
    const totals = checked.map(
      (ids, i) =>
        ids.reduce((sum, id) => sum + (validMap.get(id) || 0), 0) + bonuses[i],
    );
    if (new Set(totals).size !== teams.length) {
      throw Error(
        "Resolve the tie (tick another capability or use the +/- tie-breaker).",
      );
    }
    return {
      metric,
      marks,
      checked,
      teamFeedback,
      reason,
      totals,
      winner: teams[totals.indexOf(Math.max(...totals))],
    };
  }

  if (metric === "custom") {
    const rawCriteria = Array.isArray(value?.customCriteria)
      ? value.customCriteria
      : [];
    const customCriteria: CustomCriterion[] = rawCriteria
      .slice(0, 6)
      .map((c: any) => ({
        label: String(c?.label || "").trim().slice(0, 48),
        cap: Number(c?.cap),
      }))
      .filter(
        (c: CustomCriterion) =>
          c.label.length > 0 && Number.isInteger(c.cap) && c.cap >= 1 && c.cap <= 100,
      );
    if (!customCriteria.length) {
      throw Error("Add at least one custom rubric criterion with a valid max score.");
    }
    const marks = value?.marks as number[][];
    if (
      !Array.isArray(marks) ||
      marks.length !== teams.length ||
      marks.some(
        (row) =>
          !Array.isArray(row) ||
          row.length !== customCriteria.length ||
          row.some(
            (v, k) =>
              !Number.isInteger(v) || v < 0 || v > customCriteria[k].cap,
          ),
      )
    ) {
      throw Error("Complete all custom rubric scores within each criterion's max.");
    }
    const totals = marks.map((row) => row.reduce((a, b) => a + b, 0));
    if (new Set(totals).size !== teams.length) {
      throw Error("Resolve the tie before submitting.");
    }
    return {
      metric,
      marks,
      customCriteria,
      teamFeedback,
      reason,
      totals,
      winner: teams[totals.indexOf(Math.max(...totals))],
    };
  }

  const { caps } = metrics[metric];
  const marks = value?.marks as number[][];
  if (
    !Array.isArray(marks) ||
    marks.length !== teams.length ||
    marks.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== caps.length ||
        row.some(
          (v, i) =>
            !Number.isInteger(v) ||
            v < (metric === "bp" ? 1 : 0) ||
            v > caps[i],
        ),
    )
  ) {
    throw Error("Complete all scores within the displayed limits.");
  }
  const totals = marks.map((row) =>
    metric === "bp" ? 4 - row[0] : row.reduce((a, b) => a + b, 0),
  );
  if (new Set(totals).size !== teams.length) {
    throw Error(
      metric === "bp"
        ? "Assign each placement (1–4) once."
        : "Resolve the tie before submitting.",
    );
  }
  return {
    metric,
    marks,
    teamFeedback,
    reason,
    totals,
    winner: teams[totals.indexOf(Math.max(...totals))],
  };
}
