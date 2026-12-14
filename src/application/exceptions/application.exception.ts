export interface IApplicationExceptionOptions {
  cause?: unknown;
}

/**
 * Base for every application failure, such as a missing aggregate or a forbidden use case.
 * Same shape as `DomainException`: each subclass declares its code once as `static readonly CODE`
 * and passes it as `TCode`, so `error.code` is typed as that literal.
 */
export abstract class ApplicationException<TCode extends string = string> extends Error {
  readonly code: TCode;

  protected constructor(code: TCode, message: string, options: IApplicationExceptionOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = new.target.name;
    this.code = code;
  }
}
