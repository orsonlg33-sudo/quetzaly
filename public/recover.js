/**
 * Served in place of a build file that no longer exists (see vercel.json).
 *
 * A phone can hold a cached page from an older version whose files were replaced
 * by a newer deploy, which would leave the screen blank. This script moves it to
 * the current version. It only touches cached app files, never the user's data.
 */
(async () => {
  const KEY = 'quetzaly-recover-attempts';
  let attempts = 0;
  try {
    attempts = Number(sessionStorage.getItem(KEY)) || 0;
    sessionStorage.setItem(KEY, String(attempts + 1));
  } catch {
    // Without session storage the attempt limit cannot be kept, so try only once per load
  }
  if (attempts >= 3) {
    document.body.textContent = 'Quetzaly could not update. Check your connection, then close and reopen the app. Your entries are safe.';
    document.body.style.padding = '80px 24px';
    return;
  }

  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((r) => r.unregister()));
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('quetzaly-cache-')).map((n) => caches.delete(n)));
  } catch {
    // Carry on to the reload, which may be enough by itself
  }
  // A new address, so neither the old worker nor the browser cache can answer with the old page
  location.replace(`/?updated=${Date.now()}`);
})();
