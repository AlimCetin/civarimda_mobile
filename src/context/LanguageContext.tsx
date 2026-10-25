import React, { createContext, useContext, useState, useEffect } from 'react';
import { MMKV } from 'react-native-mmkv';
import { tr } from '../i18n/tr';
import { en } from '../i18n/en';

type LanguageType = 'tr' | 'en';
type TranslationKeys = keyof typeof tr;

const storage = new MMKV();
const LANG_STORAGE_KEY = 'user_selected_language';

interface LanguageContextType {
  language: LanguageType;
  setLanguage: (lang: LanguageType) => void;
  t: (key: TranslationKeys) => string;
}

const translations: Record<LanguageType, typeof tr> = {
  tr,
  en,
};

const LanguageContext = createContext<LanguageContextType>({
  language: 'tr',
  setLanguage: () => {},
  t: (key) => tr[key] || key,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<LanguageType>(() => {
    const saved = storage.getString(LANG_STORAGE_KEY) as LanguageType;
    return saved === 'en' ? 'en' : 'tr';
  });

  const setLanguage = (lang: LanguageType) => {
    setLanguageState(lang);
    storage.set(LANG_STORAGE_KEY, lang);
  };

  const t = (key: TranslationKeys): string => {
    const currentDict = translations[language] || tr;
    return (currentDict as any)[key] || tr[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
