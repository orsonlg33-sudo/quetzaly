/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';

/**
 * Tracks how much of the bottom of the screen is covered by the on-screen
 * keyboard (iOS Safari / installed PWA), using the Visual Viewport API.
 *
 * Returns `inset` (px hidden at the bottom) and `viewportHeight` (px of the
 * visible area). Both fall back to sensible values where the API is missing.
 */
export function useKeyboardInset(active: boolean) {
  const [state, setState] = useState(() => ({
    inset: 0,
    viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
  }));

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setState({ inset: Math.round(inset), viewportHeight: Math.round(vv.height) });
    };

    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      setState({ inset: 0, viewportHeight: window.innerHeight });
    };
  }, [active]);

  return state;
}
