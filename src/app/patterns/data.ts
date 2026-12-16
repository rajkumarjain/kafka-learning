import { batchSteps, legends, requestReplySteps, streamingSteps } from "./flows";

export type Kind = "client" | "topic" | "service" | "store" | "consumer";
export type Actor = { id: string; label: string; kind: Kind; x: number; y: number };
export type Item = { tag: string; label: string };
export type TopicState = { items: Item[]; committed?: number };
export type Row = [string, string] | [string, string, boolean];
export type Card = { title: string; rows: Row[] };
export type PStep = {
  from: string;
  to: string;
  label: string;
  detail: string;
  tag?: string;
  badge?: string;
  msg?: Card;
  state?: Card;
  topics?: Record<string, TopicState>;
};
export type Pattern = {
  id: string;
  name: string;
  tagline: string;
  legend?: string;
  actors: Actor[];
  steps: PStep[];
  whenToUse: string[];
  tradeoffs: { good: string[]; bad: string[] };
  configs: [string, string][];
  filename: string;
  code: string;
};

/* ------------------------------------------------------------------ */

const requestReply: Pattern = {
  id: "request-reply",
  name: "Request–Reply",
  tagline: "Synchronous-feeling calls over an asynchronous log, matched by correlation id.",
  actors: [
    { id: "client", label: "Client", kind: "client", x: 0, y: 40 },
    { id: "req", label: "orders.requests", kind: "topic", x: 90, y: 0 },
    { id: "svc", label: "Order service", kind: "service", x: 240, y: 40 },
    { id: "rep", label: "orders.replies.client-1", kind: "topic", x: 90, y: 90 },
  ],
  steps: requestReplySteps,
  whenToUse: [
    "You already run Kafka and need a call that must also be durable, replayable or observable.",
    "The request needs to be load-balanced across many service instances by a consumer group.",
    "The caller can tolerate tens to hundreds of milliseconds of extra latency.",
  ],
  tradeoffs: {
    good: [
      "Requests are durable: they survive a service restart.",
      "Natural load balancing and back-pressure through consumer groups.",
      "Every request and reply is auditable and replayable.",
    ],
    bad: [
      "Higher latency than HTTP or gRPC (produce, replicate, poll, produce, poll).",
      "You must build timeouts, retries and idempotency yourself.",
      "Needs a reply topic per client instance, or a shared one with filtering.",
      "For a plain synchronous API call, REST or gRPC is usually simpler.",
    ],
  },
  configs: [
    ["correlation_id header", "Links a reply to its request."],
    ["reply_topic header", "Tells the service where to answer."],
    ["enable.auto.commit=false", "Commit only after the reply is sent."],
    ["auto.offset.reset=latest", "Reply consumer must not replay old replies (wait for partition assignment first)."],
  ],
  filename: "request_reply.py",
  code: `# pip install confluent-kafka
import json
import threading
import uuid
from concurrent.futures import Future

from confluent_kafka import Consumer, Producer

BOOTSTRAP = "localhost:9092"
REQUEST_TOPIC = "orders.requests"


# ---------------------------------------------------------------- client
class KafkaRequestReply:
    """Sends a request and blocks until the matching reply arrives."""

    def __init__(self):
        # One reply topic per client instance (create it beforehand, or enable auto-create).
        self.reply_topic = f"orders.replies.{uuid.uuid4().hex[:8]}"
        self.pending: dict[str, Future] = {}
        self.ready = threading.Event()

        self.producer = Producer({
            "bootstrap.servers": BOOTSTRAP,
            "enable.idempotence": True,
        })
        self.consumer = Consumer({
            "bootstrap.servers": BOOTSTRAP,
            "group.id": f"reply-{self.reply_topic}",
            "auto.offset.reset": "latest",
            "enable.auto.commit": True,
        })
        self.consumer.subscribe(
            [self.reply_topic],
            on_assign=lambda consumer, partitions: self.ready.set(),
        )
        threading.Thread(target=self._poll_replies, daemon=True).start()
        # Do not send requests until we are really subscribed, or we could miss the reply.
        self.ready.wait(timeout=15)

    def _poll_replies(self):
        while True:
            msg = self.consumer.poll(0.2)
            if msg is None:
                continue
            if msg.error():
                print("reply consumer error:", msg.error())
                continue
            headers = dict(msg.headers() or [])
            corr_id = headers.get("correlation_id", b"").decode()
            future = self.pending.get(corr_id)
            if future and not future.done():
                future.set_result(json.loads(msg.value()))
            # Replies with an unknown id (late, or timed out) are simply dropped.

    def request(self, key: str, payload: dict, timeout: float = 5.0) -> dict:
        corr_id = uuid.uuid4().hex
        future: Future = Future()
        self.pending[corr_id] = future
        self.producer.produce(
            REQUEST_TOPIC,
            key=key,  # same key -> same partition -> ordered per entity
            value=json.dumps(payload).encode(),
            headers=[
                ("correlation_id", corr_id.encode()),
                ("reply_topic", self.reply_topic.encode()),
            ],
        )
        self.producer.flush()
        try:
            return future.result(timeout=timeout)  # raises TimeoutError
        finally:
            self.pending.pop(corr_id, None)


# --------------------------------------------------------------- service
def run_service():
    consumer = Consumer({
        "bootstrap.servers": BOOTSTRAP,
        "group.id": "order-service",
        "auto.offset.reset": "earliest",
        "enable.auto.commit": False,  # commit only after replying
    })
    producer = Producer({"bootstrap.servers": BOOTSTRAP, "enable.idempotence": True})
    consumer.subscribe([REQUEST_TOPIC])
    try:
        while True:
            msg = consumer.poll(1.0)
            if msg is None:
                continue
            if msg.error():
                print("consumer error:", msg.error())
                continue

            headers = dict(msg.headers() or [])
            request = json.loads(msg.value())
            result = {"order_id": request["order_id"], "status": "CONFIRMED"}

            producer.produce(
                headers["reply_topic"].decode(),
                key=msg.key(),
                value=json.dumps(result).encode(),
                headers=[("correlation_id", headers["correlation_id"])],
            )
            producer.flush()
            consumer.commit(message=msg, asynchronous=False)
    finally:
        consumer.close()


if __name__ == "__main__":
    import sys

    if sys.argv[1:] == ["service"]:
        run_service()
    else:
        rpc = KafkaRequestReply()
        print(rpc.request("order-42", {"order_id": 42, "sku": "ABC"}))
`,
};

