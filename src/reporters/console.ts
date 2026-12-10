import type { SuiteReport } from '../application/run-suite.js';
import type { Verdict } from '../domain/result.js';

const MARKS: Record<Verdict, string> = {
  passed: 'PASS',
  failed: 'FAIL',
  unverified: 'UNVR',
  skipped: 'SKIP',
};

export interface ReportInput {
  readonly provider: string;
  readonly target: string;
  readonly report: SuiteReport;
}

export function formatConsole(input: ReportInput): string {
  const lines = input.report.runs.map(
    (run) =>
      `${MARKS[run.result.verdict]}  ${run.scenarioId.padEnd(16)} ${String(run.durationMs).padStart(5)} ms  ${run.result.reason}`,
  );

  const summary =
    `${input.report.verdict.toUpperCase()} in ${input.report.durationMs} ms ` +
    `(${input.report.runs.length} scenarios)`;

  return [
    `zatura — ${input.provider} -> ${input.target}`,
    '',
    ...lines,
    '',
    summary,
  ].join('\n');
}