# Values of repeated fields

A client can select one field of an object under several aliases with different arguments:

```gql
{
  user(id: 1) {
    a: posts(filter: { id: 1 }) {
      id
    }
    b: posts(filter: { id: 2 }) {
      id
    }
  }
}
```

The graph loads all of them in the resolver of the root field, and GraphQL.js then asks for the value of each alias.
The packages do not own the GraphQL schema: applications build it with any library, and add resolvers of their own to its types.
The default resolver of GraphQL.js 16 and 17 reads the property named after the field, whatever the alias, and calls the property with the arguments, the context, and `info` when it is a function.

The graph loads each selection of a relation or a page under a key of its own, such as `__1_posts`, and puts a function under the name of the field, which returns the value of the selection that `info` describes (`packages/base/src/resolvers/repeated-fields.ts`).
It does so for another field only when its `transform` gives the selections different values.
Queries without such selections give plain values.

- The function recognizes the selection by its AST node, `info.fieldNodes[0]`.
  - The arguments would need no node in the selection tree, but resolvers and directives of an application can change them before they call the default resolver.
  - The response name is ambiguous: selections of a parent with the same arguments share its object, and can use one name for different arguments.
- The function throws an error when code reads its properties, since code that expects a list would otherwise get the `length` of the function.
  Resolvers of an application must therefore read the value with `defaultFieldResolver`, and `transform` callbacks cannot read a repeated relation or page of the same object.
- A field other than a relation keeps a plain value when it is identical for all selections, since resolvers of an application can combine it with the arguments, such as an image key with a size.
  The graph compares the results of `transform`, because watching whether it reads the arguments misses those that its result reads later.
  Objects that it creates for each selection count as different, even with equal content.
  Selections of a relation or a page can have different child fields, so they always need objects of their own.

The alternatives:

- The value of the first selection under the name of the field would let callbacks and resolvers read it as usual, but the default resolver would give it to every alias, so the values of the others would need a change of the schema.
- A resolver that the application installs as its default one, or that the graph installs in `info.schema`, could read the keys and leave no functions in the objects.
  The first needs a setup step without which aliases silently get wrong values; the second changes a schema that the graph does not own, and misses the fields with resolvers of the application.

Revisit the choice if GraphQL.js stops calling functions in its default resolver; the package test checks this with the minimum version and the latest major.