/* ------------------------------------------------------------------ */

const batch: Pattern = {
  id: "batch",
  name: "Batch Processing",
  tagline: "Let events pile up in the log, then process them in large, scheduled, restartable chunks.",
  actors: [
    { id: "prod", label: "Producers", kind: "client", x: 0, y: 40 },
    { id: "topic", label: "page-views", kind: "topic", x: 80, y: 40 },
    { id: "job", label: "Nightly batch job", kind: "service", x: 220, y: 40 },
    { id: "dw", label: "Data warehouse", kind: "store", x: 300, y: 100 },
  ],
  steps: batchSteps,
  whenToUse: [
    "Latency of minutes or hours is fine: nightly reports, billing runs, ML feature backfills.",
    "Downstream systems like warehouses prefer big bulk loads over many small writes.",
    "You want to reprocess history after fixing a bug, by resetting offsets or using a new group id.",
  ],
  tradeoffs: {
    good: [
      "High throughput and cheap: one big write replaces millions of tiny ones.",
      "Easy to reason about and retry. A batch is a unit of work.",
      "Reprocessing is just resetting offsets. The log is the source of truth.",
    ],
    bad: [
      "Results are stale until the next run.",
      "Retention must outlast the gap between runs, or unread data is deleted.",
      "A slow batch can exceed max.poll.interval.ms and trigger a rebalance.",
      "Output must be idempotent, because commit-after-write is at-least-once.",
    ],
  },
  configs: [
    ["enable.auto.commit=false", "You decide when a batch is done."],
    ["enable.partition.eof=true", "Tells you when you have caught up to the end."],
    ["max.poll.interval.ms", "Upper bound on time between polls. Raise it for slow batches."],
    ["fetch.min.bytes / fetch.max.bytes", "Larger fetches mean better throughput."],
    ["retention.ms", "Must be longer than the longest gap between runs."],
  ],
  filename: "batch_job.py",
  code: `# pip install confluent-kafka
import json
from collections import Counter

from confluent_kafka import Consumer, KafkaError, KafkaException

BOOTSTRAP = "localhost:9092"
TOPIC = "page-views"
MAX_BATCH = 1000


def aggregate(records):
    """Pure function: batch of Kafka messages -> {page: views}."""
    totals = Counter()
    for msg in records:
        event = json.loads(msg.value())
        totals[event["page"]] += 1
    return totals


def write_to_warehouse(totals: Counter):
    """Replace with a single DB transaction or an idempotent upsert, e.g.:

        INSERT INTO daily_views (day, page, views) VALUES (...)
        ON CONFLICT (day, page) DO UPDATE SET views = daily_views.views + EXCLUDED.views
    """
    print("writing", dict(totals))


def run_batch():
    consumer = Consumer({
        "bootstrap.servers": BOOTSTRAP,
        "group.id": "nightly-aggregator",
        "auto.offset.reset": "earliest",
        "enable.auto.commit": False,      # we commit manually, after the write
        "enable.partition.eof": True,     # tells us when a partition is fully read
    })

    assigned: set[int] = set()
    at_eof: set[int] = set()
    consumer.subscribe(
        [TOPIC],
        on_assign=lambda c, partitions: assigned.update(p.partition for p in partitions),
    )

    try:
        while True:
            messages = consumer.consume(num_messages=MAX_BATCH, timeout=5.0)

            records = []
            for msg in messages:
                if msg.error():
                    if msg.error().code() == KafkaError._PARTITION_EOF:
                        at_eof.add(msg.partition())
                        continue
                    raise KafkaException(msg.error())
                at_eof.discard(msg.partition())  # new data arrived after EOF
                records.append(msg)

            if records:
                write_to_warehouse(aggregate(records))
                # Commit AFTER the write succeeds -> at-least-once, safe because the write is idempotent.
                consumer.commit(asynchronous=False)

            if assigned and at_eof >= assigned:
                break  # caught up: the job is done until the next schedule
    finally:
        consumer.close()


if __name__ == "__main__":
    run_batch()
`,
};

