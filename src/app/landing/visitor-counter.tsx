"use client";
import { useEffect, useState } from "react";

export function VisitorCounter() {
  const [visitors, setVisitors] = useState<number | null>(null);

  useEffect(() => {
    // Get stored visitor count from localStorage and increment
    const getVisitors = () => {
      try {
        const stored = localStorage.getItem("kafka_visitor_count");
        const count = stored ? parseInt(stored) + 1 : 1;
        localStorage.setItem("kafka_visitor_count", count.toString());
        setVisitors(count);
      } catch (error) {
        // Fallback if localStorage not available
        setVisitors(1);
      }
    };

    getVisitors();
  }, []);

  if (visitors === null) {
    return null;
  }

  return (
    <div className="text-xs text-slate-500">
      {visitors.toLocaleString()} visitors
    </div>
  );
}
