# Orchid field transform through relations

In orchid-graphql, the `transform` of `r.field` runs when its type is resolved by a root query, but not when the same type is loaded through a relation, so the client gets the selected value unchanged.

With `User: r.table(db.user, { fields: { id: true, name: r.field({ transform: () => "MASKED" }) } })`:

- `{ users { name } }` returns `"MASKED"` for every user, as expected;
- `{ posts { author { name } } }` returns the real names; expected `"MASKED"`.

Because `transform` is the documented way to mask a value per viewer, this leaks the original field value through any relation that reaches the type.

`packages/orchid/tests/main/field-transform.test.ts` covers only the root.

Documentation: "Currently broken" warning on the Fields and Access Control pages of orchid-graphql.
