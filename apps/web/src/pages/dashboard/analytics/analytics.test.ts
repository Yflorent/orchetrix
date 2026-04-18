/**
 * Unit tests for the analytics dashboard. Designed to run with vitest/jest
 * once a test runner is wired in. Each assertion is independent so the file
 * also doubles as executable documentation of invariants.
 */
import { DEFAULT_LAYOUT } from "./use-layout.js";
import { WIDGET_REGISTRY, WIDGET_TYPES } from "./widget-registry.js";

type Test = { name: string; run: () => void };

const tests: Test[] = [];
function test(name: string, run: () => void) {
  tests.push({ name, run });
}

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(`assertion failed: ${message}`);
}

test("default layout includes the four required widget types", () => {
  const types = new Set(DEFAULT_LAYOUT.widgets.map((w) => w.type));
  for (const required of ["velocity", "throughput", "avg-time", "cost"] as const) {
    assert(types.has(required), `default layout missing ${required}`);
  }
});

test("widget registry has a component for every widget type", () => {
  for (const type of WIDGET_TYPES) {
    const def = WIDGET_REGISTRY[type];
    assert(def !== undefined, `missing registry entry for ${type}`);
    assert(typeof def.Component === "function", `Component missing for ${type}`);
    assert(def.label.length > 0, `label missing for ${type}`);
  }
});

export function runAnalyticsTests(): { passed: number; failed: Array<{ name: string; error: string }> } {
  const failed: Array<{ name: string; error: string }> = [];
  let passed = 0;
  for (const t of tests) {
    try {
      t.run();
      passed++;
    } catch (err) {
      failed.push({ name: t.name, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return { passed, failed };
}
