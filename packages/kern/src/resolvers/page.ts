import type { Paginator, RelationResolverOptions } from "graphql-orm"
import { definePageResolver as _definePageResolver } from "graphql-orm"
import type { AnySelectQuery, RelationNameOf } from "kern-orm"

import type { KernOrmTypes } from "../orm/orm"

import type { KernFieldResolver } from "./field"
import type { KernRelationResolverOptions } from "./relation"

/** Creates a resolver that loads a page of the related objects. */
export function definePageResolver<
  Q extends AnySelectQuery = AnySelectQuery,
  Context = unknown,
  Field extends string = string,
  Relation extends RelationNameOf<Q> = Extract<Field, RelationNameOf<Q>>,
>(
  paginator: Paginator<KernOrmTypes, Context>,
  options?: KernRelationResolverOptions<Q, Context, Field, Relation>,
): KernFieldResolver<Q, Context, Field> {
  // `modify` takes queries of the relation, and the adapter passes it no others.
  return _definePageResolver<KernOrmTypes, any>(
    paginator,
    options as RelationResolverOptions<KernOrmTypes, any> | undefined,
  )
}
