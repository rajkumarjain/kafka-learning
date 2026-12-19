"use client";
import { useEffect, useRef, useState } from "react";

export function VisitorCounter() {
  const [visitors, setVisitors] = useState<number | null>(null);
  const hasRun = useRef(false);

  useEffect(() => {
    // Prevent running multiple times
    if (hasRun.current) return;
    hasRun.current = true;

    // Get stored visitor count from localStorage and increment
    try {
      const stored = localStorage.getItem("kafka_visitor_count");
      const count = stored ? parseInt(stored) + 1 : 1;
      localStorage.setItem("kafka_visitor_count", count.toString());
      setVisitors(count);
    } catch (error) {
      // Fallback if localStorage not available
      setVisitors(1);
    }
  }, []);

  if (visitors === null) {
    return null;
  }

  return (
    <div className="text-xs text-slate-500">
      Total visitors: <span className="font-semibold text-slate-300">{visitors.toLocaleString()}</span>
    </div>
  );
}
