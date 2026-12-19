"use client";
import { useEffect, useState } from "react";
import { Aside, Btn, Panel, SPLIT_CLASS } from "../kafka/ui";
import { Card, patterns } from "./data";
import { PatternScene, tagColors } from "./scene";

function DataCard({ card, fallback, tint }: { card?: Card; fallback: string; tint?: string }) {
  return (
    <div className="rounded-lg border bg-slate-950/60 p-3 text-xs" style={{ borderColor: tint ?? "#1e293b" }}>
      <div className="mb-2 font-medium text-slate-300">{card?.title ?? fallback}</div>
      {card ? (
        <dl className="space-y-1 font-mono">
          {card.rows.map(([k, v, hl]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="shrink-0 text-slate-500">{k}</dt>
              <dd className={`break-all text-right ${hl ? "font-semibold text-amber-300" : "text-slate-300"}`}>{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-slate-600">Appears as you step through the flow.</p>
      )}
    </div>
  );
}

export default function PatternsPage() {
  const [pid, setPid] = useState(patterns[0].id);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);

  const pat = patterns.find((p) => p.id === pid)!;
  const n = pat.steps.length;
  const current = step > 0 ? pat.steps[step - 1] : null;
  const colors = tagColors(pat.steps);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (step >= n) setPlaying(false);
      else setStep(step + 1);
    }, 2200);
    return () => clearTimeout(t);
  }, [playing, step, n]);

  const select = (id: string) => {
    setPid(id);
    setStep(0);
    setPlaying(false);
    setCopied(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pat.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <main className="mx-auto max-w-7xl px-5 py-8">
      <h1 className="text-2xl font-semibold">Kafka Patterns</h1>
      <p className="mt-1 max-w-3xl text-sm text-slate-400">
        Three ways to use the same log: request–reply, batch processing and event streaming. Step through each flow, then
        copy the matching <code className="rounded bg-slate-800 px-1">confluent-kafka</code> Python code.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        {patterns.map((p) => (
          <Btn key={p.id} active={p.id === pid} onClick={() => select(p.id)}>
            {p.name}
          </Btn>
        ))}
      </div>

      <div className={`mt-6 ${SPLIT_CLASS}`}>
        <div className="min-w-0 space-y-6">
          <Panel title={`${pat.name}: ${pat.tagline}`}>
            <PatternScene actors={pat.actors} steps={pat.steps} step={step} />

            {pat.legend && <p className="mt-1 text-xs text-slate-500">{pat.legend}</p>}
            {Object.entries(colors).length > 0 && (
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-400">
                {Object.entries(colors).map(([tag, hex]) => (
                  <span key={tag} className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-sm" style={{ background: hex }} />
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-3 min-h-20 rounded-lg border border-slate-800 p-3 text-sm text-slate-300">
              {current ? (
                <>
                  <span className="mr-2 font-medium text-sky-400">
                    Step {step}/{n}: {current.label}.
                  </span>
                  {current.detail}
                </>
              ) : (
                <span className="text-slate-500">Press Next or Play to follow a message through the system.</span>
              )}
            </div>

            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <DataCard card={current?.msg} fallback="Message in flight" tint={current?.tag ? colors[current.tag] : undefined} />
              <DataCard card={current?.state} fallback="State" />
            </div>

            <div className="mt-3 flex gap-2">
              <Btn disabled={step === 0} onClick={() => { setPlaying(false); setStep(step - 1); }}>Back</Btn>
              <Btn disabled={step === n} onClick={() => { setPlaying(false); setStep(step + 1); }}>Next</Btn>
              <Btn
                active={playing}
                onClick={() => {
                  if (!playing && step >= n) setStep(0);
                  setPlaying(!playing);
                }}
              >
                {playing ? "Pause" : "Play"}
              </Btn>
              <Btn onClick={() => { setPlaying(false); setStep(0); }}>Reset</Btn>
            </div>
          </Panel>

          <Panel title={`Python (confluent-kafka): ${pat.filename}`}>
            <div className="mb-2 flex justify-end">
              <Btn onClick={copy}>{copied ? "Copied ✓" : "Copy code"}</Btn>
            </div>
            <pre className="max-h-[560px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-5 text-slate-300">
              <code>{pat.code}</code>
            </pre>
            <p className="mt-2 text-xs text-slate-500">
              Run against a local broker on <code>localhost:9092</code>. Create the topics first, or enable
              <code> auto.create.topics.enable</code> for experiments.
            </p>
          </Panel>
        </div>

        <Aside>
          <Panel title="When to use it">
            <ul className="list-disc space-y-2 pl-5 text-sm text-slate-400">
              {pat.whenToUse.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </Panel>
          <Panel title="Trade-offs">
            <div className="space-y-3 text-sm">
              <ul className="space-y-1.5">
                {pat.tradeoffs.good.map((t) => (
                  <li key={t} className="flex gap-2 text-slate-400"><span className="text-emerald-400">+</span>{t}</li>
                ))}
              </ul>
              <ul className="space-y-1.5">
                {pat.tradeoffs.bad.map((t) => (
                  <li key={t} className="flex gap-2 text-slate-400"><span className="text-red-400">−</span>{t}</li>
                ))}
              </ul>
            </div>
          </Panel>
          <Panel title="Key settings">
            <dl className="space-y-2 text-sm">
              {pat.configs.map(([k, v]) => (
                <div key={k}>
                  <dt className="font-mono text-xs text-sky-300">{k}</dt>
                  <dd className="text-slate-400">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </Aside>
      </div>
    </main>
  );
}