/* ------------------------------------------------------------------ */

const streaming: Pattern = {
  id: "event-streaming",
  name: "Event Streaming",
  tagline: "Process every event continuously as it arrives, and publish results as a new stream.",
  actors: [
    { id: "prod", label: "Web apps", kind: "client", x: 0, y: 40 },
    { id: "in", label: "page-views", kind: "topic", x: 70, y: 40 },
    { id: "proc", label: "Stream processor", kind: "service", x: 190, y: 40 },
    { id: "state", label: "Window state", kind: "store", x: 190, y: 105 },
    { id: "out", label: "views-per-minute", kind: "topic", x: 260, y: 0 },
    { id: "dash", label: "Dashboard", kind: "consumer", x: 340, y: 60 },
  ],
  steps: streamingSteps,
  whenToUse: [
    "You need results within seconds: fraud detection, live metrics, alerting, recommendations.",
    "Data should flow to many consumers as it happens, with no nightly wait.",
    "You want derived streams (enrich, filter, aggregate, join) that are themselves reusable topics.",
  ],
  tradeoffs: {
    good: [
      "Low latency: results reflect the last few seconds.",
      "Exactly-once is possible with transactions.",
      "Derived topics can be shared by many consumers.",
    ],
    bad: [
      "Always-on infrastructure that you must monitor, scale and deploy.",
      "Stateful processing needs state stores, changelogs and careful recovery.",
      "Event time vs processing time, late and out-of-order data add real complexity.",
      "The Python client has no Kafka Streams. For heavy stateful work, use Flink, Kafka Streams or ksqlDB.",
    ],
  },
  configs: [
    ["transactional.id", "Enables transactions. Must be unique and stable per processor instance."],
    ["isolation.level=read_committed", "Downstream readers never see aborted output."],
    ["enable.idempotence=true", "Implied by transactions. Prevents duplicates on producer retry."],
    ["linger.ms / fetch.min.bytes", "Trade a little latency for throughput."],
  ],
  filename: "stream_processor.py",
  code: `# pip install confluent-kafka
import json
from collections import defaultdict

from confluent_kafka import Consumer, KafkaException, Producer

BOOTSTRAP = "localhost:9092"
IN_TOPIC = "page-views"
OUT_TOPIC = "views-per-minute"
WINDOW_SECONDS = 60

consumer = Consumer({
    "bootstrap.servers": BOOTSTRAP,
    "group.id": "views-per-minute",
    "auto.offset.reset": "earliest",
    "enable.auto.commit": False,            # offsets are committed inside the transaction
    "isolation.level": "read_committed",    # ignore other producers' aborted writes
})
producer = Producer({
    "bootstrap.servers": BOOTSTRAP,
    "transactional.id": "views-per-minute-processor-1",  # stable per instance
})

producer.init_transactions()
consumer.subscribe([IN_TOPIC])

# In-memory state. In production this must survive restarts: Kafka Streams/Flink back it
# with a RocksDB store plus a changelog topic. Here it is rebuilt by replaying the input.
counts: dict[tuple[int, str], int] = defaultdict(int)


def window_start(timestamp_ms: int) -> int:
    return (timestamp_ms // 1000 // WINDOW_SECONDS) * WINDOW_SECONDS


try:
    while True:
        messages = consumer.consume(num_messages=200, timeout=1.0)
        if not messages:
            continue

        producer.begin_transaction()
        try:
            for msg in messages:
                if msg.error():
                    raise KafkaException(msg.error())

                event = json.loads(msg.value())
                _, event_time_ms = msg.timestamp()   # event time = record timestamp
                key = (window_start(event_time_ms), event["page"])
                counts[key] += 1

                producer.produce(
                    OUT_TOPIC,
                    key=event["page"],
                    value=json.dumps({
                        "window_start": key[0],
                        "page": key[1],
                        "views": counts[key],
                    }).encode(),
                )

            # Output records and consumed offsets become visible atomically: exactly-once.
            producer.send_offsets_to_transaction(
                consumer.position(consumer.assignment()),
                consumer.consumer_group_metadata(),
            )
            producer.commit_transaction()
        except Exception:
            producer.abort_transaction()   # output is discarded, input offsets not advanced
            raise                          # restart the process so state is rebuilt from the log
finally:
    consumer.close()
`,
};

export const patterns: Pattern[] = [requestReply, batch, streaming].map((p) => ({ ...p, legend: legends[p.id] }));
