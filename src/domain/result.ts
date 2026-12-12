export type Verdict = 'passed' | 'failed' | 'unverified' | 'skipped';

export interface ScenarioResult {
  readonly verdict: Verdict;
  readonly reason: string;
}

export function passed(reason: string): ScenarioResult {
  return { verdict: 'passed', reason };
}

export function failed(reason: string): ScenarioResult {
  return { verdict: 'failed', reason };
}

export function unverified(reason: string): ScenarioResult {
  return { verdict: 'unverified', reason };
}

export function skipped(reason: string): ScenarioResult {
  return { verdict: 'skipped', reason };
}
