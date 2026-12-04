import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import tr from './tr';
import en from './en';

const DICTS = { tr, en };
const KEY = 'lg_lang';
const I18nContext = createContext(null);

function lookup(dict, key) {
  return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), dict);
}

function initialLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'tr' || saved === 'en') return saved;
  } catch {
    /* ignore */
  }
  return 'tr';
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* ignore */
    }
  }, []);

  const t = useCallback((key, vars) => {
    let s = lookup(DICTS[lang], key);
    if (typeof s !== 'string') s = lookup(DICTS.tr, key);
    if (typeof s !== 'string') return key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
    return s;
  }, [lang]);

  /** t for a count: uses "<key>_one" or "<key>_other" */
  const tn = useCallback((key, n, vars = {}) => t(`${key}_${n === 1 ? 'one' : 'other'}`, { n, ...vars }), [t]);

  const value = useMemo(() => ({ lang, setLang, t, tn }), [lang, setLang, t, tn]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
