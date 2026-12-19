import Link from "next/link";
import { ArchitectureDiagram } from "./architecture";
import { files as offsetFiles } from "./kafka/offsets/code";
import { labs } from "./kafka/labs";
import { HeroDemo } from "./landing/hero-demo";
import { ContinueCard, CountUp, Reveal } from "./landing/motion";
import { VisitorCounter } from "./landing/visitor-counter";
import { patterns } from "./patterns/data";

const styles = `
@keyframes k-gradient { 0% { background-position: 0% 50% } 100% { background-position: 200% 50% } }
@keyframes k-float { 0%,100% { transform: translate3d(0,0,0) scale(1) } 50% { transform: translate3d(24px,-18px,0) scale(1.08) } }
@keyframes k-float2 { 0%,100% { transform: translate3d(0,0,0) scale(1) } 50% { transform: translate3d(-28px,20px,0) scale(1.1) } }
.k-shimmer { background: linear-gradient(90deg,#38bdf8,#a78bfa,#f472b6,#38bdf8); background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: k-gradient 6s linear infinite }
.k-blob1 { animation: k-float 11s ease-in-out infinite }
.k-blob2 { animation: k-float2 14s ease-in-out infinite }
@media (prefers-reduced-motion: reduce) { .k-shimmer, .k-blob1, .k-blob2 { animation: none } }
`;

const superpowers = [
  { icon: "▤", title: "A log, not a queue", body: "Records are appended to disk and kept. Many consumers read the same data at their own pace, and can rewind and replay it." },
  { icon: "⇅", title: "Scales by partitions", body: "Split a topic into partitions to spread writes and reads across brokers and consumers. The key keeps related events in order." },
  { icon: "⛨", title: "Survives failure", body: "Every partition is replicated. When a broker dies, an in-sync replica takes over, and with the right settings nothing is lost." },
];

const uses = [
  ["Messaging & decoupling", "Services publish events instead of calling each other, so producers and consumers scale and fail independently."],
  ["Activity & metrics tracking", "Clickstreams, page views and telemetry at very high volume, consumed by many teams."],
  ["Log aggregation", "Collect application and infrastructure logs into one durable pipeline before indexing or archiving."],
  ["Change data capture", "Stream database changes (Kafka Connect, Debezium) into search, caches and warehouses."],
  ["Stream processing", "Compute aggregates, joins and alerts in real time with Kafka Streams or Flink."],
  ["Event sourcing", "Keep the full history of state changes as the source of truth, and rebuild state by replaying it."],
];

const concepts = [
  ["Topic", "A named stream of records, like a table you only append to."],
  ["Partition", "An ordered log. Order is guaranteed per partition, and partitions are the unit of parallelism."],
  ["Offset", "A record's position in its partition. Consumers track their own offset, so they can replay history."],
  ["Broker", "A Kafka server that stores partitions and serves clients. A cluster is many brokers."],
  ["Producer", "Writes records to a topic. The key decides the partition, so the same key keeps its order."],
  ["Consumer group", "Consumers sharing a topic's work. Each partition is read by exactly one member."],
  ["Replication", "Each partition has a leader and followers. The in-sync replicas (ISR) take over if the leader fails."],
  ["KRaft", "Kafka's built-in Raft quorum for cluster metadata, replacing ZooKeeper in Kafka 4.0."],
];

const path = [
  "A producer sends a record with a key. The key is hashed to choose a partition.",
  "The record goes to that partition's leader broker, which appends it to its commit log.",
  "Followers fetch the record. Once the in-sync replicas have it, it is committed, and with acks=all the producer gets its acknowledgement.",
  "Consumers in a group poll from their last committed offset, and commit new offsets as they make progress.",
  "Records stay on disk for the retention period (or forever with compaction), whether or not they were read.",
];

