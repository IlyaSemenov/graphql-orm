# Getting Started

## Install

Install the package with Objection.js, Knex, and GraphQL.js 16 or 17.

```sh
npm i objection-graphql-resolver objection knex graphql
```

The type definitions require TypeScript 6.0 or newer.

The example below uses GraphQL.js 16 with Apollo Server, an SQLite driver, and a GraphQL client:

```sh
npm i graphql@16 @apollo/server graphql-tag sqlite3 graphql-request
```

## Minimal all-in-one example

Run the GraphQL server:

<<< @/../playground/readme.sample.ts

Query it with a GraphQL client:

```ts
import { GraphQLClient } from "graphql-request"
import gql from "graphql-tag"

const client = new GraphQLClient("http://127.0.0.1:4000")

await client.request(
  gql`
    mutation create_post($text: String!) {
      new_post: create_post(text: $text) {
        id
      }
    }
  `,
  { text: "Hello, world!" },
)

const { posts } = await client.request(gql`
  query {
    posts {
      id
      text
    }
  }
`)

console.log(posts)
```

## How it works

Map each GraphQL type whose objects your models load to its model with `r.graph`.
In each root resolver, build an Objection.js query and return `graph.resolve(query, { context, info })`.
The graph reads the fields that the client selected from `info` and adds the matching columns and relations to the query.

## Next steps

- [Resolving Queries](./resolving): resolve lists, single objects, mutation results, and objects nested in a root field's result.
- [Relations](./relations): resolve nested relations.
- [Fields](./fields): choose, rename, and compute the fields of a type.
- [Access Control](./access-control): hide fields and rows from a viewer.
- [Pagination](./pagination): return lists page by page.
- [Filters](./filters): let clients filter lists with GraphQL arguments.
- [Virtual Attributes](./virtual-attributes): resolve model getters.
