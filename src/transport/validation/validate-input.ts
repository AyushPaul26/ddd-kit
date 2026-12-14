import { InvalidRequestException, type IRequestIssue } from '../errors/invalid-request.exception.js';
import type { IStandardIssue, IStandardSchemaV1, StandardOutput } from './standard-schema.js';

/** RFC 6901 escaping (`~` and `/`), then percent-encoding for the URI fragment form. */
const pointerToken = (segment: NonNullable<IStandardIssue['path']>[number]): string => {
  const key = typeof segment === 'object' ? segment.key : segment;
  return encodeURIComponent(String(key).replaceAll('~', '~0').replaceAll('/', '~1'));
};

const toRequestIssue = ({ message, path }: IStandardIssue): IRequestIssue => ({
  pointer: path === undefined || path.length === 0 ? '#' : `#/${path.map(pointerToken).join('/')}`,
  detail: message,
});

/**
 * Validates request input with any Standard Schema v1 schema, synchronous or asynchronous, and returns
 * its typed output. Rejects with `InvalidRequestException` carrying every issue, each with a JSON
 * Pointer to its field, so `toProblemDetails` answers 400 with the failing fields.
 */
export async function validateInput<TSchema extends IStandardSchemaV1>(
  schema: TSchema,
  input: unknown,
): Promise<StandardOutput<TSchema>> {
  const result = await schema['~standard'].validate(input);
  if (result.issues !== undefined) throw new InvalidRequestException(result.issues.map(toRequestIssue));
  return result.value as StandardOutput<TSchema>;
}
