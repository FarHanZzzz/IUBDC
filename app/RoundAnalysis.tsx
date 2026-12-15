"use client";
import { chosen } from "./debate";
import { useEffect, useState, useRef } from "react";
import {
  Clock3,
  Flag,
  Landmark,
  Mic,
  Volume2,
  Download,
  Square,
  Gavel,
  Target,
  Check,
  X,
} from "lucide-react";
import {
  type Speech,
  type Round,
  clock,
  order,
  motions,
  formats,
  sides,
} from "./debate";
import { api, storage, say, silence, deviceAI } from "./media";

function onePlayer(element?: HTMLMediaElement) {
  document.querySelectorAll("audio").forEach((el) => {
    if (el !== element) el.pause();
  });
  silence();
}
function Playback({
  speech,
  synthetic,
}: {
  speech: Speech;
  synthetic: boolean;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const [url, set] = useState("");
  const [missing, missingClip] = useState(false);
  const [error, err] = useState("");
  useEffect(() => {
    let alive = true,
      objectUrl = "";
    if (speech.clip)
      storage(speech.clip)
        .then((b) => {
          if (!alive) return;
          if (b) {
            objectUrl = URL.createObjectURL(b);
            set(objectUrl);
          } else missingClip(true);
        })
        .catch(() => missingClip(true));
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      silence();
    };
  }, [speech.clip]);
  return (
    <article className="take">
      <div className="row spread">
        <strong>{speech.role}</strong>
        <small>{clock(speech.seconds)}</small>
      </div>
      {url && (
        <div className="row">
          <audio
            ref={ref}
            controls
            onPlay={(e) => onePlayer(e.currentTarget)}
            src={url}
          />
          <a
            download={"floorline-" + speech.clip}
            href={url}
            aria-label="Download speech"
          >
            <Download />
          </a>
        </div>
      )}
      {missing && <small>Recording missing on this device</small>}
      {synthetic && speech.text && (
        <button
          onClick={() => {
            onePlayer();
            say(speech.text).catch(() => err("Speech playback stopped."));
          }}
        >
          <Volume2 />
          Play virtual speech
        </button>
      )}
      {speech.text && (
        <details open={synthetic}>
          <summary>
            {synthetic ? "Virtual speaker script" : "Transcript"}
          </summary>
          <p>{speech.text}</p>
        </details>
      )}
      {speech.highlights?.map((h, i) => (
        <button
          className="stamp"
          key={i}
          disabled={!url}
          onClick={() => {
            if (!ref.current) return;
            ref.current.currentTime = Math.max(0, h.at - 4);
            ref.current
              .play()
              .catch(() => err("Use the player to replay this moment."));
          }}
        >
          <Gavel />
          {clock(h.at)} · {h.label}
        </button>
      ))}
      {speech.feedback && <p className="feedback">{speech.feedback}</p>}
      {error && <small>{error}</small>}
    </article>
  );
}

function Retry() {
  const rec = useRef<MediaRecorder | null>(null);
  const deadline = useRef(0);
  const active = useRef(false);
  const [clip, setClip] = useState("");
  const [left, time] = useState(60);
  const [err, warn] = useState("");
  const [mode, status] = useState("idle");
  useEffect(() => {
    active.current = true;
    const timer = setInterval(() => {
      if (rec.current?.state === "recording") {
        const t = Math.max(
          0,
          Math.ceil((deadline.current - Date.now()) / 1000),
        );
        time(t);
        if (!t) rec.current.stop();
      }
    }, 200);
    return () => {
      active.current = false;
      clearInterval(timer);
      if (rec.current?.state === "recording") rec.current.stop();
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip);
    },
    [clip],
  );
  async function start() {
    let stream: MediaStream | undefined;
    status("waiting");
    warn("");
    onePlayer();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      rec.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((t) => t.stop());
        if (!active.current) return;
        const sound = new Blob(chunks, { type: recorder.mimeType });
        if (sound.size) setClip(URL.createObjectURL(sound));
        else warn("No sound was captured. Try again.");
        status("idle");
      };
      recorder.start();
      deadline.current = Date.now() + 60000;
      time(60);
      status("live");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      warn("Recording unavailable. Check microphone permission and try again.");
      status("idle");
    }
  }
  return (
    <div className="retry">
      {mode === "live" ? (
        <button
          onClick={() => {
            if (rec.current?.state === "recording") rec.current.stop();
          }}
        >
          <Square />
          Stop · {clock(left)}
        </button>
      ) : (
        <button disabled={mode === "waiting"} onClick={start}>
          <Mic />
          {mode === "waiting"
            ? "Opening mic…"
            : clip
              ? "Try again"
              : "Record a 60s retry"}
        </button>
      )}
      {clip && mode === "idle" && (
        <div className="row">
          <audio
            controls
            src={clip}
            onPlay={(e) => onePlayer(e.currentTarget)}
          />
          <a href={clip} download="floorline-retry" aria-label="Download retry">
            <Download />
          </a>
        </div>
      )}
      <small>
        {err ||
          "Download your retry to keep it. Changing speeches or closing the review clears it."}
      </small>
    </div>
  );
}
const categories = ["strength", "gap", "rebuttal", "drill"] as const;
type Report = Partial<
  Record<(typeof categories)[number], { quote: string; advice: string }>
