# Orchid deep relation chains

With orchid-orm 1.78.63, queries that traverse the same relations repeatedly fail inside Orchid ORM, so orchid-graphql cannot resolve them.

With `User.posts` (has many) and `Post.author` (belongs to):

- `posts { author { posts { author { name } } } }` and `user(id: 1) { posts { author { posts { author { name } } } } }` work;
- `posts { author { posts { author { posts { id } } } } }` fails with "Record is not found";
- `posts { author { posts { author { posts { author { name } } } } } }` fails with "column author2.id does not exist";
- `user(id: 1) { posts { author { posts { author { posts { id } } } } } }` fails with "column posts2.author_id does not exist", and so does the same chain written as a plain Orchid query with nested `select`, without orchid-graphql.

Expected: any depth resolves, as in objection-graphql-resolver.

Open:

- Report the plain Orchid reproduction to orchid-orm; romeerez/orchid-orm#89 reported a shorter chain that works now and is closed.
