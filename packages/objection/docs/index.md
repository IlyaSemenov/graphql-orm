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
      text: API
      link: /api
    - theme: alt
      text: GitHub
      link: https://github.com/IlyaSemenov/graphql-orm

features:
  - title: Field selection
    details: Selects only requested fields and relations, using fine-tuned withGraphFetched.
  - title: Nested relations
    details: Supports unlimited nested resolvers, traversing relationMappings.
  - title: Pagination
    details: Paginates root queries and to-many relations.
  - title: Virtual attributes
    details: Resolves model getters the same way as database fields.
  - title: Filters
    details: 'Supports filters like { date: "2020-10-01", category__in: ["News", "Politics"] }.'
  - title: Hooks
    details: Hooks into subqueries with query modifiers, and into field results to restrict access to sensitive information.
---
