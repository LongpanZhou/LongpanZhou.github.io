// Two small scripts that run while the page is still being read, before any of the site's code.

// Old shared links to a PDF address look like /?/arxiv.org/pdf/1706.03762 (GitHub Pages used to need that
// detour). This puts the real address back.
export const RESTORE_ADDRESS = `(function (l) {
  if (l.search[1] === '/') {
    var decoded = l.search.slice(1).split('&').map(function (s) {
      return s.replace(/~and~/g, '&')
    }).join('?');
    window.history.replaceState(null, null, l.pathname.slice(0, -1) + decoded + l.hash);
  }
})(window.location)`

// The map is by far the largest download, so it is asked for at once instead of after the code that
// shows it. A phone or tablet gets none of it, only the notice.
export const PRELOAD = `(function (l) {
  if (/Mobi|Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)) {
    document.documentElement.classList.add('is-mobile');
    return;
  }
  var add = function (rel, href, as, cross) {
    var link = document.createElement('link');
    link.rel = rel;
    if (as) link.as = as;
    if (cross) link.crossOrigin = 'anonymous';
    link.href = href;
    document.head.appendChild(link);
  };
  var isMap = !/^\\/(welcome|profile|animalclicks)\\/?$/.test(l.pathname) && !/^\\/blog\\/./.test(l.pathname);
  if (isMap) add('preload', '/rift-lite.glb', 'fetch', true);
  // The profile page's font, added here so its stylesheet never holds up the first paint
  add('preconnect', 'https://fonts.gstatic.com', '', true);
  add('stylesheet', 'https://fonts.googleapis.com/css2?family=Montserrat:wght@700&display=swap');
})(window.location)`
