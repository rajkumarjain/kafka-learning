export type LabMeta = {
  id: string;
  title: string;
  summary: string;
  href: string;
  tasks: string[]; // task ids, including "quiz"
  kind: "lab" | "practice";
};

export const labs: LabMeta[] = [
  {
    id: "partitions",
    title: "1. Partitions & Keys",
    summary: "How records are routed, why ordering is per-partition, and how hot keys skew a topic.",
    href: "/kafka/partitions",
    tasks: ["same-key", "null-key", "remap", "hot", "quiz"],
    kind: "lab",
  },
  {
    id: "groups",
    title: "2. Consumer Groups & Rebalancing",
    summary: "Partition assignment, idle consumers, and eager vs cooperative rebalance pauses.",
    href: "/kafka/consumer-groups",
    tasks: ["all-assigned", "idle", "coop", "spike", "quiz"],
    kind: "lab",
  },
  {
    id: "replication",
    title: "3. Replication & Durability",
    summary: "acks, ISR and min.insync.replicas. Kill brokers and see exactly when data is lost.",
    href: "/kafka/replication",
    tasks: ["lose-data", "survive", "reject", "offline", "quiz"],
    kind: "lab",
  },
  {
    id: "offsets",
    title: "4. Offset Reset Without Data Loss",
    summary: "A bad deploy corrupted records. Replay them safely: stop, fix, protect retention, dry-run, reset. Includes Python tooling.",
    href: "/kafka/offsets",
    tasks: ["see-error", "lose-data", "no-loss", "quiz"],
    kind: "lab",
  },
  {
    id: "lag",
    title: "Practice: Black Friday Lag",
    summary: "Traffic quadruples and one key is hot. Keep consumer lag under the SLA on a budget.",
    href: "/kafka/practice/lag",
    tasks: ["survive", "lean", "quiz"],
    kind: "practice",
  },
];
