import { useSearchParams } from 'react-router-dom';

export function useWorkspaceView(items, { clear = [] } = {}) {
  const [params, setParams] = useSearchParams();
  const fallback = items[0]?.value;
  const requested = params.get('reiter');
  const view = items.some((item) => item.value === requested) ? requested : fallback;

  function choose(next, filters = {}) {
    if (!items.some((item) => item.value === next)) return;
    const search = new URLSearchParams(params);
    clear.forEach((key) => search.delete(key));
    if (next === fallback) search.delete('reiter');
    else search.set('reiter', next);
    for (const [key, value] of Object.entries(filters)) {
      if (value) search.set(key, value);
      else search.delete(key);
    }
    if (search.toString() !== params.toString()) setParams(search, { preventScrollReset: true });
  }

  return [view, choose];
}
