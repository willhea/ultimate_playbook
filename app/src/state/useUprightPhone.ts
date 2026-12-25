import { useSyncExternalStore } from 'react';

/** A phone held upright. The same rule lays out the watch view in styles.css. */
const UPRIGHT_PHONE = '(orientation: portrait) and (max-width: 760px)';

/** Whether this is a phone held upright, kept up to date as it's turned. */
export function useUprightPhone(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(UPRIGHT_PHONE);
      query.addEventListener('change', changed);
      return () => query.removeEventListener('change', changed);
    },
    () => window.matchMedia(UPRIGHT_PHONE).matches,
  );
}
