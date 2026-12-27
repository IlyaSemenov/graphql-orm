# Objection extra page row

In objection-graphql-resolver, the callbacks of a page's rows also run for a row that the page does not return.

To find out whether there is a next page, the paginator loads one row more than the page holds and drops it afterwards.
Objection runs the `transform` callbacks of `r.model`, `r.field`, and `r.relation` before that.
An error that a callback throws for the extra row therefore fails the whole page.

With `Post.fields.text: r.field({ transform })`, where `transform` throws for the second post, `{ posts(take: 1) { nodes { text } } }` fails; expected: the first post.

orchid-graphql cuts the page first and then runs the callbacks for its nodes (`packages/orchid/src/orm/transforms.ts`).
