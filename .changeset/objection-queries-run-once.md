---
"objection-graphql-resolver": patch
---

Fix SQL queries running twice when a resolver returns the result of `graph.resolve` or `graph.resolvePage` without `await` under Apollo Server.
