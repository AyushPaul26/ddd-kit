import { ApplicationException } from '../../application/exceptions/application.exception.js';

/**
 * One problem with a request. `pointer` is a JSON Pointer into the body as a URI fragment (`#/items/0/sku`);
 * `parameter` names a query parameter. An issue about the whole body has the pointer `#`.
 */
export interface IRequestIssue {
  readonly detail: string;
  readonly pointer?: string;
  readonly parameter?: string;
}

/** The request body or query string is not valid. Carries every problem found, not only the first. */
export class InvalidRequestException extends ApplicationException<typeof InvalidRequestException.CODE> {
  static readonly CODE = 'INVALID_REQUEST';

  readonly issues: readonly IRequestIssue[];

  constructor(issues: readonly IRequestIssue[]) {
    super(
      InvalidRequestException.CODE,
      `The request is not valid: ${issues.length} ${issues.length === 1 ? 'problem' : 'problems'}`,
    );
    this.issues = Object.freeze(issues.map((issue) => Object.freeze({ ...issue })));
  }
}
