import { Component } from 'react'
import type { ReactNode } from 'react'
import './SiteBoundary.css'

const RELOADED = 'reloaded-for-new-version'

// A file of the site's code that is gone. Each new version of the site has new file names, and a browser may
// show the old page for ten minutes more: the page then asks for files that no longer exist.
const isMissingCode = (error: unknown) =>
  error instanceof Error && (error.name === 'ChunkLoadError' || /loading (css )?chunk|dynamically imported module/i.test(error.message))

// Loads the page again, which fetches the new version. Not twice within a minute, so a file that is really
// missing cannot keep the page reloading.
function reloadOnce() {
  try {
    if (Date.now() - Number(window.sessionStorage.getItem(RELOADED) ?? 0) < 60_000) return false
    window.sessionStorage.setItem(RELOADED, String(Date.now()))
  } catch {
    return false // storage is blocked, so a second time could not be told from the first
  }
  window.location.reload()
  return true
}

/**
 * Keeps a part of the site that fails (no 3D graphics in this browser, a download that broke off) from
 * taking the whole page down: the rest, the nav bar included, stays, and this says what can be done.
 */
export default class SiteBoundary extends Component<{ children: ReactNode }, { error: unknown; reloading: boolean }> {
  state = { error: null as unknown, reloading: false }

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error('Unknown error') }
  }

  componentDidCatch(error: unknown) {
    console.error(error)
    if (isMissingCode(error) && reloadOnce()) this.setState({ reloading: true })
  }

  render() {
    const { error, reloading } = this.state
    if (!error) return this.props.children
    if (reloading) return null
    const noGraphics = error instanceof Error && /webgl/i.test(error.message)
    return (
      <div className="site-error" role="alert">
        <h1>{noGraphics ? 'This page needs 3D graphics' : 'This page could not load'}</h1>
        <p>
          {noGraphics
            ? 'Your browser has 3D graphics (WebGL) turned off or does not support it. Turn on graphics acceleration in its settings, or try another browser.'
            : 'A file did not arrive. Check your connection, then try again.'}
        </p>
        <div className="site-error__links">
          <button type="button" onClick={() => window.location.reload()}>
            Try again
          </button>
          <a href="https://github.com/LongpanZhou">GitHub</a>
          <a href="https://www.linkedin.com/in/longpan-zhou/">LinkedIn</a>
        </div>
      </div>
    )
  }
}
