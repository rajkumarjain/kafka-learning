import type { Item, PStep } from "./data";

const it = (tag: string, label: string): Item => ({ tag, label });
const A = (l = "A") => it("a1f3", l);
const B = (l = "B") => it("b27c", l);

/** rows: [name, value, highlight?] */
export const legends: Record<string, string> = {
  "request-reply": "Block colour = correlation_id. A request and its reply keep the same colour, so you can see which reply answers which request.",
  batch: "Block colour = page viewed (home / cart / pay). Labels are offsets. Grey blocks are already committed.",
  "event-streaming": "Block colour = page. Input labels are offsets, output labels are the running view count for that page. Grey = committed.",
};

/* ---------------------------------------------------------------- request-reply */
export const requestReplySteps: PStep[] = [
  {
    from: "client", to: "req", label: "Send request A", tag: "a1f3", badge: "corr a1f3",
    detail: "The client generates a correlation_id, stores a pending Future under it, and produces the request with correlation_id and reply_topic headers.",
    msg: {
      title: "Request A, produced",
      rows: [
        ["topic", "orders.requests"], ["partition / offset", "0 / 0"], ["key", "order-42"],
        ["value", '{"order_id":42,"sku":"ABC"}'],
        ["header correlation_id", "a1f3", true], ["header reply_topic", "orders.replies.client-1"],
      ],
    },
    state: { title: "Client: pending futures", rows: [["a1f3", "waiting…", true]] },
    topics: { req: { items: [A()] }, rep: { items: [] } },
  },
  {
    from: "client", to: "req", label: "Send request B (in flight)", tag: "b27c", badge: "corr b27c",
    detail: "A second call is made before the first returns. Each request has its own correlation_id, so replies can come back in any order and still be matched.",
    msg: {
      title: "Request B, produced",
      rows: [
        ["topic", "orders.requests"], ["partition / offset", "0 / 1"], ["key", "order-43"],
        ["value", '{"order_id":43,"sku":"XYZ"}'],
        ["header correlation_id", "b27c", true], ["header reply_topic", "orders.replies.client-1"],
      ],
    },
    state: { title: "Client: pending futures", rows: [["a1f3", "waiting…"], ["b27c", "waiting…", true]] },
    topics: { req: { items: [A(), B()] } },
  },
  {
    from: "req", to: "svc", label: "Service polls A", tag: "a1f3", badge: "corr a1f3",
    detail: "A consumer group of order-service instances reads the request topic. Each request goes to exactly one instance.",
    msg: {
      title: "poll() returned",
      rows: [
        ["topic", "orders.requests"], ["partition / offset", "0 / 0"], ["key", "order-42"],
        ["header correlation_id", "a1f3", true], ["header reply_topic", "orders.replies.client-1"],
      ],
    },
    state: { title: "Service: group order-service", rows: [["position", "1", true], ["committed offset", "0 (not yet)"]] },
  },
  {
    from: "svc", to: "svc", label: "Process A", tag: "a1f3", badge: "corr a1f3",
    detail: "The service does the work. Offsets are committed only after the reply is produced, so a crash means the request is retried (at-least-once).",
    msg: {
      title: "Business logic",
      rows: [["work", "reserve stock for order-42"], ["result", '{"order_id":42,"status":"CONFIRMED"}', true], ["correlation_id kept", "a1f3"]],
    },
    state: { title: "Service: group order-service", rows: [["position", "1"], ["committed offset", "0 (not yet)"]] },
  },
  {
    from: "svc", to: "rep", label: "Reply A", tag: "a1f3", badge: "corr a1f3",
    detail: "The service reads reply_topic from the request headers and produces the response there with the SAME correlation_id, then commits the request offset.",
    msg: {
      title: "Reply A, produced",
      rows: [
        ["topic", "orders.replies.client-1"], ["partition / offset", "0 / 0"], ["key", "order-42"],
        ["value", '{"order_id":42,"status":"CONFIRMED"}'],
        ["header correlation_id", "a1f3 (same as request)", true],
      ],
    },
    state: { title: "Service: group order-service", rows: [["position", "1"], ["committed offset", "1", true]] },
    topics: { rep: { items: [A("A")] } },
  },
  {
    from: "svc", to: "rep", label: "Process & reply B", tag: "b27c", badge: "corr b27c",
    detail: "Request B is handled the same way. Replies are not guaranteed to come back in request order, which is exactly why the correlation_id exists.",
    msg: {
      title: "Reply B, produced",
      rows: [
        ["topic", "orders.replies.client-1"], ["partition / offset", "0 / 1"], ["key", "order-43"],
        ["value", '{"order_id":43,"status":"CONFIRMED"}'],
        ["header correlation_id", "b27c (same as request)", true],
      ],
    },
    state: { title: "Service: group order-service", rows: [["position", "2"], ["committed offset", "2", true]] },
    topics: { rep: { items: [A("A"), B("B")] } },
  },
  {
    from: "rep", to: "client", label: "Match reply A", tag: "a1f3", badge: "corr a1f3",
    detail: "The client's reply consumer looks up the correlation_id in its pending map and completes the waiting Future.",
    msg: {
      title: "Reply consumer poll()",
      rows: [
        ["topic / offset", "orders.replies.client-1 / 0"], ["header correlation_id", "a1f3", true],
        ["lookup", "pending.get('a1f3') → Future"], ["action", "future.set_result(reply)"],
      ],
    },
    state: { title: "Client: pending futures", rows: [["a1f3", "completed ✓", true], ["b27c", "waiting…"]] },
  },
  {
    from: "rep", to: "client", label: "Match reply B", tag: "b27c", badge: "corr b27c",
    detail: "Both calls complete. A reply with an unknown id (late, or already timed out) would simply be dropped. If nothing arrives in time, the caller gets a TimeoutError.",
    msg: {
      title: "Reply consumer poll()",
      rows: [
        ["topic / offset", "orders.replies.client-1 / 1"], ["header correlation_id", "b27c", true],
        ["lookup", "pending.get('b27c') → Future"], ["action", "future.set_result(reply)"],
      ],
    },
    state: { title: "Client: pending futures", rows: [["a1f3", "completed ✓"], ["b27c", "completed ✓", true]] },
  },
];

