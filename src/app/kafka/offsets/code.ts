export type CodeFile = { name: string; title: string; blurb: string; code: string };

export const files: CodeFile[] = [
  {
    name: "reset_offsets.py",
    title: "Safe reset tool",
    blurb: "Dry-run by default. Refuses to run on an active group, to skip records, or to rewind past deleted data. Saves a backup of the old offsets first.",
    code: `# pip install "confluent-kafka>=2.3"
"""Reset a consumer group's committed offsets safely.

  # 1) preview (dry run is the default, nothing is changed)
  python reset_offsets.py --group orders-processor --topic orders \\
         --to-datetime 2026-12-15T09:38:00+00:00

  # 2) apply, after stopping every consumer in the group
  python reset_offsets.py --group orders-processor --topic orders \\
         --to-datetime 2026-12-15T09:38:00+00:00 --execute
"""
import argparse
import json
import sys
import time
from datetime import datetime, timezone

from confluent_kafka import (
    Consumer,
    ConsumerGroupState,
    ConsumerGroupTopicPartitions,
    TopicPartition,
)
from confluent_kafka.admin import AdminClient


def parse_args():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bootstrap", default="localhost:9092")
    ap.add_argument("--group", required=True)
    ap.add_argument("--topic", required=True)
    how = ap.add_mutually_exclusive_group(required=True)
    how.add_argument("--to-datetime", help="ISO-8601, e.g. 2026-12-15T09:38:00+00:00 (naive = UTC)")
    how.add_argument("--to-offset", type=int, help="same offset for every partition")
    how.add_argument("--shift-by", type=int, help="negative rewinds, relative to committed offset")
    ap.add_argument("--execute", action="store_true", help="actually write the new offsets")
    ap.add_argument("--allow-skip", action="store_true", help="allow moving FORWARD (skips records = data loss)")
    ap.add_argument("--allow-gap", action="store_true", help="allow a target older than the log start (data already deleted)")
    return ap.parse_args()


def committed(admin, group, topic, partitions):
    req = ConsumerGroupTopicPartitions(group, [TopicPartition(topic, p) for p in partitions])
    result = admin.list_consumer_group_offsets([req])[group].result()
    # A negative offset means "nothing committed yet".
    return {tp.partition: (tp.offset if tp.offset >= 0 else None) for tp in result.topic_partitions}


def main():
    args = parse_args()
    conf = {"bootstrap.servers": args.bootstrap}
    admin = AdminClient(conf)

    # 1. The group must be EMPTY. Resetting a live group is rejected by the broker, and
    #    a running consumer would just overwrite your new offsets on its next commit.
    state = admin.describe_consumer_groups([args.group])[args.group].result().state
    if state != ConsumerGroupState.EMPTY:
        sys.exit(f"Group '{args.group}' is {state.name}. Stop every consumer first.")

    # A throw-away consumer (own group, never commits) used only to look up watermarks/timestamps.
    probe = Consumer({**conf, "group.id": "offset-reset-probe", "enable.auto.commit": False})
    try:
        partitions = sorted(probe.list_topics(args.topic, timeout=10).topics[args.topic].partitions)
        current = committed(admin, args.group, args.topic, partitions)
        targets, forward, replay = {}, 0, 0

        print(f"{'partition':>9} {'low':>8} {'current':>8} {'target':>8} {'high':>8}  effect")
        for p in partitions:
            tp = TopicPartition(args.topic, p)
            low, high = probe.get_watermark_offsets(tp, timeout=10)
            cur = current.get(p) if current.get(p) is not None else low

            if args.to_datetime:
                dt = datetime.fromisoformat(args.to_datetime)
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                found = probe.offsets_for_times([TopicPartition(args.topic, p, int(dt.timestamp() * 1000))], timeout=10)[0].offset
                target = high if found < 0 else found  # no record at/after that time -> end of log
            elif args.to_offset is not None:
                target = args.to_offset
            else:
                target = cur + args.shift_by

            if target < low:
                if not args.allow_gap:
                    sys.exit(f"partition {p}: target {target} is older than log start {low}. Those records are already deleted (retention). Raise retention.ms sooner next time, or pass --allow-gap.")
                target = low
            target = min(target, high)

            targets[p] = target
            forward += max(0, target - cur)
            replay += max(0, cur - target)
            effect = f"replay {cur - target}" if target < cur else f"SKIP {target - cur}" if target > cur else "no change"
            print(f"{p:>9} {low:>8} {cur:>8} {target:>8} {high:>8}  {effect}")

        if forward and not args.allow_skip:
            sys.exit(f"Refusing: this moves offsets forward and would skip {forward} unprocessed records. Pass --allow-skip only if that is really intended.")

        backup = f"offsets-backup-{args.group}-{int(time.time())}.json"
        with open(backup, "w") as f:
            json.dump({"group": args.group, "topic": args.topic, "offsets": current}, f)
        print(f"\\nsaved current offsets to {backup} (use --to-offset per partition to roll back)")
        print(f"summary: {replay} record(s) will be re-processed, {forward} skipped")

        if not args.execute:
            print("DRY RUN: nothing changed. Re-run with --execute to apply.")
            return

        req = ConsumerGroupTopicPartitions(args.group, [TopicPartition(args.topic, p, o) for p, o in targets.items()])
        result = admin.alter_consumer_group_offsets([req])[args.group].result()
        for tp in result.topic_partitions:
            if tp.error is not None:
                sys.exit(f"failed for partition {tp.partition}: {tp.error}")
        print("offsets updated. Deploy the fixed consumer, then start it.")
    finally:
        probe.close()


if __name__ == "__main__":
    main()
`,
  },
  {
    name: "idempotent_consumer.py",
    title: "Replay-safe consumer",
    blurb: "Writes keyed by (topic, partition, offset), so replaying records overwrites instead of duplicating. Commits only after the write and fails loudly instead of silently skipping.",
    code: `# pip install confluent-kafka
import json
import sqlite3

from confluent_kafka import Consumer, KafkaError, KafkaException

BOOTSTRAP = "localhost:9092"
TOPIC = "orders"

db = sqlite3.connect("orders.db")
db.execute("""
CREATE TABLE IF NOT EXISTS order_results (
    topic TEXT, part INTEGER, offs INTEGER, order_id TEXT, total REAL,
    PRIMARY KEY (topic, part, offs)          -- the idempotency key
)""")


def apply(msg):
    order = json.loads(msg.value())
    total = round(sum(i["qty"] * i["price"] for i in order["items"]), 2)  # <- the fixed logic (v2)
    # UPSERT: replaying the same offset overwrites the wrong row instead of adding a second one.
    db.execute(
        """INSERT INTO order_results (topic, part, offs, order_id, total) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (topic, part, offs) DO UPDATE SET order_id = excluded.order_id, total = excluded.total""",
        (msg.topic(), msg.partition(), msg.offset(), order["id"], total),
    )
    db.commit()


consumer = Consumer({
    "bootstrap.servers": BOOTSTRAP,
    "group.id": "orders-processor",
    "enable.auto.commit": False,         # commit only AFTER the write succeeded
    # 'latest' silently skips records when offsets are lost or out of range, 'earliest'
    # silently replays everything. For critical data, crash instead and let a human decide.
    "auto.offset.reset": "error",
})
consumer.subscribe([TOPIC])

try:
    while True:
        msg = consumer.poll(1.0)
        if msg is None:
            continue
        if msg.error():
            if msg.error().code() == KafkaError._PARTITION_EOF:
                continue
            raise KafkaException(msg.error())  # includes _AUTO_OFFSET_RESET: investigate, don't skip
        apply(msg)
        consumer.commit(message=msg, asynchronous=False)
finally:
    consumer.close()
`,
  },
  {
    name: "replay_new_group.py",
    title: "Replay in a new group",
    blurb: "The safest option: leave the production group untouched and replay the bad window in a separate group, up to the end offsets captured at start.",
    code: `# pip install confluent-kafka
"""Re-process a time window without touching the production consumer group's offsets."""
from datetime import datetime, timezone

from confluent_kafka import Consumer, KafkaError, KafkaException, TopicPartition

BOOTSTRAP = "localhost:9092"
TOPIC = "orders"
REPLAY_GROUP = "orders-processor-replay-2026-12-15"   # new, throw-away group id
FROM = datetime(2026, 12, 15, 9, 38, tzinfo=timezone.utc)


def apply(msg):
    """Use the SAME idempotent upsert as the live consumer (see idempotent_consumer.py)."""
    ...


def replay():
    consumer = Consumer({
        "bootstrap.servers": BOOTSTRAP,
        "group.id": REPLAY_GROUP,
        "enable.auto.commit": False,
        "auto.offset.reset": "error",
    })
    try:
        partitions = list(consumer.list_topics(TOPIC, timeout=10).topics[TOPIC].partitions)

        # Where does the window start? offsets_for_times gives the first offset at/after the timestamp.
        ts_ms = int(FROM.timestamp() * 1000)
        starts = consumer.offsets_for_times([TopicPartition(TOPIC, p, ts_ms) for p in partitions], timeout=10)

        # Freeze the end of the replay NOW, so it terminates even while producers keep writing.
        ends = {tp.partition: consumer.get_watermark_offsets(tp, timeout=10)[1] for tp in starts}

        assignment, remaining = [], set()
        for tp in starts:
            start = ends[tp.partition] if tp.offset < 0 else tp.offset   # nothing after FROM
            assignment.append(TopicPartition(TOPIC, tp.partition, start))
            if start < ends[tp.partition]:
                remaining.add(tp.partition)
        consumer.assign(assignment)          # explicit offsets: no group rebalance involved

        while remaining:
            msg = consumer.poll(1.0)
            if msg is None:
                continue
            if msg.error():
                if msg.error().code() == KafkaError._PARTITION_EOF:
                    continue
                raise KafkaException(msg.error())
            if msg.offset() >= ends[msg.partition()]:
                remaining.discard(msg.partition())
                continue
            apply(msg)
            if msg.offset() + 1 >= ends[msg.partition()]:
                remaining.discard(msg.partition())
        print("replay finished")
    finally:
        consumer.close()


if __name__ == "__main__":
    replay()
`,
  },
];

export const cli = `# Same thing with the stock tooling. Stop the group's consumers first.
kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group orders-processor \\
  --topic orders --reset-offsets --to-datetime 2026-12-15T09:38:00.000 --dry-run      # preview
kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group orders-processor \\
  --topic orders --reset-offsets --to-datetime 2026-12-15T09:38:00.000 --execute

# Buy time first so retention cannot delete the data you are about to replay
kafka-configs.sh --bootstrap-server localhost:9092 --alter --entity-type topics \\
  --entity-name orders --add-config retention.ms=604800000`;
