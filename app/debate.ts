import archive from "./archive.json";
export const sides = ["Government", "Opposition"];
function motion(
  id: number,
  topic: string,
  gov: string,
  opp: string,
  info = "",
) {
  const data = archive[id];
  const expanded = data.original
    .replace(/^THBT /, "This House believes that ")
    .replace(/^THW /, "This House would ")
    .replace(/^THO /, "This House opposes ")
    .replace(/^THP /, "This House prefers ")
    .replace(/^THS /, "This House supports ")
    .replace(/^This house /, "This House ");
  return {
    ...data,
    title: expanded.endsWith(".") ? expanded : expanded + ".",
    topic,
    lines: [gov, opp],
    info,
  };
}
export const motions = [
  motion(
    0,
    "Technology",
    "A race rewards whoever releases first. A lab that stops to investigate an unsafe result risks losing its lead, while the people exposed to that risk have no say. Shared safety checks would let labs compete without passing the cost of speed to everyone else.",
    "Competition gives a smaller lab a reason to build a cheaper alternative. Without that pressure the first successful company can keep prices high and access narrow. We can require safety checks while keeping the incentive to improve.",
    "Consider the competition among major technology companies to advance their own AI development.",
  ),
  motion(
    1,
    "Science",
    "A technological rescue gives governments an excuse to postpone habitat protection. Even a resistant animal cannot survive the loss of its ecosystem. Protecting the forest safeguards many species at once.",
    "A blanket ban also blocks research on disease resistance. Habitat protection alone cannot stop an infection. A controlled study gives conservationists an option before a small population disappears.",
  ),
  motion(
    2,
    "Society",
    "The unwritten rules of dress and speech reward familiarity with elite workplaces. Candidates lose opportunities even when they can do the job. Evaluate their work directly.",
    "A shared expectation of conduct protects people with less power. When a client shouts at an intern, a clear professional standard gives the intern a reason to demand intervention.",
  ),
  motion(
    3,
    "Economics",
    "If employers can cancel all shifts, workers cannot budget for rent. A minimum guarantee transfers the risk of unpredictable demand to the business that controls scheduling.",
    "A student might only be able to work around changing exams. Employers may abandon these roles entirely if every contract guarantees fixed hours. Protect the right to refuse a shift instead.",
    "The contract guarantees no minimum number of paid working hours.",
  ),
  motion(
    4,
    "Media",
    "An owner who controls several outlets can bury a story across all of them. Independent ownership gives reporters more places to publish an investigation.",
    "Local reporting is expensive. A large group can use entertainment profits to finance investigations. Splitting those businesses risks closing the very newsrooms we want to protect.",
  ),
  motion(
    5,
    "Society",
    "When courage seems ordinary a student can picture herself organizing too. A movement built on many small commitments can survive the loss of one leader.",
    "An exceptional story draws attention from people who usually ignore the cause. A recognizable advocate can use that attention to direct resources to local organizers.",
  ),
  motion(
    6,
    "Education",
    "A child quietly excluded from a group may not have the words to push back. An adult can model a fair response before exclusion becomes routine.",
    "Every adult intervention tells children to wait for a referee. Small disagreements give them the chance to practice negotiation while the stakes are low.",
    "Think of low-level peer tensions such as exclusion, not overt violence.",
  ),
  motion(
    7,
    "Economics",
    "Borrowing magnifies sudden losses. Forced selling can push prices down further and harm people who never borrowed. A ban limits that chain reaction.",
    "Borrowed positions let traders hedge exposure to falling prices. A domestic ban pushes them to platforms with fewer safeguards. Leverage limits preserve hedging while reducing risk.",
    "Margin trading uses borrowed funds to take a larger position than the trader could otherwise afford.",
  ),
  motion(
    8,
    "Society",
    "Discussing assets before marriage makes expectations explicit. A partner planning to give up paid work can negotiate protection before losing bargaining power.",
    "The wealthier partner can threaten to cancel a wedding unless the other signs. Social pressure can turn apparent agreement into an unfair bargain.",
  ),
];
export const formats = [
  "Quick duel",
  "Asian Parliamentary",
  "British Parliamentary",
];
const open = [
  "Prime Minister",
  "Leader of Opposition",
  "Deputy Prime Minister",
  "Deputy Leader of Opposition",
];
const whips = ["Government Whip", "Opposition Whip"];
export const orders = [
  [
    "Government opening",
    "Opposition opening",
    "Government rebuttal",
    "Opposition rebuttal",
  ],
  [...open, ...whips, "Opposition reply", "Government reply"],
  [...open, "Member of Government", "Member of Opposition", ...whips],
];
export type TeamKey = "gov" | "opp" | "og" | "oo" | "cg" | "co";
export type TeamInfo = {
  id: number;
  key: TeamKey;
  code: string;
  name: string;
  bench: 0 | 1;
  benchName: string;
};