/* ---------------------------------------------------------------- batch */
const day = (tags: string[]) => tags.map((t, i) => it(t, String(i)));
const EVENTS = ["home", "cart", "home", "pay", "home", "cart", "home", "pay"];

export const batchSteps: PStep[] = [
  {
    from: "prod", to: "topic", label: "Events accumulate", tag: "home", badge: "page=home",
    detail: "Producers write all day. Kafka retains the events on disk, so nothing needs to process them in real time.",
    msg: {
      title: "Latest record produced",
      rows: [
        ["topic", "page-views"], ["partition / offset", "0 / 7"], ["key", "user-17"],
        ["value", '{"page":"pay"}'], ["timestamp", "2026-12-15T01:58:12Z"],
      ],
    },
    state: { title: "Partition 0", rows: [["log-end offset", "8", true], ["committed (nightly-aggregator)", "0"], ["lag", "8 records"]] },
    topics: { topic: { items: day(EVENTS), committed: 0 } },
  },
  {
    from: "job", to: "job", label: "Scheduler fires",
    detail: "A cron/Airflow trigger starts the job. It joins a consumer group with auto-commit disabled and starts from its last committed offset.",
    msg: {
      title: "Job start",
      rows: [["trigger", "cron 0 2 * * *"], ["group.id", "nightly-aggregator"], ["enable.auto.commit", "false", true], ["starts at", "committed offset 0"]],
    },
    state: { title: "Partition 0", rows: [["log-end offset", "8"], ["committed", "0"], ["lag", "8 records", true]] },
  },
  {
    from: "topic", to: "job", label: "Consume a big batch", tag: "cart", badge: "8 records",
    detail: "consume(num_messages=N) pulls up to N records per call, and the job keeps going until every assigned partition reports end-of-partition.",
    msg: {
      title: "consume(num_messages=1000) returned",
      rows: [["records", "8"], ["offsets", "0 … 7"], ["PARTITION_EOF", "partition 0 @ offset 8", true], ["committed so far", "none"]],
    },
    state: { title: "Consumer position", rows: [["position", "8", true], ["committed", "0"], ["status", "uncommitted, in memory"]] },
  },
  {
    from: "job", to: "job", label: "Transform / aggregate",
    detail: "Group, join, deduplicate and aggregate the whole batch in memory. Larger batches mean fewer, more efficient downstream writes.",
    msg: { title: "aggregate(records)", rows: [["input", "8 records"], ["output", "3 rows (one per page)", true]] },
    state: { title: "In-memory totals", rows: [["home", "4", true], ["cart", "2"], ["pay", "2"]] },
  },
  {
    from: "job", to: "dw", label: "Bulk write", tag: "home", badge: "3 rows",
    detail: "Write once per batch in a single transaction or idempotent upsert, so a retry after a crash cannot double-count.",
    msg: {
      title: "One database transaction",
      rows: [["statement", "UPSERT daily_views × 3 rows"], ["idempotent", "ON CONFLICT (day, page) DO UPDATE", true], ["offsets committed?", "not yet"]],
    },
    state: { title: "Warehouse: daily_views", rows: [["home", "4", true], ["cart", "2", true], ["pay", "2", true]] },
  },
  {
    from: "job", to: "topic", label: "Commit offsets", tag: "pay", badge: "commit 8",
    detail: "Only AFTER the write succeeds, commit the offsets. A crash before this point re-reads the batch: at-least-once, which is safe because the write is idempotent.",
    msg: { title: "commit(asynchronous=False)", rows: [["partition 0", "committed offset 8", true], ["after", "warehouse write succeeded"]] },
    state: { title: "Partition 0", rows: [["log-end offset", "8"], ["committed", "8", true], ["lag", "0 ✓", true]] },
    topics: { topic: { items: day(EVENTS), committed: 8 } },
  },
];

