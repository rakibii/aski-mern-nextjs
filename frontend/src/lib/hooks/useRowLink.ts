'use client';

import { useCallback } from 'react';
import type { MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { rowClickAction } from '@/lib/rowLink';

/**
 * Makes a whole table row or card open a page when clicked, while buttons,
 * links and menus inside it keep doing their own thing.
 *
 * Keep a real link or button inside the row as well, so keyboard and screen
 * reader users can still reach the page.
 *
 *   const rowLink = useRowLink();
 *   <tr {...rowLink(`/user/assignments/view-details/${id}`)} className="cursor-pointer">
 */
export default function useRowLink() {
  const router = useRouter();

  return useCallback(
    (href: string) => {
      const handle = (event: MouseEvent<HTMLElement>) => {
        const selectedText =
          typeof window !== 'undefined' ? window.getSelection()?.toString() ?? '' : '';
        const action = rowClickAction(event, event.currentTarget, selectedText);
        if (action === 'ignore') return;
        if (action === 'open-in-new-tab') {
          window.open(href, '_blank', 'noopener');
          return;
        }
        router.push(href);
      };
      return { onClick: handle, onAuxClick: handle };
    },
    [router]
  );
}
