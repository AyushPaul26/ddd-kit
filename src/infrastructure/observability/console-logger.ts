import type { ILogger, LogLevel } from '../../application/observability/logger.js';

/**
 * Console {@link ILogger} for the kit itself: the only logger that ships with it, in the same
 * spirit as the other minimal adapters — one process, no dependency, no buffering
 * ([ADR-0018](../../../docs/decisions/0018-observability-goes-through-logger-and-metrics-ports.md)).
 * Each entry is one line — `level message` followed by the fields as JSON — written to the
 * `console` method that matches the level. An application that wants winston, pino or anything
 * else connects it as another adapter of the application; the kit never depends on a logger.
 */
export class ConsoleLogger implements ILogger {
  log(level: LogLevel, message: string, fields?: Readonly<Record<string, unknown>>): void {
    const suffix = fields !== undefined && Object.keys(fields).length > 0 ? ` ${JSON.stringify(fields)}` : '';
    const line = `${level} ${message}${suffix}`;
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  }
}