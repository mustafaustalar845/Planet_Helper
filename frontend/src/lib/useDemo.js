import { useEffect, useState } from 'react';
import { api, onApiEvent } from '../api';

const REAL_DEFAULTS = { swapEnabled: true, expertEnabled: true, modelMode: 'off' };

/** Demo switches (mock mode). In real mode feature availability comes from the backend. */
export function useDemo() {
  const [demo, setDemo] = useState(() => (api.demo ? api.demo.get() : REAL_DEFAULTS));
  useEffect(() => (api.demo ? onApiEvent('demo', setDemo) : undefined), []);
  return demo;
}
