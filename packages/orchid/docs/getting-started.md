# Getting Started

::: warning Status and limitations
This is pre-release and not battle tested. `orchid-graphql` is a quick adaptation of `objection-graphql-resolver`.

In particular the typings are not ready. The resolver returns a generic `Query` most of the time.
:::

## Install

```sh
npm i orchid-graphql postgres
```

## Minimal all-in-one example

Run GraphQL server:

<<< @/../playground/readme.sample.ts

Query it with GraphQL client:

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
