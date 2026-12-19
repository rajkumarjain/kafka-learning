"use client";
import { useEffect, useState } from "react";
import { OffsetScene } from "../scenes";
import { Aside, Btn, Notes, Panel, Quiz, SPLIT_CLASS, Shell, Stat, Tasks } from "../ui";
import { cli, files } from "./code";
import {
  BAD_FROM, BAD_TO, DT, MAX_RECORDS, Policy, Sim, Strategy, deployFix, executeReset, isClean, makeSim,
  metrics, preview, setConsumers, setPolicy, tickSim, time, toggleHold, toggleIdempotent,
} from "./sim";

const STRATEGIES: { id: Strategy; label: string }[] = [
  { id: "earliest", label: "to-earliest" },
  { id: "latest", label: "to-latest" },
  { id: "offset", label: "to-offset" },
  { id: "shift", label: "shift-by" },
];

export default function OffsetLab() {
  const [s, setS] = useState<Sim>(makeSim);
  const [clock, setClock] = useState(true);
  const [strategy, setStrategy] = useState<Strategy>("offset");
  const [value, setValue] = useState(10);
  const [tab, setTab] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!clock) return;
    const id = setInterval(() => setS((x) => tickSim(x)), DT * 1000);
    return () => clearInterval(id);
  }, [clock]);

  const m = metrics(s);
  const pv = preview(s, strategy, strategy === "shift" ? -value : value);
  const eff = strategy === "shift" ? -value : value;
  const clean = isClean(s);
  const file = files[tab];

  const tasks = [
    { id: "see-error", text: "Try to execute a reset while the consumers are still running and read the error.", done: s.errors > 0 },
    { id: "lose-data", text: "Lose data on purpose: stop the consumers and reset to latest (or let retention delete the bad range).", done: m.loss > 0 },
    {
      id: "no-loss",
      text: "Recover with zero loss: every offset correctly processed exactly once, group caught up. Hint: stop, fix, protect retention, make the sink idempotent, preview, reset, start.",
      done: clean,
    },
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(file.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <Shell
      title="Lab 4: Offset Reset Without Data Loss"
      intro={`A bad deploy corrupted offsets ${BAD_FROM}-${BAD_TO} in the sink table. You must replay them while producers keep writing and retention keeps deleting old records. Reset the consumer group's offsets so nothing is lost and nothing is applied twice.`}
    >
      <div className={SPLIT_CLASS}>
        <div className="min-w-0 space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            <Stat label="Time" value={`${time(s).toFixed(0)}s`} />
            <Stat label="Group offset" value={String(s.pos)} />
            <Stat label="Lag" value={String(m.lag)} warn={m.lag > 8} />
            <Stat label="Corrupt rows" value={String(m.bad)} warn={m.bad > 0} />
            <Stat label="Lost / skipped" value={String(m.loss)} warn={m.loss > 0} />
            <Stat label="Double-applied" value={String(m.dups)} warn={m.dups > 0} />
          </div>

          <Panel title="Partition log and sink table">
            <OffsetScene recs={s.recs} logStart={s.logStart} pos={s.pos} target={s.consumersRunning ? null : pv.target} />
            <p className="text-xs text-slate-500">
              Log blocks: <span className="text-sky-300">blue</span> consumed · <span className="text-amber-300">amber</span> not yet consumed ·{" "}
              <span className="text-red-300">red</span> processed by the buggy code · <span className="text-violet-300">violet</span> skipped by a reset · dark red = deleted before it was correctly processed.
              The blue pillar appears while consumers are stopped and shows where the reset would land.
            </p>
            {clean && (
              <div className="mt-3 rounded-lg border border-emerald-600 bg-emerald-950/40 p-3 text-sm">
                <b>Clean recovery.</b> Every record is correct, once, and the group is caught up (offset {s.pos}/{MAX_RECORDS}).
              </div>
            )}
          </Panel>

          <Panel title="Controls">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-xs uppercase tracking-wide text-slate-500">Consumer group & code</h3>
                <div className="flex flex-wrap gap-2">
                  <Btn active={s.consumersRunning} onClick={() => setS(setConsumers(s, !s.consumersRunning))}>
                    {s.consumersRunning ? "Stop consumers" : "Start consumers"}
                  </Btn>
                  <Btn active={s.fixed} disabled={s.fixed} onClick={() => setS(deployFix(s))}>
                    {s.fixed ? "Fix deployed ✓" : "Deploy bug fix"}
                  </Btn>
                  <Btn active={s.idempotent} onClick={() => setS(toggleIdempotent(s))}>
                    Idempotent sink: {s.idempotent ? "on" : "off"}
                  </Btn>
                  <Btn active={s.holdRetention} onClick={() => setS(toggleHold(s))}>
                    Extend retention: {s.holdRetention ? "on" : "off"}
                  </Btn>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-xs text-slate-500">auto.offset.reset</span>
                  {(["latest", "earliest", "error"] as Policy[]).map((p) => (
                    <Btn key={p} active={s.policy === p} onClick={() => setS(setPolicy(s, p))}>{p}</Btn>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs uppercase tracking-wide text-slate-500">Reset offsets</h3>
                <div className="flex flex-wrap gap-2">
                  {STRATEGIES.map((st) => (
                    <Btn key={st.id} active={strategy === st.id} onClick={() => setStrategy(st.id)}>{st.label}</Btn>
                  ))}
                </div>
                {(strategy === "offset" || strategy === "shift") && (
                  <label className="flex items-center gap-3 text-xs text-slate-400">
                    {strategy === "offset" ? "offset" : "rewind by"}
                    <input type="range" min={0} max={strategy === "offset" ? s.recs.length : 30} value={value} onChange={(e) => setValue(+e.target.value)} className="flex-1" />
                    <span className="w-8 text-right text-slate-200">{strategy === "shift" ? `−${value}` : value}</span>
                  </label>
                )}
                <p className="rounded border border-slate-800 bg-slate-950/60 p-2 text-xs text-slate-300">
                  Dry run: offset {s.pos} → <b>{pv.target}</b>.{" "}
                  {pv.replay > 0 && <>{pv.replay} record(s) replayed. </>}
                  {pv.skipped > 0 ? <span className="text-red-400">{pv.skipped} unprocessed record(s) would be SKIPPED. </span> : pv.replay === 0 && "No records skipped or replayed. "}
                </p>
                <Btn onClick={() => setS(executeReset(s, strategy, eff))}>Execute reset</Btn>
              </div>
            </div>
            <div className="mt-4 flex gap-2 border-t border-slate-800 pt-3">
              <Btn onClick={() => setClock(!clock)}>{clock ? "Pause time" : "Resume time"}</Btn>
              <Btn onClick={() => { setS(makeSim()); setClock(true); }}>Reset scenario</Btn>
              <span className="self-center text-xs text-slate-500">Producers add a record every 0.5s. Retention deletes the oldest every 4s.</span>
            </div>
          </Panel>

          <Panel title="Event log">
            <ul className="space-y-1 font-mono text-xs text-slate-400">
              {s.log.map((l, i) => (
                <li key={i} className={`${i === 0 ? "text-slate-200" : ""} ${/ERROR|WARNING|crashed|lost|skipped/.test(l) ? "text-red-300" : ""}`}>{l}</li>
              ))}
            </ul>
          </Panel>

          <Panel title="Python (confluent-kafka)">
            <div className="flex flex-wrap items-center gap-2">
              {files.map((f, i) => (
                <Btn key={f.name} active={i === tab} onClick={() => { setTab(i); setCopied(false); }}>{f.name}</Btn>
              ))}
              <span className="flex-1" />
              <Btn onClick={copy}>{copied ? "Copied ✓" : "Copy code"}</Btn>
            </div>
            <p className="mt-2 text-xs text-slate-400"><b className="text-slate-200">{file.title}.</b> {file.blurb}</p>
            <pre className="mt-2 max-h-[560px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-5 text-slate-300"><code>{file.code}</code></pre>
            <details className="mt-3 text-xs text-slate-400">
              <summary className="cursor-pointer text-slate-300">Same thing with the stock Kafka CLI</summary>
              <pre className="mt-2 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 leading-5"><code>{cli}</code></pre>
            </details>
          </Panel>
        </div>

        <Aside>
          <Tasks lab="offsets" tasks={tasks} />
          <Notes>
            <p><b>The safe sequence.</b></p>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li><b>Buy time.</b> Raise <code>retention.ms</code> so the data you need to replay cannot be deleted while you work.</li>
              <li><b>Fix the bug first.</b> Otherwise the replay reproduces the corruption.</li>
              <li><b>Stop the whole group.</b> A reset needs an EMPTY group, and a live consumer overwrites your offsets on its next commit.</li>
              <li><b>Make the sink idempotent.</b> Key writes by (partition, offset) or a business key, so replaying overwrites instead of duplicating.</li>
              <li><b>Dry-run, then execute.</b> Choose <code>--to-datetime</code> or <code>--to-offset</code> just before the first bad record. Never <code>latest</code> to “get past” a problem.</li>
              <li><b>Start and watch lag</b> fall to zero, then verify the sink.</li>
            </ol>
            <p>
              <b>Even safer: replay in a new group.</b> Production keeps running and its offsets are never touched. Re-process only the bad window with the same idempotent writer.
            </p>
            <p>
              <b>Know the policy.</b> <code>auto.offset.reset</code> only applies when there is no valid committed offset.{" "}
              <code>latest</code> silently skips, <code>earliest</code> silently replays everything, and <code>error</code> fails loudly so a human decides.
            </p>
            <p>
              <b>Moving forward is data loss.</b> Resetting to an offset <i>after</i> the committed one skips unprocessed records, and resetting to a point older than log-start gets clamped because the data is already deleted.
            </p>
          </Notes>
        </Aside>
      </div>

      <Quiz
        lab="offsets"
        questions={[
          {
            q: "You must re-process the last 6 hours after a bug fix. What should you do first?",
            options: [
              "Reset the group to latest so it stops erroring",
              "Raise retention, fix the bug, stop all consumers, then dry-run a reset to a datetime",
              "Delete the consumer group so it starts fresh",
              "Restart the consumers; they will rewind on their own",
            ],
            answer: 1,
            why: "Protect the data, fix the logic, make the group EMPTY, then preview the reset before applying it.",
          },
          {
            q: "Why must the sink be idempotent before replaying?",
            options: [
              "Kafka deletes records after they are read twice",
              "Replaying re-delivers records already applied, so a non-idempotent sink would apply them twice",
              "Idempotence makes consumers faster",
              "It is required for the reset command to run",
            ],
            answer: 1,
            why: "Delivery after a rewind is at-least-once. Upserting by offset or business key makes repeats harmless.",
          },
          {
            q: "A group's committed offset points at deleted data and auto.offset.reset=latest. What happens?",
            options: [
              "The consumer replays from the start",
              "The consumer jumps to the end and silently skips every unprocessed record",
              "The broker recreates the missing data",
              "Nothing, committed offsets never expire",
            ],
            answer: 1,
            why: "latest skips straight to the log end. Use error for critical data so the failure is visible.",
          },
        ]}
      />
    </Shell>
  );
}
