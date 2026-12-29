// Callbacks of a graph on the loaded objects, such as `transform` of a field.
// kern-orm converts results synchronously, and a query accepts no more fields after `map`.
// The graph therefore collects its callbacks in a plan, and runs them after kern-orm has converted the result of the whole statement.

/** What to do with the loaded value of the root query or of a relation. */
export class ResultPlan {
  /** Fields that lead from the value to its objects, such as `["nodes"]` of a page. */
  path: readonly string[] = []
  private readonly relations = new Map<string, ResultPlan>()
  private readonly callbacks: ((objects: object[]) => unknown)[] = []

  /** Adds a callback that receives all the objects of the plan at once and changes them in place. */
  addCallback(callback: (objects: object[]) => unknown): void {
    this.callbacks.push(callback)
  }

  /** Sets the plan of the value that the objects have under `field`. */
  setRelation(field: string, plan: ResultPlan): void {
    this.relations.set(field, plan)
  }

  hasRelation(field: string): boolean {
    return this.relations.has(field)
  }

  /** Runs the callbacks on the related objects first, and then concurrently on the objects themselves. */
  async run(value: unknown): Promise<void> {
    if (this.isEmpty()) {
      return
    }
    const objects = findObjects(value, this.path)
    if (!objects.length) {
      return
    }
    await Promise.all(
      Array.from(this.relations, ([field, plan]) => plan.run(objects.map(object => object[field]))),
    )
    await Promise.all(this.callbacks.map(callback => callback(objects)))
  }

  private isEmpty(): boolean {
    return !this.callbacks.length && this.relations.values().every(plan => plan.isEmpty())
  }
}

/** Collects the objects under `path` of a value, flattening arrays at every step and skipping missing records. */
function findObjects(value: unknown, path: readonly string[]): Record<string, unknown>[] {
  let values = [value].flat(Infinity)
  for (const field of path) {
    values = values.flatMap(item => (isObject(item) ? [item[field]].flat(Infinity) : []))
  }
  return values.filter(isObject)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

let currentPlan: ResultPlan | undefined

/** Returns the plan of the query that `collectPlan` builds. */
export function getCurrentPlan(): ResultPlan {
  if (!currentPlan) {
    throw new Error("The query is not being built by a graph.")
  }
  return currentPlan
}

/**
 * Calls `build` with a new current plan, and returns its result with the plan.
 * Queries of kern-orm are built synchronously, so builds nest and never interleave.
 */
export function collectPlan<T>(build: () => T): { result: T; plan: ResultPlan } {
  const parentPlan = currentPlan
  const plan = new ResultPlan()
  currentPlan = plan
  try {
    return { result: build(), plan }
  } finally {
    currentPlan = parentPlan
  }
}
