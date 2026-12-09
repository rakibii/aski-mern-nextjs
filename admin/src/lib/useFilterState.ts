import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';

/**
 * State for a list filter or search box. Changing it also sends the list
 * back to page 1, so a narrower filter never lands on an empty page past the
 * last one, where the pager used to disappear (M14).
 */
export function useFilterState<T>(initial: T, setPage: Dispatch<SetStateAction<number>>) {
  const [value, setValue] = useState<T>(initial);
  const update = useCallback(
    (next: SetStateAction<T>) => {
      setValue(next);
      setPage(1);
    },
    [setPage]
  );
  return [value, update] as const;
}