>;
const labels = {
  strength: "Argument strength",
  gap: "Logical gap",
  rebuttal: "Rebuttal coverage",
  drill: "Next drill",
};
const normalize = (t: string) => t.trim().replace(/\s+/g, " ").toLowerCase();
function Coach({
  speech,
  against,
  round,
}: {
  speech: Speech;
  against?: Speech;
  round: Round;
}) {
  const [report, show] = useState<Report>({});
  const [error, warn] = useState("");
  const [busy, setBusy] = useState(false);
  async function analyze() {
    warn("");
    setBusy(true);
    try {
      const result = await api("analysis", {
        motion: chosen(round.c).title,
        format: formats[round.c.f],
        selected: { role: speech.role, text: speech.text },
        opposing: against ? { role: against.role, text: against.text } : null,
      });
      const data = JSON.parse(result.text);
      const verified: Report = {};
      for (const k of categories) {
        const { quote, advice } = data[k] || {};
        const source = k === "rebuttal" ? against : speech;
        if (
          typeof quote === "string" &&
          normalize(quote).length >= 8 &&
          typeof advice === "string" &&
          advice.trim() &&
          source &&
          normalize(source.text).includes(normalize(quote))
        )
          verified[k] = { quote, advice };
      }
      if (!Object.keys(verified).length) throw Error();
      show(verified);
    } catch {
      warn(
        "Couldn’t verify feedback against these speeches. Review the recordings or try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="coach">
      <h3>AI analysis</h3>
      {categories.map(
        (k) =>
          report[k] && (
            <div key={k}>
              <strong>{labels[k]}</strong>
              <blockquote>“{report[k]!.quote}”</blockquote>
              <p>{report[k]!.advice}</p>
            </div>
          ),
      )}
      <small>
        {deviceAI
          ? "Analyse the selected text on this computer."
          : "Send the selected text to OpenAI for feedback."}{" "}
        Check each quote against the recording.
      </small>
      <button disabled={busy} onClick={analyze}>
        {busy ? "Reading speeches…" : "Analyze this exchange"}
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
const prompts = [
  [
    "Claim",
    "Could you state the speaker’s position in one sentence?",
    "Start with a single, contestable claim. Name who should act and what should change.",
  ],
  [
    "Reasoning",
    "Did they explain how the cause leads to the outcome?",
    "Find the largest jump in the argument. Add a sentence explaining who changes their behavior and why.",
  ],
  [
    "Support",
    "Did a concrete example support the reasoning?",
    "Use one concrete example. Walk through what happens under each side’s proposal.",
  ],
  [
    "Impact",
    "Did they explain why this outcome outweighs the alternative?",
    "Compare the scale, likelihood and reversibility of the two harms. Say which one should decide the debate.",
  ],
  [
    "Rebuttal",
    "Did they answer the chosen opponent’s strongest point?",
    "Restate the opposing claim fairly. Challenge its key assumption, then explain what changes if your challenge holds.",
  ],
];
type Marks = Record<string, boolean>;
export function RoundAnalysis({
  round,
  cloud,
  allowMic,
}: {
  round: Round;
  cloud: boolean;
  allowMic: boolean;
}) {
  const { log, c, verdict } = round;
  const key = "floorline:review:" + round.id;
  const planned = order(c.f, c.seconds);
  const bot = (s: Speech) =>
    s.synthetic ??
    (["Practice partner", "AI opponent"].includes(c.opponent) &&
      s.side !== c.side);
  const [index, pick] = useState(
    Math.max(
      0,
      log.findLastIndex((s) => s.side === c.side && !bot(s)),
    ),
  );
  const [prior, compare] = useState(-1);
  const [marks, setMarks] = useState<Marks>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "{}");
    } catch {
      return {};
    }
  });
  const [error, warn] = useState("");
  const seconds = log.reduce((n, s) => n + s.seconds, 0);
  const totals = sides.map((_, i) =>
    log.reduce((n, s) => n + (s.side === i ? s.seconds : 0), 0),
  );

  const selected = log[index];
  if (!selected) return <p>No speeches were saved for this round.</p>;
  const priorOptions = log
    .map((s, i) => i)
    .filter((i) => i < index && log[i].side !== selected.side);
  const earlier = priorOptions.includes(prior)
    ? prior
    : (priorOptions.at(-1) ?? -1);
  const rival = log[earlier];
  const names = prompts.map((_, i) =>
    i === 4 ? index + "-vs-" + earlier : index + "-" + i,
  );
  const rubric = rival ? prompts : prompts.slice(0, 4);
  const answered = rubric.filter(
    (_, i) => marks[names[i]] !== undefined,
  ).length;
  const weak = [4, 1, 3, 2, 0].find(
    (i) => rubric[i] && marks[names[i]] === false,
  );
  const cap = planned[index].duration;
  const drill =
    weak !== undefined
      ? prompts[weak][2]
      : selected.seconds < cap * 0.5
        ? "Use the remaining " +
          clock(cap - selected.seconds) +
          " to explain one causal link and compare both sides’ outcomes."
        : rival
          ? "Repeat the opposing claim in ten seconds. Spend thirty seconds answering it and twenty comparing the consequences."
          : "Give a one-minute case with a claim, a mechanism, an example and an impact.";
  function rate(i: number, value: boolean) {
    const next = { ...marks },
      id = names[i];
    if (next[id] === value) delete next[id];
    else next[id] = value;
    setMarks(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      warn("");
    } catch {
      warn("Review changes could not be saved on this device.");
    }
  }
  return (
    <div className="analysis">
      <div className="reviewHero">
        <small>
          {formats[c.f]} · {new Date(round.date).toLocaleDateString()}
        </small>
        <h2>{chosen(c).title}</h2>
        <div className="row">
          <Clock3 />
          {clock(seconds)} floor time <span>·</span> {log.length} of{" "}
          {planned.length} speeches
        </div>
      </div>
      <div className="balance">
        <div className="row spread">
          {sides.map((name, i) => (
            <strong key={i}>
              {name} · {clock(totals[i])}
            </strong>
          ))}
        </div>
        <div>
          <i style={{ width: (100 * totals[0]) / (seconds || 1) + "%" }} />
        </div>
        <small>
          Elapsed turn time includes pauses and points of information.
        </small>
      </div>
      {verdict && (
        <details className="ballot" open>
          <summary>{c.judge} · Decision</summary>
          <p>{verdict}</p>
        </details>
      )}
      <div className="reviewBody">
        <div className="turns">
          <h3>Speeches</h3>
          {log.map((s, i) => (
            <button
              key={i}
              className={"bench" + s.side}
              aria-pressed={index === i}
              onClick={() => {
                pick(i);
                compare(-1);
              }}
            >
              {s.side ? <Flag /> : <Landmark />}
              <div>
                {s.role}
                <small>
                  {bot(s) ? "Virtual · " : ""}
                  {clock(s.seconds)} / {clock(planned[i].duration)}
                </small>
                <span className="usage">
                  <i
                    style={{
                      width:
                        Math.min(100, (s.seconds / planned[i].duration) * 100) +
                        "%",
                    }}
                  />
                </span>
              </div>
            </button>
          ))}
        </div>
        <div className="exchange" key={index}>
          {rival && (
            <>
              <label>
                Earlier opposing speech
                <select
                  value={earlier}
                  onChange={(e) => compare(+e.target.value)}
                >
                  {priorOptions.map((i) => (
                    <option key={i} value={i}>
                      {i + 1}. {log[i].role}
                    </option>
                  ))}
                </select>
              </label>
              <Playback
                key={"prior" + earlier}
                speech={rival}
                synthetic={bot(rival)}
              />
            </>
          )}
          <Playback speech={selected} synthetic={bot(selected)} />
          <div className="row spread">
            <h3>Self-review</h3>
            <small>
              {answered} of {rubric.length} checked
            </small>
          </div>
          <small>
            Listen first, then mark what you heard. Tap again to clear.
          </small>
          {rubric.map(([name, q], i) => (
            <div className="criterion" key={name}>
              <div>
                <strong>{name}</strong>
                <p>{q}</p>
              </div>
              <div className="row">
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    className={v ? "yes" : "no"}
                    onClick={() => rate(i, v)}
                    aria-label={name + (v ? " present" : " needs work")}
                    aria-pressed={marks[names[i]] === v}
                  >
                    {v ? <Check /> : <X />}
                    {v ? "Yes" : "No"}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {error && <small>{error}</small>}
          {cloud && selected.text.trim() && (!rival || rival.text.trim()) && (
            <Coach
              key={earlier}
              speech={selected}
              against={rival}
              round={round}
            />
          )}
          <div className="assignment">
            <h3>
              <Target />
              {weak === 4
                ? "Missed rebuttal"
                : weak !== undefined
                  ? "Work on " + prompts[weak][0].toLowerCase()
                  : "Next practice"}
            </h3>
            <p>{drill}</p>
            {allowMic && <Retry />}
          </div>
        </div>
      </div>
    </div>
  );
}
