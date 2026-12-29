import { createContext, useContext } from 'react'
import type { Localized } from '../data/puzzles'
import { en } from './en'
import type { MessageKey } from './en'
import { ja } from './ja'

export type Lang = 'en' | 'ja'

const messages: Record<Lang, Record<MessageKey, string>> = { en, ja }

const STORAGE_KEY = 'lang'

export function initialLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'en' || saved === 'ja') return saved
  return navigator.language.startsWith('ja') ? 'ja' : 'en'
}

export function saveLang(lang: Lang) {
  localStorage.setItem(STORAGE_KEY, lang)
}

/** Look up a UI string and fill in {placeholders}. */
export function translate(lang: Lang, key: MessageKey, params: Record<string, string | number> = {}) {
  return messages[lang][key].replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`))
}

/** Translate a motif tag; unknown tags are shown as-is. */
export function motifName(lang: Lang, motif: string) {
  const key = `motif_${motif}` as MessageKey
  return key in messages[lang] ? messages[lang][key] : motif
}

type LangContextValue = { lang: Lang; setLang: (lang: Lang) => void }

export const LangContext = createContext<LangContextValue>({ lang: 'en', setLang: () => {} })

/** Current language plus helpers: t() for UI strings, L() for puzzle text. */
export function useLang() {
  const { lang, setLang } = useContext(LangContext)
  return {
    lang,
    setLang,
    t: (key: MessageKey, params?: Record<string, string | number>) => translate(lang, key, params),
    L: (text: Localized) => text[lang],
    motif: (m: string) => motifName(lang, m),
  }
}
