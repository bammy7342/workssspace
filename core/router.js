// #/ → 바퀴, #/s/<id>/<path...> → 공간
export function parse(hash = location.hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] !== 's' || !parts[1]) return { space: null, path: '' };
  return { space: parts[1], path: parts.slice(2).join('/') };
}
