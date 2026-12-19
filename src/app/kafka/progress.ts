"use client";
import { useSyncExternalStore } from "react";

const KEY = "kafka-lab-progress-v1";
const listeners = new Set<() => void>();

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function useProgress() {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  let done: string[] = [];
  try {
    done = JSON.parse(raw);
  } catch {}

  const mark = (id: string) => {
    if (done.includes(id)) return;
    try {
      localStorage.setItem(KEY, JSON.stringify([...done, id]));
    } catch {}
    listeners.forEach((l) => l());
  };
  const clear = () => {
    try {
      localStorage.removeItem(KEY);
    } catch {}
    listeners.forEach((l) => l());
  };
  return { done, mark, clear };
}
