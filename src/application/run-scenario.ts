import type { ScenarioResult } from '../domain/result.js';
import { failed } from '../domain/result.js';
import type { Scenario, ScenarioContext } from '../domain/scenario.js';

export interface ScenarioRun {
  readonly scenarioId: string;
  readonly result: ScenarioResult;
  readonly durationMs: number;
}

/**
 * Runs one scenario and never throws: a crash becomes a `failed` result.
 * Duration comes from the Clock port, so tests stay deterministic.
 */
export async function runScenario(
  scenario: Scenario,
  context: ScenarioContext,
): Promise<ScenarioRun> {
  const startedAt = context.clock.now().getTime();

  let result: ScenarioResult;
  try {
    result = await scenario.run(context);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    result = failed(`scenario crashed: ${message}`);
  }

  return {
    scenarioId: scenario.id,
    result,
    durationMs: context.clock.now().getTime() - startedAt,
  };
}
