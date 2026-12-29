---
layout: home

hero:
  name: "@kern-orm/graphql"
  text: GraphQL for kern-orm
  tagline: Resolve GraphQL queries directly with kern-orm tables and relations.
  actions:
    - theme: brand
      text: Get Started
      link: /getting-started
    - theme: alt
      text: GitHub
      link: https://github.com/IlyaSemenov/graphql-orm

features:
  - title: Field selection
    details: Loads each root field with the columns and relations that the GraphQL query asks for, in a single SQL statement.
  - title: Nested relations
    details: Resolves nested relations at any depth.
  - title: Pagination
    details: Paginates root queries and to-many relations with a cursor.
  - title: Filters
    details: 'Filters queries with GraphQL arguments like { date: "2020-10-01", category__in: ["News", "Politics"] }.'
  - title: Access control
    details: Limits the exposed fields, restricts rows with query modifiers, and post-processes field values per viewer.
---
