# Backlog

## Listing items

- Give each item a file `backlog/<item>.md`, and list it in the [backlog](../../../backlog.md) with a short summary of what to do or find out:

  ```markdown
  - [Maximum page size](backlog/maximum-page-size.md): a server-side limit of the client's `take`.
  ```

- Order the items by importance, most important first: add a new item where it roughly fits, without reordering the others.
- Group the items by importance under Next and Later.
- Keep items that build on each other next to each other, in dependency order.
- When the backlog has no items, write "The backlog is empty." in it.

## Content of an item

- Describe the task or the question, and record what is needed to continue the work: an example of use may suffice for an idea, and a hypothesis with the results of the first checks for research.
- Separate preliminary decisions from open questions.
- When an item tracks a workaround for a defect in a dependency, name the dependency, where the workaround is in the code, and what to change after an update.

## Bugs

- Give the query that reproduces the bug and the expected result.
- When the user documentation shows a "Currently broken" warning or a workaround for the bug, name those pages in its item.
- Once the bug is fixed, update every warning and workaround it has on the pages of every site.
  If only some packages are fixed, keep the remaining scope in the item and the documentation.

## Plans

- Keep work that can be postponed or dropped independently in separate items.
- When one result needs several stages, describe them in one item in the order of their dependencies, under headings without numbers.
- Make each stage produce a result that can be checked on its own, and leave the repository working after it.
- For a temporary mechanism, state its purpose and the earliest stage that can remove it.

## Finishing an item

- As stages are completed, remove them, and move the rules and the descriptions of mechanisms that remain valid to their [owning documents](../documentation.md#choosing-a-document).
- When the item is done or dropped, record the alternatives it compared as a [decision](decisions.md) if they meet [its threshold](../documentation.md#decisions), then delete the item's file and the links to it.
