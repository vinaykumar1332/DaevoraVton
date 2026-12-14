// Applies the saved theme before first paint so dark mode never flashes light.
// External file (not inline) because the CSP only allows same-origin scripts.
(function () {
  try {
    var pref = JSON.parse(localStorage.getItem('fr.theme') || '"system"');
    // Signed-out visitors get the sign-in page, which is always light.
    var signedIn = localStorage.getItem('fr.signedIn') === '1';
    var dark = signedIn && (pref === 'dark' || (pref !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches));
    var root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    if (JSON.parse(localStorage.getItem('fr.reduceMotion') || 'false')) root.dataset.motion = 'reduce';
  } catch (e) {
    /* storage blocked: light theme */
  }
  // The sign-in page's model photo is its largest element (LCP). Start it now, while the HTML is still
  // parsing, instead of after the JavaScript has loaded. Only where the hero shows (login.css: 1024px+).
  try {
    if (localStorage.getItem('fr.signedIn') !== '1' && matchMedia('(min-width: 1024px)').matches) {
      var link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'image';
      link.href = '/Images/login-model.jpg';
      link.setAttribute('fetchpriority', 'high');
      document.head.appendChild(link);
    }
  } catch (e) {
    /* storage blocked: the image loads with the page */
  }
})();
