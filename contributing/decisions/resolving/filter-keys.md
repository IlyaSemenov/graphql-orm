# Keys of client filters

A client learns the values of a column from which rows match a filter, even when no field returns the column.
With `restrictFilters: true` on the type or the graph, filters of a type accept only its `fields` that return a column unchanged, its `modifiers`, and the columns of `extraFilterColumns` (`packages/base/src/resolvers/table.ts`).
Without it, or when the type resolves all fields, they accept every column.

## An option rather than a default

A restriction by default would protect applications that do not know about the option.
It would also reject filters that existing clients use, so it needs a major version of the packages; until then, the documentation recommends the option.

Revisit the choice in the [next major version](../../../backlog/next-major-version.md).

## An option of its own

The presence of `extraFilterColumns` could turn the restriction on without another option.
However, adding a column to the list would then reject the other columns, every type would need the list, and an application could not turn the restriction off once it becomes the default.

## The GraphQL name of a renamed field

With `fields: { body: "text" }`, clients filter by `body`, the name that the GraphQL schema shows them.

Accepting `text` too would keep the clients that filter by it working when an application turns the restriction on.
However, clients would depend on a name that the schema does not have, and `text` can also be the name of another field.
An application with such clients adds the column to `extraFilterColumns`.

The name refers to the renamed field with `allowAllFields` too, so that this option only adds keys to a restricted filter and does not change the meaning of the others.
This hides a column that has the name of a renamed field; `extraFilterColumns` takes precedence over the fields to make such a column available.

## No filter by a field with `transform`

`transform` can mask the value for some viewers, and the graph cannot tell a mask from formatting.
Accepting such fields would be more convenient for formatted values, but would silently reveal masked ones, so the application allows each of them in `extraFilterColumns`.
With `allowAllFields`, these columns stay available, since the application declares all columns public.
