import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Filter state kept in the address bar, so a filtered view survives a refresh
 * and other screens can link straight to it. `defaults` must be a stable object.
 */
export default function useQueryFilters(defaults) {
  const [params, setParams] = useSearchParams();

  const filters = useMemo(
    () => Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, params.get(key) ?? fallback])),
    [params, defaults]
  );

  // Starts from the live address rather than the last render, so two quick
  // changes in a row both stick.
  const update = useCallback(
    (change) => {
      const next = new URLSearchParams(window.location.search);
      change(next);
      setParams(next, { replace: true });
    },
    [setParams]
  );

  const setFilter = useCallback(
    (key, value) =>
      update((next) => {
        if (value == null || value === defaults[key]) next.delete(key);
        else next.set(key, value);
      }),
    [defaults, update]
  );

  const resetFilters = useCallback(
    () => update((next) => Object.keys(defaults).forEach((key) => next.delete(key))),
    [defaults, update]
  );

  const isFiltered = Object.keys(defaults).some((key) => filters[key] !== defaults[key]);

  return { filters, setFilter, resetFilters, isFiltered };
}
