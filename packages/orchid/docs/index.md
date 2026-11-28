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
      text: API
      link: /api
    - theme: alt
      text: GitHub
      link: https://github.com/IlyaSemenov/graphql-orm

features:
  - title: Field selection
    details: Selects only requested fields and relations.
  - title: Nested relations
    details: Supports unlimited nested resolvers.
  - title: Pagination
    details: Paginates root queries and to-many relations.
  - title: Filters
    details: 'Supports filters like { date: "2020-10-01", category__in: ["News", "Politics"] }.'
  - title: Hooks
    details: Hooks into (sub)queries with query modifiers, and into field results to restrict access to sensitive information.
---
