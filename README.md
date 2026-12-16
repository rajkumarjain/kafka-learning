# Kafka Explorer

An interactive course on Apache Kafka: a landing page, four hands-on 3D labs, a practice scenario, and three integration patterns with Python (`confluent-kafka`) code.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
npm run lint
```

## Routes

| Route | What it is |
|---|---|
| `/` | Landing page: live Kafka demo, definition, usage, architecture |
| `/scenarios` | Practical scenarios index with saved progress |
| `/kafka/partitions` | Lab 1: partitions and keys |
| `/kafka/consumer-groups` | Lab 2: consumer groups and rebalancing |
| `/kafka/replication` | Lab 3: replication and durability |
| `/kafka/offsets` | Lab 4: offset reset without data loss |
| `/kafka/practice/lag` | Practice: Black Friday lag |
| `/patterns` | Request–reply, batch and event-streaming patterns |

## Structure

```
src/app
  page.tsx, layout.tsx, globals.css, icon.svg
  landing/        hero demo and scroll/count animations
  scenarios/      scenario index
  patterns/       pattern data, step flows, isometric scene, page
  kafka/
    iso.tsx       isometric SVG primitives (projection + Box)
    scenes.tsx    3D scenes for each lab
    ui.tsx        shared lab UI (Shell, Panel, Tasks, Quiz, ...)
    labs.ts       lab registry; progress.ts saves exercise progress
    <lab>/        page.tsx plus a pure sim.ts engine per lab
```

Each lab's simulation is a pure TypeScript module (`sim.ts`), separate from its page, so it can be tested without React. Progress is stored in the browser's `localStorage`.
