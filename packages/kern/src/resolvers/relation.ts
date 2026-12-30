import type { FieldResolveContext, RelationResolverOptions } from "graphql-orm"
import { defineRelationResolver as _defineRelationResolver } from "graphql-orm"
import type { AnySelectQuery, RelatedQueryOf, RelationNameOf } from "kern-orm"

import type { KernOrmTypes } from "../orm/orm"

import type { FieldTransform, KernFieldResolver } from "./field"

/** The type of the query of a field without a relation of its name, which tells how to fix the field. */
interface NotARelation<Names> {
  readonly "the table has no relation with the name of the field; pass the relation as `tableField`": Names
}

/**
 * The query of a relation.
 * It is a general query when the type of the query does not tell the relations, or when the name of the field is unknown and there is no `tableField`.
 * It is `NotARelation` when the name of the field is known, but the table has no such relation and there is no `tableField`.
 */
type RelatedQuery<
  Q extends AnySelectQuery,
  Field extends string,
  Relation extends RelationNameOf<Q>,
> = [Relation] extends [never]
  ? string extends Field
    ? AnySelectQuery
    : NotARelation<RelationNameOf<Q>>
  : RelatedQueryOf<Q, Relation>

/** Options of `r.relation` and `r.page` for a relation of the table of the query `Q`. */
export interface KernRelationResolverOptions<
  Q extends AnySelectQuery,
  Context,
  Field extends string,
  Relation extends RelationNameOf<Q>,
> extends Pick<RelationResolverOptions<KernOrmTypes, Context>, "filters"> {
  /** The relation, if its name differs from the GraphQL field. */
  tableField?: Relation
  /** Changes the query of the related table, such as to order or restrict its rows. */
  modify?: (
    query: RelatedQuery<Q, Field, Relation>,
    context: FieldResolveContext<KernOrmTypes, Context>,
  ) => AnySelectQuery
  /**
   * Post-process the loaded value, which has the fields that the client selected.
   * Return a new value or a promise.
   */
  transform?: FieldTransform<any, Context>
}

/** Creates a resolver that loads the related objects. */
export function defineRelationResolver<
  Q extends AnySelectQuery = AnySelectQuery,
  Context = unknown,
  Field extends string = string,
  Relation extends RelationNameOf<Q> = Extract<Field, RelationNameOf<Q>>,
>(
  options?: KernRelationResolverOptions<Q, Context, Field, Relation>,
): KernFieldResolver<Q, Context, Field> {
  // `modify` takes queries of the relation, and the adapter passes it no others.
  return _defineRelationResolver(options as RelationResolverOptions<KernOrmTypes, any> | undefined)
}
