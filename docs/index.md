---
layout: home

hero:
  name: graphql-orm
  text: GraphQL resolvers for ORMs
  tagline: Resolve GraphQL queries directly with your ORM tables and relations, selecting only the requested fields.
  actions:
    # A target makes the router load the package's documentation as another site.
    - theme: brand
      text: Use with Objection.js
      link: /objection/
      target: _self
    - theme: brand
      text: Use with Orchid ORM
      link: /orchid/
      target: _self
    - theme: alt
      text: GitHub
      link: https://github.com/IlyaSemenov/graphql-orm

features:
  - title: Only what is requested
    details: Selects only the requested fields and relations, including nested ones.
  - title: Pagination
    details: Paginate root queries and to-many relations with a cursor.
  - title: Filters
    details: 'Filter queries with GraphQL arguments like { date: "2020-10-01", category__in: ["News", "Politics"] }.'
  - title: Access control
    details: Hook into queries with modifiers and into field results to restrict access to sensitive information.
---
