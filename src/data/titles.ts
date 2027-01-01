import { blogPosts } from './blogPosts'

export const SITE_TITLE = 'Longpan Zhou | Software Developer'
const VIEWS: Record<string, string> = { '/projects': 'Projects', '/blog': 'Blog', '/arxiv': 'arXiv' }

/** What the browser's tab, its history and its bookmarks call an address. */
export function titleOf(pathname: string): string {
  const paper = pathname.match(/arxiv\.org\/(?:pdf|abs)\/([\w.-]+?)(?:\.pdf)?\/?$/i)
  const name =
    VIEWS[pathname] ??
    (paper ? `arXiv ${paper[1]}` : blogPosts.find((post) => pathname === `/blog/${post.slug}`)?.title)
  return name ? `${name} | Longpan Zhou` : SITE_TITLE
}