export const BP_TEAMS: TeamInfo[] = [
  { id: 0, key: "og", code: "OG", name: "Opening Government", bench: 0, benchName: "Government Bench" },
  { id: 1, key: "oo", code: "OO", name: "Opening Opposition", bench: 1, benchName: "Opposition Bench" },
  { id: 2, key: "cg", code: "CG", name: "Closing Government", bench: 0, benchName: "Government Bench" },
  { id: 3, key: "co", code: "CO", name: "Closing Opposition", bench: 1, benchName: "Opposition Bench" },
];

export const TWO_TEAMS: TeamInfo[] = [
  { id: 0, key: "gov", code: "GOV", name: "Government", bench: 0, benchName: "Government" },
  { id: 1, key: "opp", code: "OPP", name: "Opposition", bench: 1, benchName: "Opposition" },
];

export function teamList(f: number): TeamInfo[] {
  return f === 2 ? BP_TEAMS : TWO_TEAMS;
}

export function slotTeamIndex(f: number, slotIndex: number): number {
  if (f === 2) {
    const side = slotIndex % 2;
    return slotIndex < 4 ? side : 2 + side;
  }
  if (f === 1 && slotIndex >= 6) {
    return 1 - (slotIndex % 2);
  }
  return slotIndex % 2;
}

export function teamInfoFor(f: number, teamIndex: number): TeamInfo | undefined {
  return teamList(f).find((t) => t.id === teamIndex);
}

export function teamInfoByKey(f: number, key: string): TeamInfo | undefined {
  return teamList(f).find((t) => t.key === key);
}

export function slotTeamKey(f: number, slotIndex: number): TeamKey {
  return (teamInfoFor(f, slotTeamIndex(f, slotIndex))?.key || "gov") as TeamKey;
}

export function speakerSlots(f: number) {
  return (orders[f] || orders[1])
    .map((role, index) => {
      const side = (index % 2) as 0 | 1;
      const team = slotTeamIndex(f, index);
      const info = teamInfoFor(f, team);
      return {
        index,
        role,
        side,
        team,
        teamKey: (info?.key || (side ? "opp" : "gov")) as TeamKey,
        teamCode: info?.code || (side ? "OPP" : "GOV"),
        teamName: info?.name || sides[side],
      };
    })
    .filter((s) => !(f === 1 && s.role.includes("reply")));
}
export function order(f: number, seconds: number) {
  return orders[f].map((role, i) => {
    const reply = f === 1 && i >= 6;
    const side = reply ? 1 - (i % 2) : i % 2;
    return {
      role,
      side,
      duration: f === 0 ? seconds : reply ? 240 : 420,
      poi: !!f && !reply,
      team: (f === 2 ? (i < 4 ? "Opening " : "Closing ") : "") + sides[side],
    };
  });
}
export const tips = [
  "Give a claim, explain why it happens, then tell the judge who is affected. In rebuttal, answer the other side’s strongest claim.",
  "The opening pair sets up the debate. Deputies rebut and develop the case. Whips compare the clashes without new arguments. The first or second speaker gives the reply, with Opposition replying first.",
  "Opening teams establish and contest the case. Closing members extend it with a distinct contribution. Whips compare the teams without adding a new case. Rank all four teams independently.",
];
export type Settings = {
  names?: Record<string, string>;
  roleIndex?: number;
  autoTeam?: boolean;
  localAI?: boolean;
  selected?: CatalogueMotion;
  fixture?: string;
  m: number;
  f: number;
  seconds: number;
  side: number;
  opponent: string;
  judge: string;
  cloud: boolean;
};
export type CatalogueMotion = {
  id: string;
  title: string;
  event: string;
  topic: string;
  round: string;
  info: string;
  url: string;
  year: string;
  style: string;
  tags: string[];
  dd: string;
  hello: string;
  level: string;
  place: string;
  kind: string;
};
export function chosen(c: Settings) {
  if (!c.selected) return motions[c.m] ?? motions[0];
  return {
    ...c.selected,
    lines: [
      "I support this motion. What would change for the people most affected, and why would your alternative serve them better?",
      "I challenge the assumption that the change you want will follow. What incentives would make the people involved act differently?",
    ],
  };
}
export type Speech = {
  speaker?: string;
  role: string;
  team: string;
  side: number;
  seconds: number;
  text: string;
  clip?: string;
  feedback?: string;
  highlights?: { at: number; label: string }[];
  synthetic?: boolean;
};
export type Round = {
  id: string;
  date: string;
  c: Settings;
  log: Speech[];
  verdict: string;
};
export const defaults: Settings = {
  m: 0,
  f: 1,
  seconds: 120,
  side: 0,
  opponent: "Live opponent",
  judge: "Human judge",
  cloud: false,
};
export const clock = (n: number) =>
  [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, "0")).join(":");
