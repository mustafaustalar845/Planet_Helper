// confirm({ title, body, confirmLabel, danger, input }) -> Promise<boolean | string>
// Used before delete, archive, share and block actions.
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Button, Modal } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

const ConfirmContext = createContext(async () => false);

export function ConfirmProvider({ children }) {
  const { t } = useI18n();
  const [dialog, setDialog] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((opts) => new Promise((resolve) => {
    resolver.current = resolve;
    setDialog(opts);
  }), []);

  const close = (value) => {
    resolver.current?.(value);
    resolver.current = null;
    setDialog(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal open={!!dialog} onClose={() => close(false)} title={dialog?.title || ''} size="sm">
        {dialog?.body && <div className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">{dialog.body}</div>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => close(false)}>{dialog?.cancelLabel || t('common.cancel')}</Button>
          <Button variant={dialog?.danger ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>
            {dialog?.confirmLabel || t('common.confirm')}
          </Button>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);
