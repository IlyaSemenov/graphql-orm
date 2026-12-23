---
"objection-graphql-resolver": patch
"orchid-graphql": patch
---

Correct the declared Node.js support to `^14.18.0 || >=16.0.0`: on earlier versions, `require()` of the package fails.
