import { VERSION } from '../version.js';
import type { ReportInput } from './console.js';

export function formatJson(input: ReportInput): string {
  return JSON.stringify(
    {
      tool: 'zatura',
      version: VERSION,
      provider: input.provider,
      target: input.target,
      verdict: input.report.verdict,
      durationMs: input.report.durationMs,
      scenarios: input.report.runs.map((run) => ({
        id: run.scenarioId,
        verdict: run.result.verdict,
        reason: run.result.reason,
        durationMs: run.durationMs,
      })),
    },
    null,
    2,
  );
}
