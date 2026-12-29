# Table transform tests

The table resolver accepts a `transform(instance, context)` callback (`packages/base/src/resolvers/table.ts`), but the tests cover it only partly and the user documentation does not describe it.

To do:

- Test it in objection-graphql-resolver for a single object, a list, and a relation, including that instances survive a callback that returns `void`, since `runAfterQuery` drops falsy results of list items.
- Test it in orchid-graphql for a single object; `packages/orchid/tests/main/field-transform.test.ts` covers a list and a relation.
- Test it in @kern-orm/graphql for a single object; `packages/kern/tests/main/transform.test.ts` covers a list and a relation.
- From the results, decide what the Fields page documents.
