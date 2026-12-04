// Idioma de la respuesta según Accept-Language: si empieza por "es" → es; cualquier otro
// valor → en; sin cabecera → es. Deja el resultado en req.lang.
export function language(req, res, next) {
  const header = req.get('accept-language')?.trim();
  req.lang = !header || /^es/i.test(header) ? 'es' : 'en';
  res.set('Content-Language', req.lang);
  res.vary('Accept-Language');
  next();
}
