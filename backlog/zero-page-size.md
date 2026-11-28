# Zero page size

In objection-graphql-resolver, a page requested with `take: 0`, such as `{ users(take: 0) { nodes { id } cursor } }` on the schema of `packages/objection/tests/main/root-pagination.test.ts`, fails when the table has rows.
Expected: the request does not fail on reading a missing row.

The cause: `finalize` of the cursor pagination reads the item at index `limit - 1`, which is `-1` for a zero limit (`packages/objection-pagination/src/cursor.ts`).

Documentation: "Currently broken" warning on the Pagination page of objection-graphql-resolver.

Open:

- Whether `take: 0` returns an empty page or is rejected with a validation error.
