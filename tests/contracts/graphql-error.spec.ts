import { describe, expect, it } from 'vitest';

import { toProblemDetailsErrorFromGraphQL } from '../../src/presentation/index.js';
import { toCriteria, toGraphQLError } from '../../src/transport/graphql/index.js';
import { ErrorStatusRegistry } from '../../src/transport/index.js';

// The graphql subpath writes GraphQL errors and presentation reads them; they cannot import each
// other, so this contract test keeps both sides in step, through JSON as over HTTP.
describe('GraphQL error contract', () => {
  it('reads back which arguments of a request are not valid', () => {
    let caught: unknown;
    try {
      toCriteria({ filters: [{ field: 'age', operator: 'like', value: 18 }], pagination: { page: 2 } });
    } catch (error) {
      caught = error;
    }
    const body: unknown = JSON.parse(JSON.stringify({ errors: [toGraphQLError(caught, new ErrorStatusRegistry())] }));
    const error = toProblemDetailsErrorFromGraphQL(body, 200);

    expect(error).toMatchObject({ code: 'INVALID_REQUEST', status: 400, detail: 'The request is not valid: 2 problems' });
    expect(error.fieldErrors).toEqual({
      'filters[0].operator': ['unknown operator "like"'],
      'pagination.pageSize': ['required with page'],
    });
  });
});
