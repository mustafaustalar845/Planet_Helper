// Online/offline state: the browser's own signal plus the demo "offline" switch.
import { createContext, useContext, useEffect, useState } from 'react';
import { api, onApiEvent } from '../api';

const NetworkContext = createContext(true);

function compute() {
  const demoOffline = api.demo ? api.demo.get().offline : false;
  return navigator.onLine !== false && !demoOffline;
}

export function NetworkProvider({ children }) {
  const [online, setOnline] = useState(compute);

  useEffect(() => {
    const update = () => setOnline(compute());
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    const off = onApiEvent('demo', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      off();
    };
  }, []);

  return <NetworkContext.Provider value={online}>{children}</NetworkContext.Provider>;
}

export const useOnline = () => useContext(NetworkContext);
