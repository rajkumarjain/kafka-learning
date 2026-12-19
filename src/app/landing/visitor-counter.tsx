"use client";
import { useEffect, useState } from "react";

export function VisitorCounter() {
  const [visitors, setVisitors] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Increment visitor count
    const incrementVisitor = async () => {
      try {
        const response = await fetch("/api/visitors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        const data = await response.json();
        setVisitors(data.count);
      } catch (error) {
        console.error("Failed to fetch visitor count:", error);
        setVisitors(0);
      } finally {
        setLoading(false);
      }
    };

    incrementVisitor();
  }, []);

  if (loading) {
    return (
      <div className="text-xs text-slate-500 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-slate-600 animate-pulse" />
        Loading visitors...
      </div>
    );
  }

  return (
    <div className="text-xs text-slate-400 flex items-center gap-2">
      <span className="h-2 w-2 rounded-full bg-sky-500/60 animate-pulse" />
      {visitors?.toLocaleString() || "0"} visitors exploring Kafka
    </div>
  );
}
