import { useEffect, useState } from 'react';

/**
 * Retarde la mise à jour d'une valeur (ex: champ de recherche) pour limiter les appels API.
 */
export function useDebounce(value, delayMs = 350) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
