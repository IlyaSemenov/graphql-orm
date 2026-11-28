# Orchid camel-case operators

In orchid-graphql, a filter operator whose Orchid ORM name has a capital letter inside, such as `{ name__startsWith: "A" }`, `{ id__notIn: [1] }`, or `{ text__containsSensitive: "News" }`, fails, while operators with lowercase names work in any letter case, such as `id__IN`.
Expected: the filter applies the Orchid operator of that name.

The cause: `filterQuery` lowercases the operator before passing it to the ORM adapter (`packages/base/src/filter/filter.ts`), which suits the SQL operators of Objection but not the camel-case operators of Orchid.

Documentation: "Currently broken" warning on the Filters page of orchid-graphql, with the workaround of calling the operator in a named filter.
