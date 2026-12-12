import type { Verdict } from '../domain/result.js';
import type { Scenario, ScenarioContext } from '../domain/scenario.js';
import type { ScenarioRun } from './run-scenario.js';
import { runScenario } from './run-scenario.js';

export interface SuiteReport {
  readonly runs: readonly ScenarioRun[];
  readonly verdict: Verdict;
  readonly durationMs: number;
}

/**
 * `failed` beats `unverified`, which beats `passed`. Skipped scenarios never
 * fail a suite: only a run where nothing was executed is `skipped`.
 */
export function aggregateVerdict(verdicts: readonly Verdict[]): Verdict {
  if (verdicts.includes('failed')) return 'failed';
  if (verdicts.includes('unverified')) return 'unverified';
  if (verdicts.includes('passed')) return 'passed';
  if (verdicts.length === 0) return 'unverified';
  return 'skipped';
}

export async function runSuite(
  scenarios: readonly Scenario[],
  createContext: (scenario: Scenario) => ScenarioContext,
): Promise<SuiteReport> {
  const runs: ScenarioRun[] = [];

  // Sequential on purpose: scenarios share the server state, and order matters
  // for out-of-order / duplicate. Never Promise.all here.
  for (const scenario of scenarios) {
    runs.push(await runScenario(scenario, createContext(scenario)));
  }

  return {
    runs,
    verdict: aggregateVerdict(runs.map((run) => run.result.verdict)),
    durationMs: runs.reduce((total, run) => total + run.durationMs, 0),
  };
}
