/** The value of an own key of a dictionary, or `undefined` for a key that the dictionary only inherits, such as `constructor`. */
export function getOwnValue<T>(
  dictionary: Readonly<Record<string, T>> | undefined,
  key: string,
): T | undefined {
  // `Object.hasOwn` needs Node.js 16.9.
  return dictionary && Object.prototype.hasOwnProperty.call(dictionary, key)
    ? dictionary[key]
    : undefined
}
