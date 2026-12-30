import type { Predicate } from "kern-orm"

// Other methods of columns, such as `lower`, do not create conditions.
/** Operators of kern-orm columns that clients can use in filters. */
const operatorNames = [
  "eq",
  "ne",
  "in",
  "lt",
  "lte",
  "gt",
  "gte",
  "between",
  "like",
  "ilike",
  "contains",
  "icontains",
  "startsWith",
  "istartsWith",
  "endsWith",
  "iendsWith",
]

/**
 * Creates the condition of a filter such as `name__startsWith` on a column.
 * `field` is the name that the client uses for the column.
 * The letter case of `op` does not matter.
 * It throws for an operator that filters do not have or that the type of the column does not support.
 */
export function applyFilterOperator(column: any, field: string, op: string, value: any): Predicate {
  const name = operatorNames.find(name => name.toLowerCase() === op.toLowerCase())
  if (!name || typeof column[name] !== "function") {
    throw new Error(`Column "${field}" does not support the filter operator "${op}".`)
  }
  if (name === "between") {
    if (!Array.isArray(value) || value.length !== 2) {
      throw new Error(`Filter "${field}__between" requires an array of two values.`)
    }
    return column.between(value[0], value[1])
  }
  if (value === null) {
    if (name === "eq") return column.isNull()
    if (name === "ne") return column.isNotNull()
  }
  return column[name](value)
}
