import { isDeepStrictEqual } from "node:util"

/**
 * Tells whether two GraphQL argument values have the same content.
 * GraphQL.js can give equivalent argument objects different prototypes depending on whether they come from literals or variables, and `isDeepStrictEqual` tells such objects apart.
 */
export function isSameValue(value1: unknown, value2: unknown): boolean {
  if (Array.isArray(value1) && Array.isArray(value2)) {
    return (
      value1.length === value2.length &&
      value1.every((item, index) => isSameValue(item, value2[index]))
    )
  }
  if (isRecord(value1) && isRecord(value2)) {
    const keys = Object.keys(value1)
    return (
      keys.length === Object.keys(value2).length &&
      keys.every(
        key =>
          // `Object.hasOwn` needs Node.js 16.9.
          Object.prototype.hasOwnProperty.call(value2, key) &&
          isSameValue(value1[key], value2[key]),
      )
    )
  }
  return isDeepStrictEqual(value1, value2)
}

/** Tells whether a value is an object literal rather than `null` or an instance of a class, such as a `Date` of a custom scalar. */
function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === null || prototype === Object.prototype
}
