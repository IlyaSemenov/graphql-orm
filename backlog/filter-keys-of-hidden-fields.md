# Filter keys of hidden fields

With filters enabled, a filter can reference any column of the table, including one that `fields` does not expose, such as `{ internal_status: "archived" }`, so a client can learn about a hidden column from which rows a filter returns (`packages/base/src/resolvers/table.ts`, `packages/base/src/filter/filter.ts`).
Until this is decided, an application restricts filters by validating their keys before resolving.

Open:

- Whether filters accept only the keys of resolvable fields and modifiers by default, and how a field listed in `fields` under another name or computed by `modify` maps to a column.
