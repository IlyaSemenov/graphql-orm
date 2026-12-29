import { bindSchema, declareTable, defineSchema, many, one } from "kern-orm"
import * as t from "kern-orm/types"

import { database, useTestFixture } from "./db"

const user = declareTable("user", {
  id: t.integer.primaryKey(),
  name: t.text,
  password: t.text,
})

const post = declareTable("post", {
  id: t.integer.primaryKey(),
  text: t.text,
  rating: t.integer.nullable(),
  authorId: t.integer.columnName("author_id"),
  editorId: t.integer.nullable().columnName("editor_id"),
})

const tag = declareTable("tag", {
  id: t.integer.primaryKey(),
  name: t.text,
})

const postTag = declareTable(
  "post_tag",
  {
    postId: t.integer.columnName("post_id"),
    tagId: t.integer.columnName("tag_id"),
  },
  { primaryKey: ["postId", "tagId"] },
)

const schema = defineSchema({ user, post, tag, postTag }).$relations({
  user: {
    posts: many(post, { from: "id", to: "authorId" }),
  },
  post: {
    author: one(user, { from: "authorId", to: "id" }),
    editor: one(user, { from: "editorId", to: "id" }),
    tags: many(tag, {
      from: "id",
      to: "id",
      through: { table: postTag, from: "postId", to: "tagId" },
    }),
  },
  tag: {
    posts: many(post, {
      from: "id",
      to: "id",
      through: { table: postTag, from: "tagId", to: "postId" },
    }),
  },
})

export const db = bindSchema(schema, database)

/**
 * Creates the tables of `db` for the tests of a file, with two users who have three posts each.
 * The order of the users by password is the opposite of their order by name.
 */
export function useBlog() {
  useTestFixture(async () => {
    await db.$script`
      create table "user" (id integer primary key, name text not null, password text not null);
      create table post (
        id integer primary key,
        text text not null,
        rating integer,
        author_id integer not null,
        editor_id integer
      );
      create table tag (id integer primary key, name text not null);
      create table post_tag (post_id integer, tag_id integer, primary key (post_id, tag_id));
    `
    await db.user.insertMany([
      { id: 1, name: "Alice", password: "secret 2" },
      { id: 2, name: "Bob", password: "secret 1" },
    ])
    await db.post.insertMany([
      { id: 1, authorId: 1, text: "a1", rating: 5, editorId: 2 },
      { id: 2, authorId: 2, text: "b1", rating: 3 },
      { id: 3, authorId: 1, text: "a2", rating: null },
      { id: 4, authorId: 2, text: "b2", rating: 5 },
      { id: 5, authorId: 1, text: "a3", rating: 1 },
      { id: 6, authorId: 2, text: "b3", rating: null },
    ])
    await db.tag.insertMany([
      { id: 1, name: "News" },
      { id: 2, name: "Economy" },
    ])
    await db.postTag.insertMany([
      { postId: 1, tagId: 1 },
      { postId: 1, tagId: 2 },
      { postId: 2, tagId: 1 },
    ])
  })
}
