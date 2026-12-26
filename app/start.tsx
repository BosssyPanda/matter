'use client';

import { useEffect } from 'react';

let started = false;

/** Wakes the lake (app/lake/main.js) once the page stands. A browser that cannot draw it keeps the plain page. */
export function Start() {
  useEffect(() => {
    if (started) return;
    started = true;
    import('./lake/main.js').then((lake) => lake.start()).catch(() => document.documentElement.classList.add('flat'));
  }, []);
  return null;
}
