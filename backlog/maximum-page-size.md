# Maximum page size

The cursor paginator takes the client's `take` argument instead of its configured page size without an upper bound (`packages/base/src/paginators/cursor.ts`), so a schema that exposes `take` lets a client request any number of rows, and applications must validate it themselves.

Open:

- Whether `r.cursor` gets an option to cap the client's `take`, and whether a larger value is clamped or rejected.
- Whether the configured `take` becomes the maximum by default.
