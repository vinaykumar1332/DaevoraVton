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
})();
