---
layout: home

hero:
  name: objection-graphql-resolver
  text: GraphQL for Objection.js
  tagline: Resolve GraphQL queries directly with Objection.js models and relations.
  actions:
    - theme: brand
      text: Get Started
      link: /getting-started
    - theme: alt
      text: GitHub
      link: https://github.com/IlyaSemenov/graphql-orm

features:
  - title: Field selection
    details: Selects the columns and relations that the GraphQL query asks for, using withGraphFetched.
  - title: Nested relations
    details: Resolves relations nested to any depth by traversing relationMappings.
  - title: Pagination
    details: Paginates root queries and to-many relations with a cursor.
  - title: Virtual attributes
    details: Resolves model getters the same way as database columns.
  - title: Filters
    details: 'Filters queries with GraphQL arguments like { date: "2020-10-01", category__in: ["News", "Politics"] }.'
  - title: Access control
    details: Limits the exposed fields, restricts rows with query modifiers, and post-processes field values per viewer.
---
