import type { Metadata } from 'next'
import { blogPosts } from '../../src/data/blogPosts'
import { titleOf } from '../../src/data/titles'

// The addresses that get a page of their own. Every other address (a PDF to show, such as
// /arxiv.org/pdf/1706.03762) is answered by not-found.tsx, which shows the same site.
export const dynamicParams = false
export function generateStaticParams() {
  return ['', 'projects', 'blog', 'arxiv', 'welcome', 'profile', 'animalclicks', ...blogPosts.map((p) => `blog/${p.slug}`)].map(
    (path) => ({ path: path ? path.split('/') : [] }),
  )
}

export async function generateMetadata({ params }: { params: Promise<{ path?: string[] }> }): Promise<Metadata> {
  return { title: titleOf(`/${((await params).path ?? []).join('/')}`) }
}

// Nothing here: what an address shows is decided in src/App.tsx, inside the layout
export default function Page() {
  return null
}
