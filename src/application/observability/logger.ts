/**
 * Port that receives the kit's log entries ([ADR-0018](../../../docs/decisions/0018-observability-goes-through-logger-and-metrics-ports.md)).
 * Application code and the bus middlewares record through this port, so an application connects
 * winston, pino or any other logger without the kit depending on it: the console logger ships with
 * the kit, and a real logger is another adapter of the application.
 */
export type LogLevel = 'info' | 'warn' | 'error';

export interface ILogger {
  /**
   * Records one entry at `level` with the human-readable `message` and optional structured
   * `fields`, so the entry stays machine-readable without the port fixing a format. Implementations
   * never throw for a log call: losing a log entry must not fail the operation being logged.
   */
  log(level: LogLevel, message: string, fields?: Readonly<Record<string, unknown>>): void;
}