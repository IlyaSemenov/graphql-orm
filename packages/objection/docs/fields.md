# Field access

Access to individual fields can be limited:

```ts
const graph = r.graph({
  User: r.model(UserModel, {
    fields: {
      id: true,
      name: true,
      // other fields not specified here, such as user password,
      // will not be accessible
    },
  }),
})
```

This API also allows to fine-tune field selectors, see [API](./api).
