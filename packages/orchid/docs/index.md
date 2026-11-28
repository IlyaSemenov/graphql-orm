---
layout: home

hero:
  name: orchid-graphql
  text: GraphQL for Orchid ORM
  tagline: Resolve GraphQL queries directly with Orchid ORM tables and relations.
  actions:
    - theme: brand
      text: Get Started
      link: /getting-started
    - theme: alt
      text: GitHub
      link: https://github.com/IlyaSemenov/graphql-orm

features:
  - title: Field selection
    details: Selects the columns and relations that the GraphQL query asks for, in a single SQL query.
  - title: Nested relations
    details: Resolves nested relations with Orchid ORM subqueries.
  - title: Pagination
    details: Paginates root queries and to-many relations with a cursor.
  - title: Filters
    details: 'Filters queries with GraphQL arguments like { date: "2020-10-01", category__in: ["News", "Politics"] }.'
  - title: Access control
    details: Limits the exposed fields, restricts rows with query modifiers, and post-processes field values per viewer.
---
