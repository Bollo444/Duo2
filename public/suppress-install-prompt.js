// DuoConnect intentionally does not surface install prompts.
// Keep the PWA manifest/service worker available, but suppress the browser's
// native beforeinstallprompt event before the React app starts.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
});