/* ---------------------------------------------------------------- event streaming */
const IN = ["home", "cart", "home", "pay", "home"].map((t, i) => it(t, String(i)));

export const streamingSteps: PStep[] = [
  {
    from: "prod", to: "in", label: "Events stream in", tag: "home", badge: "page=home",
    detail: "Every click is published the moment it happens. The topic is an unbounded, ordered stream of facts.",
    msg: {
      title: "Record produced",
      rows: [
        ["topic", "page-views"], ["partition / offset", "0 / 4"], ["key", "user-17"],
        ["value", '{"page":"home"}'], ["timestamp (event time)", "12:00:41", true],
      ],
    },
    state: { title: "Input topic", rows: [["log-end offset", "5", true], ["committed", "0"]] },
    topics: { in: { items: IN, committed: 0 }, out: { items: [] } },
  },
  {
    from: "in", to: "proc", label: "Continuous consume", tag: "cart", badge: "5 records",
    detail: "The processor polls constantly with a tiny poll timeout, so end-to-end latency is milliseconds to seconds rather than hours.",
    msg: {
      title: "consume() returned",
      rows: [["records", "5"], ["offsets", "0 … 4"], ["isolation.level", "read_committed", true]],
    },
    state: { title: "Processor", rows: [["position", "5", true], ["committed", "0"], ["transaction", "open (tx-1)"]] },
  },
  {
    from: "proc", to: "state", label: "Update window", tag: "home", badge: "home → 3",
    detail: "It keeps state, here a count per page per 1-minute tumbling window. Kafka Streams and Flink keep this in RocksDB backed by a changelog topic.",
    msg: {
      title: "Event handled",
      rows: [["event", "home @ 12:00:41"], ["window", "12:00 – 12:01 (tumbling 60s)"], ["state key", "(12:00, home)", true], ["new value", "3"]],
    },
    state: { title: "Window 12:00 state", rows: [["home", "3", true], ["cart", "1"], ["pay", "1"]] },
  },
  {
    from: "proc", to: "out", label: "Emit result (transaction)", tag: "home", badge: "home = 3",
    detail: "Updated counts are produced to an output topic inside a transaction that also commits the input offsets, giving exactly-once consume-transform-produce.",
    msg: {
      title: "Output record, produced",
      rows: [
        ["topic", "views-per-minute"], ["key", "home"],
        ["value", '{"window_start":"12:00","page":"home","views":3}', true], ["transaction", "tx-1"],
      ],
    },
    state: {
      title: "Transaction tx-1",
      rows: [["produced", "3 records"], ["offsets sent", "page-views 0 → 5", true], ["commit_transaction", "✓ atomic", true]],
    },
    topics: {
      in: { items: IN, committed: 5 },
      out: { items: [it("home", "3"), it("cart", "1"), it("pay", "1")] },
    },
  },
  {
    from: "out", to: "dash", label: "Live consumers", tag: "home", badge: "home = 3",
    detail: "Any number of downstream consumers (dashboards, alerting, a search index) read the derived stream independently, at their own pace.",
    msg: {
      title: "Dashboard consumer (read_committed)",
      rows: [["topic", "views-per-minute"], ["key", "home"], ["views", "3", true], ["latency from click", "≈ seconds"]],
    },
    state: { title: "Dashboard: latest per page", rows: [["home", "3", true], ["cart", "1"], ["pay", "1"]] },
  },
];
