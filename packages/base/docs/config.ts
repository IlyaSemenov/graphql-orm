// VitePress configuration shared by the documentation sites.
// The repository publishes one GitHub Pages site: its root links to the packages, and each package's documentation is a separate VitePress site in a subdirectory, with search limited to that package.

import type { DefaultTheme, UserConfig } from "vitepress"

const repository = "https://github.com/IlyaSemenov/graphql-orm"
const pagesBase = "/graphql-orm/"

/** The public packages, each with its ORM and the directory that holds it in `packages/` and its site in the GitHub Pages site. */
const packages = {
  "objection-graphql-resolver": { orm: "Objection.js", directory: "objection" },
  "orchid-graphql": { orm: "Orchid ORM", directory: "orchid" },
  "@kern-orm/graphql": { orm: "kern-orm", directory: "kern" },
}

/** Options of a package's documentation site. */
export interface PackageSiteOptions {
  description: string
  /** Pages of ORM-specific features, appended to the guide pages that all packages share. */
  ormPages?: DefaultTheme.SidebarItem[]
}

/** Creates the VitePress configuration of a package's documentation site. */
export function definePackageSiteConfig(
  name: keyof typeof packages,
  options: PackageSiteOptions,
): UserConfig<DefaultTheme.Config> {
  const { orm, directory } = packages[name]
  return {
    title: name,
    description: options.description,
    base: `${pagesBase}${directory}/`,
    // Relative to the package's `docs/`: the site builds into its subdirectory of the root site's output, which the root build empties, so the root site builds first.
    outDir: `../../../docs/.vitepress/dist/${directory}`,
    cleanUrls: true,
    lastUpdated: true,
    themeConfig: {
      nav: [
        { text: "Guide", link: "/getting-started" },
        {
          text: orm,
          // Relative URLs with a target: another package's site is a sibling outside `base`, and the target makes the router load it as another site.
          // The relative URL resolves the same from every page while the pages are not nested in subdirectories.
          items: Object.values(packages).map(other => ({
            text: other.orm,
            link: `../${other.directory}/`,
            target: "_self",
            noIcon: true,
          })),
        },
      ],
      sidebar: [
        {
          text: "Guide",
          items: [
            { text: "Getting Started", link: "/getting-started" },
            { text: "Resolving Queries", link: "/resolving" },
            { text: "Relations", link: "/relations" },
            { text: "Fields", link: "/fields" },
            { text: "Access Control", link: "/access-control" },
            { text: "Pagination", link: "/pagination" },
            { text: "Filters", link: "/filters" },
            ...(options.ormPages ?? []),
          ],
        },
      ],
      search: { provider: "local" },
      editLink: {
        pattern: `${repository}/edit/main/packages/${directory}/docs/:path`,
      },
      socialLinks: [
        { icon: "github", link: repository },
        { icon: "npm", link: `https://www.npmjs.com/package/${name}` },
      ],
    },
  }
}

/** Creates the VitePress configuration of the root page that links to the packages' sites. */
export function defineRootSiteConfig(): UserConfig<DefaultTheme.Config> {
  return {
    title: "graphql-orm",
    description: "Resolve GraphQL queries with Objection.js, Orchid ORM, and kern-orm",
    base: pagesBase,
    cleanUrls: true,
    themeConfig: {
      socialLinks: [{ icon: "github", link: repository }],
    },
  }
}
