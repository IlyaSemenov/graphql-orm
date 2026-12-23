# User documentation

## Site

- Write the user documentation of each public package as the VitePress site in its `docs/`, which GitHub Pages publishes.
- Keep the `README.md` of a package short and link to its site.
- Add every new page to the sidebar: a page that both packages share in `packages/base/docs/config.ts`, and a page of one package to `ormPages` in its `docs/.vitepress/config.ts`.
- Keep the main sample of a package README in sync with the package's `playground/readme.sample.ts` and `tests/main/readme-sample.test.ts`, and its client query with the one in `docs/getting-started.md`.

## Content

- Write user documentation as a guide to using the API in plain terms: what to call and what it does, not how it is typed or implemented.
- Start each section from what users want to achieve in their application, such as retrying failed requests, rather than from a description of the package or its concepts.
  Name only a task that users really have; when none fits, state plainly what the API does instead of inventing a task for a "To …" opening.
- Open each section with a short statement of the common case and its example, and put details, alternatives, and edge cases after the example.
- Write examples as simple happy-path code; do not handle edge cases in them, such as unusual Unicode or missing input, at the expense of readability.
- Write a rule that users must follow as an instruction, such as to call `close` before the process exits, rather than as the check or error that enforces it.
- State a limitation, something that users cannot do, as a description, such as "A streamed request cannot be retried", rather than as an instruction to avoid it, unless the description loses clarity.
- Other things being equal, write the happy path as an instruction of what to do, such as "Pass the options to `connect`", rather than as a description of the API, such as "`connect` takes options".
  This is a preference, not a rule: keep a description wherever it reads more clearly.
- Do not restate in prose what users see in their editor's types or learn from a TypeScript or runtime error.
- Document every guarantee that users' applications rely on, such as the order in which callbacks run or what a failed request leaves unchanged.
  Mention another edge case only when users of the feature need it to use the package, not merely because rare code must change for it; record other edge cases in the [architecture](architecture.md) and cover them with tests.
- Keep documenting a feature that a known bug breaks.
  Where a reader following the page would hit the bug, add a `::: warning Currently broken` box that states what does not work, with a workaround when one exists, and name the page in the bug's [backlog item](backlog.md#bugs).
