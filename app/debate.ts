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
export type PoiOffer = {
  uid: string;
  name: string;
  team: number;
  teamCode: string;
  teamName: string;
  at: number;
};

export type ActivePoi = {
  uid: string;
  name: string;
  team: number;
  teamCode: string;
  teamName: string;
  startedAt: number;
  until: number;
};

export type VetoMotionOption = {
  title: string;
  info?: string;
  event?: string;
  topic?: string;
};

export type VetoState = {
  active: boolean;
  motions: VetoMotionOption[];
  govVeto: number | null;
  oppVeto: number | null;
  chosenIndex: number | null;
};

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
  pois?: { offered: number; accepted: number; declined: number };
  synthetic?: boolean;
};

export function classifyMotion(title: string): {
  code: string;
  label: string;
  burden: string;
} | null {
  const s = (title || "").trim();
  if (/^(This House would|THW\b)/i.test(s)) {
    return {
      code: "THW",
      label: "Policy / Action",
      burden:
        "Government proposes a clear model/mechanism and proves its benefits outweigh harms; Opposition defends the status quo or a counter-model.",
    };
  }
  if (/^(This House believes that|THBT\b)/i.test(s)) {
    return {
      code: "THBT",
      label: "Principle / Value",
      burden:
        "Both sides defend or contest a value judgment, truth claim, or ethical principle with clear weighing criteria.",
    };
  }
  if (/^(This House regrets|THR\b)/i.test(s)) {
    return {
      code: "THR",
      label: "Retrospective",
      burden:
        "Government argues the world would have been better without the event/phenomenon (clear counterfactual); Opposition defends its net value.",
    };
  }
  if (/^(This House prefers|THP\b)/i.test(s)) {
    return {
      code: "THP",
      label: "Comparative Preference",
      burden:
        "Compare the two stated worlds directly and weigh which produces better outcomes or principles.",
    };
  }
  if (/^(This House supports|THS\b)/i.test(s)) {
    return {
      code: "THS",
      label: "Support / Endorsement",
      burden:
        "Government defends why the actor, movement, or idea deserves endorsement; Opposition explains why it is harmful or unjustified.",
    };
  }
  if (/^(This House opposes|THO\b)/i.test(s)) {
    return {
      code: "THO",
      label: "Opposition / Rejection",
      burden:
        "Government argues against the stated trend or actor; Opposition defends its legitimacy or net benefits.",
    };
  }
  return null;
}

export type RoleGuide = {
  role: string;
  team: string;
  summary: string;
  duties: string[];
  avoid: string;
};

const AP_ROLE_GUIDES: RoleGuide[] = [
  {
    role: "Prime Minister (PM)",
    team: "Government · 1st Speaker",
    summary: "Opens the debate and establishes Government's case.",
    duties: [
      "Define important terms fairly and explain Government's policy/model if relevant.",
      "Establish what Government must prove to win and divide arguments with DPM.",
      "Present Government's first substantive arguments clearly.",
    ],
    avoid: "Avoid vague definitions or unfair squirreling that restricts the debate.",
  },
  {
    role: "Leader of Opposition (LO)",
    team: "Opposition · 1st Speaker",
    summary: "Challenges PM's opening and builds Opposition's own case.",
    duties: [
      "Rebut PM's arguments and challenge any unfair definition/model where needed.",
      "Explain why Opposition disagrees on principle or outcomes.",
      "Present Opposition's substantive arguments and split with DLO.",
    ],
    avoid: "Do not only criticize Government without presenting an Opposition case.",
  },
  {
    role: "Deputy Prime Minister (DPM)",
    team: "Government · 2nd Speaker",
    summary: "Defends PM, rebuts LO, and completes Government's substantive case.",
    duties: [
      "Respond to LO's attacks and repair any weakened Government mechanisms.",
      "Present the remaining Government arguments assigned to you.",
      "Show why Government still wins the central disagreements.",
    ],
    avoid: "Do not merely repeat PM's speech without advancing the case.",
  },
  {
    role: "Deputy Leader of Opposition (DLO)",
    team: "Opposition · 2nd Speaker",
    summary: "Clashes with both Government speakers and completes Opposition's case.",
    duties: [
      "Rebut PM and DPM while defending LO's core arguments.",
      "Develop Opposition's remaining substantive arguments.",
      "Explain why Opposition's explanation is more persuasive overall.",
    ],
    avoid: "Do not ignore DPM's new responses or simply echo LO.",
  },
  {
    role: "Government Whip (GW)",
    team: "Government · 3rd Speaker",
    summary: "Rebuttal, clash comparison, and summarization for Government.",
    duties: [
      "Organize the debate into 2–3 decisive clashes.",
      "Rebut Opposition's strongest arguments and defend Government's case.",
      "Weigh why Government wins the most important clashes.",
    ],
    avoid: "Do not introduce completely new independent substantive arguments.",
  },
  {
    role: "Opposition Whip (OW)",
    team: "Opposition · 3rd Speaker",
    summary: "Final substantive speech: comparative rebuttal and clash weighing.",
    duties: [
      "Identify the key clashes and tear down Government's strongest claims.",
      "Defend Opposition's earlier case and compare relative impacts.",
      "Explain clearly why Opposition wins the debate overall.",
    ],
    avoid: "Do not introduce brand-new independent arguments late in the round.",
  },
  {
    role: "Opposition Reply",
    team: "Opposition · 4-min Reply (1st or 2nd Speaker only)",
    summary: "Comparative summary of the whole debate from Opposition's perspective.",
    duties: [
      "Compare 2–3 central clashes and show why Opposition won them.",
      "Weigh which impacts mattered most to the judge's decision.",
      "No POIs are permitted during Reply speeches.",
    ],
    avoid: "Whip cannot deliver Reply; introduce zero new substantive arguments.",
  },
  {
    role: "Government Reply",
    team: "Government · 4-min Reply (1st or 2nd Speaker only)",
    summary: "Final comparative wrap-up explaining why Government wins the round.",
    duties: [
      "Synthesize the key clashes and respond to Opposition Reply's framing.",
      "Demonstrate why Government's case stands tallest after all rebuttals.",
      "No POIs are permitted during Reply speeches.",
    ],
    avoid: "Whip cannot deliver Reply; introduce zero new substantive arguments.",
  },
];

