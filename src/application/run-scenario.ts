import type { ScenarioResult } from '../domain/result.js';
import { failed, unverified } from '../domain/result.js';
import type { Scenario, ScenarioContext } from '../domain/scenario.js';
import { prepareOrder } from '../domain/setup.js';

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
    const setupError = await prepareOrder(
      context,
      context.reference,
      scenario.settlement?.(context),
    );
    result =
      setupError === null
        ? await scenario.run(context)
        : unverified(`order setup failed, scenario not run: ${setupError}`);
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
