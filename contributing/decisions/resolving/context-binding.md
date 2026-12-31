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

## The context that resolvers require

A graph must reject the resolver of a type that needs more of the context than the graph has, so `TableResolver` declares `in Context`.
Callbacks for any context, such as a resolver from `r.field()` that a typed callback calls, must in turn accept every typed context.
The two conflict when callbacks receive the graph itself, because its `typeResolvers` accept only its own context.
Callbacks therefore receive a `CallbackGraph` (`packages/base/src/resolvers/graph.ts`), whose `typeResolvers` omit the context.
Replacing the context of the whole graph with `any` would be simpler, but `graph.resolve` in a callback would then accept any context.
The context of paginators has a `CallbackGraph` too: otherwise TypeScript 6 finds errors in the declarations of `objection-graphql-resolver`.

`graph.resolvePage` accepts a paginator that needs more of the context than the graph has, because TypeScript compares the parameters of methods, such as `paginate`, loosely.
Declaring `paginate` as a property with a function type would reject such a paginator, but also one whose query parameter has the type of a specific table.
