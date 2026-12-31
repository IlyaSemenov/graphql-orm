# Binding the type of the context

`r.graph<Context>` gives the type of the context to the tables written inside it.
For a table in a module of its own, `r.withContext<Context>()` returns `defineTableResolver` and `createGraphResolver` with the type bound.

`r.table<Context>` types the context too, but then does not infer the table: TypeScript infers either all type arguments of a call or none.
In `@kern-orm/graphql`, the callbacks lose the types of the columns and relations, and the names in `fields` are not checked; in `orchid-graphql`, the names are not checked.
In `objection-graphql-resolver`, `r.model<Context>` loses nothing, since `r.model` does not infer the model; it has `withContext`, which returns `defineModelResolver` and `createGraphResolver`, for the same API in all packages.

## One call for the tables and the graph

A curried `r.table<Context>()` would infer the table too, but would not give a function for graphs whose context is fixed whatever tables they receive.

## Only the long names

`withContext` does not return the short aliases `table`, `model`, and `graph`: users destructure its result, where a name such as `graph` would clash with the graph itself, and the [next major version](../../../backlog/next-major-version.md) removes the aliases.

## A function in each package

Each package declares its own `withContext`, because the signatures of its `defineTableResolver` or `defineModelResolver` differ from those of the others.
