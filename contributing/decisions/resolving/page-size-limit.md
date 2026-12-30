# Limit of the page size

A client can choose the size of a page when the application adds a `take` argument to the paginated field.
The application sets the largest size with `r.cursor({ take: 10, maxTake: 100 })`; a larger `take` is an error, and without `maxTake` there is no limit (`packages/base/src/paginators/cursor.ts`).

## A larger size is an error

Reducing it to the maximum would keep such queries working, including when an application lowers `maxTake`.
However, a page has only `nodes` and `cursor`, so nothing would tell the client that its size was not applied, and a client that treats a page shorter than requested as the end of the list could stop too early.

Revisit the choice if a page gets a field with its effective size.

## No limit without the option

Two alternatives are safe when the application forgets the limit:

- `take` of `r.cursor` as the maximum would let clients only reduce the page.
- Ignoring the client's `take` without `maxTake`, as `@kern-orm/pagination` does with its `limit` and `maxLimit`, makes the option the permission to choose the size.

Both break applications whose clients request larger pages, and the second does so without an error.
The paginator is shared, so the change needs a major version of `objection-graphql-resolver` and `orchid-graphql`, or a different default in `@kern-orm/graphql`.
The documentation warns about the missing limit instead.

Revisit the choice when a major version of these packages is planned for other reasons.
