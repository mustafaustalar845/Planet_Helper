import { createContext, useCallback, useContext, useState } from 'react';
import Icon from '../components/Icon';
import { useI18n } from '../i18n/I18nProvider';

const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const { t } = useI18n();
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((list) => [...list.slice(-2), { id, message, type }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 4500);
  }, []);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-24 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end" role="status" aria-live="polite">
        {toasts.map((x) => (
          <div key={x.id} className={`pointer-events-auto flex w-full max-w-sm animate-pop items-start gap-3 rounded-2xl px-4 py-3 text-sm shadow-lg ${x.type === 'error' ? 'bg-coral-700 text-white' : 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'}`}>
            <Icon name={x.type === 'error' ? 'alert' : 'check'} className="mt-0.5 h-5 w-5 shrink-0" />
            <span className="flex-1">{x.message}</span>
            <button type="button" className="tap -m-1 rounded-lg p-1 opacity-80 hover:opacity-100" onClick={() => setToasts((l) => l.filter((y) => y.id !== x.id))} aria-label={t('common.dismiss')}>
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
