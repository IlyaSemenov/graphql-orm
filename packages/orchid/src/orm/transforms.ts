import type { Query } from "orchid-orm"

// Orchid applies the transforms of a query synchronously, from nested queries to the root, and does not wait for promises.
// The functions below join the transforms of a query into one, so that asynchronous ones work at any depth and all of them run in a fixed order.

/** A transform that Orchid stores for `query.transform` or, as an object, for `query.map`. */
type OrchidTransform =
  | ((data: any, queryData: Query["q"]) => any)
  | { map: (record: any, index: number, records: any) => any; thisArg?: unknown }

/** A page of one parent, cut from the loaded rows. */
export interface PreparedPage {
  nodes: any[]
  /** Makes the page current, right before the result of the query is built from its nodes. */
  activate(): void
}

/**
 * What happens to the loaded data of a query.
 * The page is cut first; the other callbacks wait for the transforms of the relations and get only the nodes of the page.
 */
interface TransformPlan {
  /** Fields with relations, whose own transforms may still run. */
  relations: readonly string[]
  /** Cuts a page from the rows and their relations as they were loaded. */
  preparePage?: (rows: any[]) => PreparedPage
  /** Callbacks that change the loaded objects in place; they run concurrently. */
  objectCallbacks: readonly ((data: any) => unknown)[]
  /** Other transforms, such as those that users add to the query; they run last, one after another. */
  transforms: readonly OrchidTransform[]
}

// Registered symbols, so that the CommonJS and ES module builds of the package understand the queries of each other.
const planKey = Symbol.for("orchid-graphql.transformPlan")
const loadedDataKey = Symbol.for("orchid-graphql.loadedData")

/** Returns the transforms of a query as Orchid stores them. */
export function getTransforms(query: Query): readonly OrchidTransform[] {
  return (query.q as { transform?: OrchidTransform[] }).transform ?? []
}

/** Returns a copy of the query with other transforms. */
export function setTransforms(query: Query, transforms: readonly OrchidTransform[]): Query {
  const copy = query.clone()
  Object.assign(copy.q, { transform: transforms.length ? transforms : undefined })
  return copy
}

/** Returns the plan of a query, including the transforms added after they were joined. */
export function getPlan(query: Query): TransformPlan {
  const plan: TransformPlan = { relations: [], objectCallbacks: [], transforms: [] }
  for (const transform of getTransforms(query)) {
    const joined = (transform as { [planKey]?: TransformPlan })[planKey]
    if (joined) {
      Object.assign(plan, joined, { transforms: [...plan.transforms, ...joined.transforms] })
    } else {
      plan.transforms = [...plan.transforms, transform]
    }
  }
  return plan
}

/** Returns a copy of the query with a single transform that executes the plan. */
export function setPlan(query: Query, plan: TransformPlan): Query {
  const transform = (data: any, queryData: Query["q"]) => executePlan(plan, data, queryData)
  return setTransforms(query, [Object.assign(transform, { [planKey]: plan })])
}

/**
 * Joins the transforms of a query into a single one, whose result is a promise when there is asynchronous work to wait for.
 * Call it after the last change of a query by user code, whose own transforms do not expect a promise.
 */
export function joinTransforms(query: Query): Query {
  return getTransforms(query).length ? setPlan(query, getPlan(query)) : query
}

/** Joins the transforms when the query starts, for a query that user code changes and runs itself. */
export function joinTransformsOnStart(query: Query): Query {
  return query.beforeQuery(started => {
    // Orchid reads the transforms after the hooks, but from the `q` that the query had before them, which another hook may have replaced.
    // The list itself is the same in both.
    const transforms = getTransforms(started as Query) as OrchidTransform[]
    transforms.splice(0, transforms.length, ...getTransforms(joinTransforms(started as Query)))
  })
}

function executePlan(
  { relations, preparePage, objectCallbacks, transforms }: TransformPlan,
  data: any,
  queryData: Query["q"],
) {
  const pendingRelations = relations.flatMap(field => unwrapRelation(data, field))
  // The page needs the loaded values of the sort columns, and the state of the paginator is valid only until the rows of the next parent.
  const page = preparePage?.(data)
  const loaded = page ? page.nodes : data

  const finish = () => {
    page?.activate()
    return transforms.reduce(
      (result, transform) => applyOrchidTransform(transform, result, queryData),
      loaded,
    )
  }

  // An empty result needs no promise: the hook of `joinTransformsOnStart` does not run for `none()` queries.
  const hasObjects = Array.isArray(loaded) ? loaded.length > 0 : Boolean(loaded)
  if (!hasObjects || (!pendingRelations.length && !objectCallbacks.length)) {
    return finish()
  }
  const promise = Promise.all(pendingRelations)
    .then(() => Promise.all(objectCallbacks.map(callback => callback(loaded))))
    .then(finish)
  ignoreUnhandledRejection(promise)
  return Object.assign(promise, { [loadedDataKey]: data })
}

/**
 * Puts the loaded data of a relation on its parents, so that a page can be sorted by a column of the relation.
 * Returns promises that replace the data with the transformed value.
 */
function unwrapRelation(parents: any, field: string): Promise<void>[] {
  const promises: Promise<void>[] = []
  for (const parent of Array.isArray(parents) ? parents : [parents]) {
    const value = parent?.[field]
    if (value instanceof Promise && loadedDataKey in value) {
      parent[field] = value[loadedDataKey]
      const promise = value.then(result => {
        parent[field] = result
      })
      ignoreUnhandledRejection(promise)
      promises.push(promise)
    }
  }
  return promises
}

/** Prevents an unhandled rejection of a promise that nothing waits for because another part of the query failed first. */
function ignoreUnhandledRejection(promise: Promise<unknown>) {
  promise.catch(() => {})
}

/** Applies a transform the way Orchid does. */
function applyOrchidTransform(transform: OrchidTransform, result: any, queryData: Query["q"]) {
  if (typeof transform === "function") {
    return transform(result, queryData)
  }
  const { map, thisArg } = transform
  const { returnType } = queryData
  if (!returnType || returnType === "all" || returnType === "pluck") {
    return result.map(map, thisArg)
  }
  return result === undefined || result === null ? result : map.call(thisArg, result, 0, result)
}
