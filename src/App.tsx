import { lazy, Suspense, useEffect } from 'react';
import { useLocation } from './router';
import Nav from './components/Nav/Nav';
import Loader from './components/Loader';
import SiteBoundary from './components/SiteBoundary';
import { titleOf } from './data/titles';
import './App.css';
import './components/TargetLock.css';

// Lazy load pages. The 3D Rift pulls in Three.js + a 26 MB model; keeping it
// out of the initial bundle lets the nav render and stay clickable while it
// downloads and parses.
const SummonersRift = lazy(() => import('./SummonersRift/SummonersRift'));
const Welcome = lazy(() => import('./welcome/welcome'));
const Profile = lazy(() => import('./profile/profile'));
const Clicks = lazy(() => import('./animalclicks/clicks'));
const BlogPost = lazy(() => import('./blog/BlogPost'));

// The pages that are not the map
function page(pathname: string) {
  if (pathname === '/welcome') return <Welcome />;
  if (pathname === '/profile') return <Profile />;
  if (pathname === '/animalclicks') return <Clicks />;
  return <BlogPost />;
}

// Phones and tablets never get here: the page shows them a notice and app/site.tsx stops there.
function App() {
  const location = useLocation();
  // The home map and the Projects view are one scene: the camera moves, the page does not reload
  // Home, Projects, Blog and the PDF viewer (every address the pages below do not claim) are all
  // the same map, seen from different camera poses. Any other path is treated as a PDF URL,
  // e.g. /arxiv.org/pdf/1706.03762
  const PAGES = ['/welcome', '/profile', '/animalclicks'];
  const isPdf = !['/', '/projects', '/blog', ...PAGES].includes(location.pathname) && !location.pathname.startsWith('/blog/');
  const isHome = ['/', '/projects', '/blog'].includes(location.pathname) || isPdf;

  // The address changes without a new page, so the title has to be changed by hand
  useEffect(() => {
    document.title = titleOf(location.pathname);
  }, [location.pathname]);

  // The home page's text cannot be selected. Other pages keep normal selection.
  useEffect(() => {
    if (!isHome) return;
    document.body.classList.add('home-no-select');
    return () => document.body.classList.remove('home-no-select');
  }, [isHome]);

  return (
    <>
      <Nav transparent={isHome} />
      {/* On the way to the map this is the same screen the map's own loading shows next, bar included,
          so the two follow each other without a cut */}
      <SiteBoundary key={isHome ? 'map' : location.pathname}>
        <Suspense fallback={isHome ? <Loader label="Loading Summoner's Rift" progress={0} /> : <Loader label="Loading" />}>
          {isHome ? <SummonersRift /> : <div className="page-enter">{page(location.pathname)}</div>}
        </Suspense>
      </SiteBoundary>
    </>
  );
}

export default App;
