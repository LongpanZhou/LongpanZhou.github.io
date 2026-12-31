// Moving between the site's addresses.
//
// Everything is drawn by the layout (app/layout.tsx), so a change of address needs nothing from the server.
// history.pushState changes the address at once and Next.js passes it on to usePathname; its own router
// would first fetch the (empty) page.
import type { AnchorHTMLAttributes, MouseEvent } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

export function navigate(to: string) {
  if (to !== window.location.pathname) window.history.pushState(null, '', to)
}

/** The current address. A page's closing slash (/projects/) is left out; a PDF's address is kept as it is. */
export function useLocation(): { pathname: string; search: string } {
  const path = usePathname()
  const hasSearch = useSearchParams().size > 0
  const pathname = path.length > 1 && path.endsWith('/') && !path.includes('.') ? path.slice(0, -1) : path
  // Taken from the address bar as it was typed: it can be part of a PDF's address
  return { pathname, search: hasSearch ? window.location.search : '' }
}

/** True for a plain click, the kind that stays in this tab */
export const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

export function Link({ to, onClick, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      {...rest}
      href={to}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented || !isPlainClick(e)) return
        e.preventDefault()
        navigate(to)
        window.scrollTo(0, 0)
      }}
    />
  )
}