const stats = [
  { to: labs.length, label: "interactive 3D labs" },
  { to: labs.reduce((n, l) => n + l.tasks.length, 0), label: "self-checking exercises" },
  { to: patterns.length, label: "integration patterns" },
  { to: patterns.length + offsetFiles.length, label: "Python code samples" },
];

const journey = [
  { step: "1", title: "Learn", body: "Get the model: topics, partitions, offsets, replication.", href: "#architecture", cta: "Read the architecture" },
  { step: "2", title: "Practice", body: "Route records, scale consumers, kill brokers, replay safely.", href: "/scenarios", cta: "Open the labs" },
  { step: "3", title: "Apply", body: "Request–reply, batch and streaming with ready Python code.", href: "/patterns", cta: "Browse patterns" },
];

export default function Landing() {
  return (
    <main className="overflow-x-clip">
      <style>{styles}</style>

      {/* ---------------------------------------------------------------- hero */}
      <section className="relative">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="k-blob1 absolute -left-24 -top-20 h-96 w-96 rounded-full bg-sky-500/20 blur-3xl" />
          <div className="k-blob2 absolute -right-20 top-10 h-96 w-96 rounded-full bg-violet-500/20 blur-3xl" />
        </div>

        <div className="mx-auto max-w-6xl px-5 pb-10 pt-14">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
              Apache Kafka · interactive course
            </span>
            <h1 className="mt-5 max-w-4xl text-4xl font-bold tracking-tight sm:text-6xl">
              Learn Apache Kafka by <span className="k-shimmer">watching it work</span>, then breaking it.
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-slate-400">
              Kafka is a distributed, durable log for streaming events. Skip the slides: send real events through 3D
              simulations, kill brokers, drown consumers in lag, and fix it all with production-grade Python.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/scenarios" className="rounded-full bg-sky-500 px-7 py-3 text-sm font-semibold text-slate-950 transition hover:scale-105 hover:bg-sky-400">
                Start the labs →
              </Link>
              <Link href="/patterns" className="rounded-full border border-slate-600 px-7 py-3 text-sm font-medium text-slate-100 transition hover:scale-105 hover:bg-slate-800">
                See Python patterns
              </Link>
            </div>
          </Reveal>

          <Reveal delay={0.15} className="mt-10 pb-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-2xl shadow-sky-950/40 backdrop-blur sm:p-6">
              <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium text-slate-300">Try it: a live Kafka topic with 3 partitions</span>
                <span>one consumer per partition</span>
              </div>
              <div className="overflow-x-auto pb-2">
                <HeroDemo />
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------------------------------------------------------------- stats */}
      <section className="border-y border-slate-800 bg-slate-900/40">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-5 py-8 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="text-center">
              <div className="text-4xl font-bold text-sky-300">
                <CountUp to={s.to} />
              </div>
              <div className="mt-1 text-sm text-slate-400">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5">
        {/* ---------------------------------------------------------------- what is kafka */}
        <section className="mt-16">
          <Reveal>
            <h2 className="text-2xl font-semibold">What is Apache Kafka?</h2>
            <p className="mt-3 max-w-3xl text-slate-400">
              Apache Kafka is an open-source event streaming platform. It stores streams of records in replicated,
              append-only logs, so many applications can publish events, read them at their own pace, and replay them
              later. It was created at LinkedIn and is now used for real-time data pipelines at companies of every size.
            </p>
          </Reveal>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {superpowers.map((s, i) => (
              <Reveal key={s.title} delay={i * 0.1}>
                <div className="group h-full rounded-xl border border-slate-800 bg-slate-900/50 p-5 transition duration-300 hover:-translate-y-1 hover:border-sky-500/60 hover:shadow-lg hover:shadow-sky-950/50">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/15 text-xl text-sky-300 transition group-hover:scale-110 group-hover:bg-sky-500/25">
                    {s.icon}
                  </div>
                  <h3 className="mt-4 font-medium">{s.title}</h3>
                  <p className="mt-1 text-sm text-slate-400">{s.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------------------------------------------------------------- uses */}
        <section className="mt-16">
          <Reveal>
            <h2 className="text-2xl font-semibold">What is Kafka used for?</h2>
          </Reveal>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {uses.map(([t, d], i) => (
              <Reveal key={t} delay={(i % 3) * 0.08}>
                <div className="h-full rounded-xl border border-slate-800 bg-slate-900/50 p-4 transition hover:border-slate-600">
                  <h3 className="font-medium">{t}</h3>
                  <p className="mt-1 text-sm text-slate-400">{d}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="mt-3 text-sm text-slate-500">
            Not a fit for: low-volume request/response APIs, per-message routing with complex rules, or work queues that
            need per-message acknowledgement and priorities.
          </p>
        </section>

        {/* ---------------------------------------------------------------- architecture */}
        <section id="architecture" className="mt-16 scroll-mt-20">
          <Reveal>
            <h2 className="text-2xl font-semibold">Architecture</h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-400">
              Producers write to topic partitions spread across a cluster of brokers. Each partition is replicated, with
              one leader serving reads and writes. Consumer groups read in parallel, and a controller quorum (KRaft)
              tracks cluster metadata and elects leaders.
            </p>
          </Reveal>
          <Reveal delay={0.1} className="mt-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <ArchitectureDiagram />
            </div>
          </Reveal>

          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <Reveal>
              <h3 className="font-medium">Life of a record</h3>
              <ol className="mt-3 space-y-3 text-sm text-slate-400">
                {path.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-xs font-semibold text-sky-300">
                      {i + 1}
                    </span>
                    {s}
                  </li>
                ))}
              </ol>
            </Reveal>
            <Reveal delay={0.1}>
              <h3 className="font-medium">Core concepts</h3>
              <dl className="mt-3 space-y-2 text-sm">
                {concepts.map(([t, d]) => (
                  <div key={t}>
                    <dt className="inline font-medium text-slate-200">{t}: </dt>
                    <dd className="inline text-slate-400">{d}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          </div>
        </section>

        {/* ---------------------------------------------------------------- journey */}
        <section className="mt-20">
          <Reveal>
            <h2 className="text-2xl font-semibold">Your path from zero to production-ready</h2>
          </Reveal>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {journey.map((j, i) => (
              <Reveal key={j.step} delay={i * 0.12}>
                <Link
                  href={j.href}
                  className="group relative block h-full overflow-hidden rounded-xl border border-slate-800 bg-slate-900/50 p-6 transition duration-300 hover:-translate-y-1 hover:border-sky-500/60"
                >
                  <span className="absolute -right-2 -top-6 text-9xl font-black text-slate-800/60 transition group-hover:text-sky-500/20">
                    {j.step}
                  </span>
                  <h3 className="relative text-lg font-semibold">{j.title}</h3>
                  <p className="relative mt-2 text-sm text-slate-400">{j.body}</p>
                  <span className="relative mt-4 inline-block text-sm text-sky-400 transition group-hover:translate-x-1">{j.cta} →</span>
                </Link>
              </Reveal>
            ))}
          </div>

          <Reveal className="mt-6">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {labs.map((l) => (
                <Link
                  key={l.id}
                  href={l.href}
                  className="rounded-lg border border-slate-800 bg-slate-900/40 p-4 text-sm transition hover:border-sky-500/60 hover:bg-slate-900"
                >
                  <div className="font-medium text-slate-100">{l.title}</div>
                  <div className="mt-1 text-xs text-slate-500">{l.summary}</div>
                </Link>
              ))}
            </div>
          </Reveal>
        </section>

        {/* ---------------------------------------------------------------- final CTA */}
        <section className="my-20">
          <Reveal>
            <ContinueCard />
          </Reveal>
        </section>

        {/* ---------------------------------------------------------------- visitor counter */}
        <div className="border-t border-slate-800 mt-20 pt-6 pb-10">
          <VisitorCounter />
        </div>
      </div>
    </main>
  );
}
