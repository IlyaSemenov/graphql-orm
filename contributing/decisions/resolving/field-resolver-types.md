# Types of field resolvers

In `@kern-orm/graphql`, `modify` of `r.field` receives a query of the table, and `modify` of `r.relation` and `r.page` receives a query of the related table, although the calls do not mention the table:

```ts
r.table(db.post, {
  fields: {
    preview: r.field({ modify: query => query.select(post => ({ preview: post.text.left(100) })) }),
    author: r.relation({ modify: query => query.where({ name: "Alice" }) }),
  },
})
```

TypeScript infers the type parameters of the calls from the type that `fields` expects under each name, `KernFieldResolver<Q, Context, Field>` (`packages/kern/src/resolvers/field.ts`).
A mapped type gives the name of the GraphQL field as `Field`.
It identifies the value that `modify` selects, and is the default name of the column or the relation when the resolver loads one.

## Inference rather than typed builders

`fields` could also accept a callback with builders of the table:

```ts
r.table(db.post, {
  fields: r => ({ author: r.relation({ modify: query => query.where({ name: "Alice" }) }) }),
})
```

The builders would know the table whatever type is expected of their result.
However, they would need the same inference to know the name of the field, or `tableField` in every call that uses the name of a column or a relation, and `fields` would have two forms.

Revisit the choice if a version of TypeScript stops inferring these types; `packages/kern/tests/main/field-resolvers.type-test.ts` covers them.

## The name of the field outside the call signature

`Field` is in an optional property of `KernFieldResolver` that exists only in types.
The `field` property of the context could hold it instead, without such a property.
However, the signatures for a known and a computed name would then differ, and TypeScript would not type a function under a computed name, such as `[name]: query => query`.

## Overloads of `r.field`

One overload requires `modify`, and the other selects a column unless a condition gives it `modify`, since the type of the value that `transform` receives depends on it.
A single signature would give shorter errors, but with `transform` before `modify`, TypeScript would give `transform` the type of the column rather than of the selected value.
With the overloads, the value has the type `any` in this order.

## Cost of the types

In generated graphs of 20, 40, and 80 types, each with 6 such resolvers, checking the types takes 1.7 to 2.1 times as long as with general queries, in both supported versions of TypeScript.
The ratio does not grow with the number of types.