const BP_ROLE_GUIDES: RoleGuide[] = [
  {
    role: "Prime Minister (PM)",
    team: "Opening Government (OG)",
    summary: "Opens the chamber and establishes OG's case.",
    duties: [
      "Define the motion fairly, frame the central issue, and explain OG's model/stance.",
      "Deliver OG's opening arguments and divide responsibilities with DPM.",
      "Build a resilient case that still stands against both closing teams.",
    ],
    avoid: "Avoid shallow claims that leave room for CG to out-analyze you.",
  },
  {
    role: "Leader of Opposition (LO)",
    team: "Opening Opposition (OO)",
    summary: "Responds to PM and establishes OO's contribution to the entire room.",
    duties: [
      "Rebut PM and challenge unfair definitions only if necessary.",
      "Present OO's core arguments against the motion.",
      "Engage the whole room — remember both closing teams will compete too.",
    ],
    avoid: "Do not debate only PM while leaving major Opposition territory untouched.",
  },
  {
    role: "Deputy Prime Minister (DPM)",
    team: "Opening Government (OG)",
    summary: "Defends OG against LO and completes Opening Government's case.",
    duties: [
      "Directly rebut LO and rebuild any attacked PM arguments.",
      "Present OG's remaining substantive arguments with clear impacts.",
      "Lock in OG's relevance so it outranks OO, CG, and CO.",
    ],
    avoid: "Do not duplicate PM without adding new analysis or strong rebuttal.",
  },
  {
    role: "Deputy Leader of Opposition (DLO)",
    team: "Opening Opposition (OO)",
    summary: "Completes Opening Opposition's substantive case.",
    duties: [
      "Rebut DPM and PM while reinforcing LO's case.",
      "Deliver OO's remaining substantive material and weigh impacts.",
      "Establish why OO beats OG and sets a high bar for Closing teams.",
    ],
    avoid: "Do not neglect defending LO's strongest material under DPM attack.",
  },
  {
    role: "Member of Government (MG)",
    team: "Closing Government (CG)",
    summary: "Delivers Closing Government's distinctive Extension.",
    duties: [
      "Rebut Opposition (OO) while staying consistent with OG (do not knife OG).",
      "Present a meaningful, distinctive Extension (new angle, deeper mechanism, or key context).",
      "Prove why CG's extension is more decisive than OG's material.",
    ],
    avoid: "Never merely repeat OG — without a distinct extension, CG cannot outrank OG.",
  },
  {
    role: "Member of Opposition (MO)",
    team: "Closing Opposition (CO)",
    summary: "Delivers Closing Opposition's distinctive Extension.",
    duties: [
      "Engage Government (especially CG's new extension and OG's strongest clash).",
      "Present a substantial, distinct Opposition Extension beyond OO.",
      "Prove why CO's contribution outweighs all three other teams.",
    ],
    avoid: "Do not just add a minor example to OO or ignore CG's extension.",
  },
  {
    role: "Government Whip (GW)",
    team: "Closing Government (CG)",
    summary: "Defends CG's extension and compares all four teams.",
    duties: [
      "Defend MG's extension against MO and rebut both OO and CO.",
      "Compare the key clashes and explain why CG beats OG, OO, and CO.",
      "Crystallize the debate around CG's decisive contribution.",
    ],
    avoid: "Do not introduce major new independent arguments in the Whip speech.",
  },
  {
    role: "Opposition Whip (OW)",
    team: "Closing Opposition (CO)",
    summary: "Closes the entire BP chamber with comparative weighing.",
    duties: [
      "Defend MO's extension, answer GW, and weigh the central clashes.",
      "Show clearly why CO deserves 1st over OO, OG, and CG.",
      "Stay substantive and comparative — BP has no separate reply speech.",
    ],
    avoid: "Do not introduce major new arguments or treat this like an AP reply.",
  },
];

