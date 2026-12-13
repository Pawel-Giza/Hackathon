/* Adres serwera AI. Pusty = ten sam serwer (laptop, devserver.py).
   Na stronie publicznej plik jest nadpisywany adresem tunelu do laptopa. */
window.API_BASE = '';
(function () {
  const f = window.fetch.bind(window);
  window.fetch = (u, o) => f(typeof u === 'string' && u.startsWith('/api/') && window.API_BASE ? window.API_BASE.replace(/\/$/, '') + u : u, o);
})();
