// pwa.js — funciona sem internet: guarda o app no aparelho (sw.js)
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.log('Service worker:', e)));
}
