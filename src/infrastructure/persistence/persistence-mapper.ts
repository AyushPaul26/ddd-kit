/**
 * Contract that converts an aggregate to and from the model that persistence stores.
 * The aggregate is never the stored model: `toPersistence` flattens the aggregate into
 * the stored shape and `toDomain` reconstitutes the aggregate from it (ADR-0015).
 */
export interface IPersistenceMapper<TAggregate, TModel> {
  toDomain(model: TModel): TAggregate;
  toPersistence(aggregate: TAggregate): TModel;
}