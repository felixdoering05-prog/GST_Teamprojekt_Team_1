import { useSearchParams } from 'react-router-dom';

export function useWorkspaceView(items, { clear = [] } = {}) {
  const [params, setParams] = useSearchParams();
  const fallback = items[0]?.value;
  const requested = params.get('reiter');
  const view = items.some((item) => item.value === requested) ? requested : fallback;

  function choose(next) {
    if (!items.some((item) => item.value === next) || (next === view && !clear.some((key) => params.has(key)))) return;
    setParams((previous) => {
      const search = new URLSearchParams(previous);
      clear.forEach((key) => search.delete(key));
      if (next === fallback) search.delete('reiter');
      else search.set('reiter', next);
      return search;
    }, { preventScrollReset: true });
  }

  return [view, choose];
}