export function roleGuideFor(f: number, slotIndex: number): RoleGuide | null {
  if (f === 1) return AP_ROLE_GUIDES[slotIndex] || null;
  if (f === 2) return BP_ROLE_GUIDES[slotIndex] || null;
  return null;
}

export const ALL_ROLE_GUIDES = {
  ap: AP_ROLE_GUIDES,
  bp: BP_ROLE_GUIDES,
};

export const AP_BP_COMPARISON = [
  ["Teams", "2 (Government vs. Opposition)", "4 (OG, OO, CG, CO — all compete separately)"],
  ["Speakers per team", "3 speakers", "2 speakers"],
  ["Total speeches", "6 × 7 min + 2 × 4 min replies", "8 × 7 min substantive (no replies)"],
  ["Prep time", "30 minutes (2 private lobbies)", "15 minutes (4 private rooms)"],
  ["POIs", "1:00–6:00 between opposing benches (none in replies)", "1:00–6:00 between opposite benches only (never same bench)"],
  ["Judging", "Winning team (Matter 40 / Manner 40 / Method 20)", "Independent 1st–4th rank (3/2/1/0 pts) + speaker scores"],
] as const;

export const DEBATE_GLOSSARY = [
  ["Motion", "The topic being debated (e.g. THW, THBT, THR)."],
  ["Bench", "A side of the chamber. In BP, each bench has two separate competing teams."],
  ["POI", "Point of Information — brief (~15s) question/comment during 1:00–6:00 from the opposite bench."],
  ["Protected time", "First minute (0:00–1:00) and final minute (6:00–7:00) of a 7-min speech where POIs are barred."],
  ["Definition & Model", "PM's fair framing of motion terms and how a policy will be implemented."],
  ["Rebuttal & Clash", "Direct engagement exposing flaws in opposing logic and weighing central disagreements."],
  ["Extension (BP)", "A meaningful, distinct contribution by Closing Government or Closing Opposition beyond their Opening team."],
  ["Reply speech (AP)", "4-minute closing comparison delivered by the 1st or 2nd speaker (never Whip), with no new arguments and no POIs."],
  ["Whip", "Final substantive speaker on a team/side focused on clash comparison and rebuttal rather than brand-new arguments."],
  ["Adjudicator", "Human judge evaluating persuasion, clashes, and role fulfilment."],
] as const;

export const COMMON_MISTAKES = {
  ap: [
    "PM gives an unclear or unfairly restrictive definition.",
    "LO only criticizes Government without building an Opposition case.",
    "Second speakers repeat their 1st speaker instead of developing new analysis.",
    "Whips introduce brand-new independent arguments instead of comparing clashes.",
    "Reply speakers introduce new arguments, repeat the Whip, or allow the Whip to speak Reply.",
    "Treating POIs as interruptions to avoid rather than opportunities to show mastery.",
  ],
  bp: [
    "Closing teams repeat Opening instead of bringing a distinct Extension.",
    "Teams assume sharing a bench means sharing a rank — OG & CG compete independently.",
    "Offering POIs to the other team on your own bench (only opposite-bench POIs are legal).",
    "Whips bring major new arguments instead of weighing the 4 teams' clashes.",
    "Ignoring the diagonal team on the opposing bench.",
    "Confusing quantity of points with depth of reasoning, impact, and responsiveness.",
  ],
};

export const PRE_ROUND_CHECKLIST = [
  "I know the motion, framing burden (THW / THBT / THR), and my assigned team.",
  "I know my speaker role, speaking order, and speech duration.",
  "I know the POI window (1:00–6:00) and protected time (first & last minute).",
  "My arguments connect Claim → Reasoning → Evidence → Impact.",
  "For AP: Reply speaker is 1st or 2nd speaker (never Whip); no POIs in Reply.",
  "For BP: Closing teams have a distinct Extension and all 4 teams are ranked 1st–4th.",
];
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
