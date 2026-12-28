# Publishing the documentation site

The documentation site describes the last release: `.github/workflows/docs.yml` publishes it from the commit of the last release tag after each successful run of `.github/workflows/publish.yml`.
To read the documentation of unreleased changes, run `bun run docs:dev` in the directory of the package.

- To publish a documentation fix between releases, push it to `main`, then run `git fetch` and check the output of `git diff $(git describe --tags --abbrev=0 origin/main) <commit> -- docs 'packages/*/docs/**'` for documentation of unreleased changes.
  If there is any, apply the fix on top of the release tag in a separate branch, push the branch, and use its commit instead.
  Then run `gh workflow run docs.yml -f commit=<commit>`.
- To return the site to the last release, run `gh workflow run docs.yml`.
