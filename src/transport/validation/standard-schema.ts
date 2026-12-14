// The Standard Schema v1 interface (https://standardschema.dev), copied as the spec allows so the kit
// has no runtime dependency. Flattened from the spec's namespace into plain types with the same shape,
// so any schema that implements the spec (Zod, Valibot, ArkType...) is accepted.

export interface IStandardPathSegment {
  readonly key: PropertyKey;
}

export interface IStandardIssue {
  readonly message: string;
  readonly path?: readonly (PropertyKey | IStandardPathSegment)[] | undefined;
}

export interface IStandardSuccessResult<TOutput> {
  readonly value: TOutput;
  readonly issues?: undefined;
}

export interface IStandardFailureResult {
  readonly issues: readonly IStandardIssue[];
}

export type IStandardResult<TOutput> = IStandardSuccessResult<TOutput> | IStandardFailureResult;

export interface IStandardSchemaV1<TInput = unknown, TOutput = TInput> {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (
      value: unknown,
      options?: { readonly libraryOptions?: Record<string, unknown> | undefined } | undefined,
    ) => IStandardResult<TOutput> | Promise<IStandardResult<TOutput>>;
    readonly types?: { readonly input: TInput; readonly output: TOutput } | undefined;
  };
}

/** The output type of a schema, as the spec's `StandardSchemaV1.InferOutput`. */
export type StandardOutput<TSchema extends IStandardSchemaV1> = NonNullable<TSchema['~standard']['types']>['output'];
