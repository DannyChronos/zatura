import { ConfigError } from './config.js';

/**
 * Any HTTP answer proves the server is up, including 404 or 405: only a
 * transport error means "unreachable". This is what produces exit code 2.
 */
export async function assertReachable(url: string, timeoutMs: number): Promise<void> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    await response.body?.cancel();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ConfigError(`server unreachable: ${url} (${message})`);
  }
}
