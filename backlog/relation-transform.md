# Relation transform

`r.relation` accepts `transform`, inherited from the options of `r.field`, but never calls the callback, so the related value reaches the client unchanged.

With `User.fields.posts: r.relation({ transform: () => [] })` and a user with one post, `{ user(id: 1) { posts { id } } }` returns that post; expected: `posts: []`, since `transform(value, instance, context)` should post-process the loaded related value as it does for `r.field`.

`defineRelationResolver` takes only `tableField`, `filters`, and `modify` of its options (`packages/base/src/resolvers/relation.ts`).

Documentation: "Currently broken" warning on the Relations pages of both packages.
