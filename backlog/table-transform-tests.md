# Table transform tests

The table resolver accepts a `transform(instance, context)` callback (`packages/base/src/resolvers/table.ts`), but no test covers what it does and the user documentation does not describe it.

To do:

- Test it in both packages for a single object, a list, and a relation, including that instances survive a callback that returns `void`, since `runAfterQuery` drops falsy results of list items.
- From the results, decide what the Fields page documents.
