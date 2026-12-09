// Tiny i18n layer: two static dictionaries, a translator and a React context.
// No JSX and no browser globals at import time, so it can be unit-tested in Node.
import { createContext, createElement, useContext, useMemo } from 'react'
import en from './en.js'
import ptBR from './pt-BR.js'

export const DEFAULT_LANGUAGE = 'pt-BR'
export const DICTIONARIES = { 'pt-BR': ptBR, en }

/** 'en' when any preferred browser language is English, otherwise Brazilian Portuguese. */
export function getLanguage(navigatorLike = globalThis.navigator) {
  const preferences = navigatorLike?.languages?.length ? navigatorLike.languages : [navigatorLike?.language]
  return preferences.some((language) => language?.toLowerCase().startsWith('en')) ? 'en' : DEFAULT_LANGUAGE
}

const lookup = (dictionary, key) => key.split('.').reduce((node, part) => node?.[part], dictionary)
const interpolate = (text, params) => text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))

/**
 * Returns t(key, params) for a language. Keys are dot paths ('focus.mural.title'); string
 * values get {name} placeholders filled from params; arrays and objects are returned as is.
 * Missing keys fall back to the default language, then to the key itself.
 */
export function createTranslator(language) {
  const dictionary = DICTIONARIES[language] ?? DICTIONARIES[DEFAULT_LANGUAGE]
  return (key, params) => {
    const value = lookup(dictionary, key) ?? lookup(DICTIONARIES[DEFAULT_LANGUAGE], key)
    if (value === undefined) return key
    return typeof value === 'string' && params ? interpolate(value, params) : value
  }
}

/** Dot paths of every leaf (strings and arrays count as leaves). */
export function flattenKeys(dictionary, prefix = '') {
  return Object.entries(dictionary).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value && typeof value === 'object' && !Array.isArray(value) ? flattenKeys(value, path) : [path]
  })
}

/** Keys present in one dictionary but not the other. */
export function diffKeys(reference, other) {
  const referenceKeys = new Set(flattenKeys(reference))
  const otherKeys = new Set(flattenKeys(other))
  return {
    missing: [...referenceKeys].filter((key) => !otherKeys.has(key)),
    extra: [...otherKeys].filter((key) => !referenceKeys.has(key)),
  }
}

if (import.meta.env?.DEV) {
  const { missing, extra } = diffKeys(ptBR, en)
  if (missing.length || extra.length) console.warn('[i18n] pt-BR/en keys differ.', { missingInEn: missing, missingInPtBR: extra })
}

const LanguageContext = createContext(DEFAULT_LANGUAGE)

export function LanguageProvider({ language, children }) {
  return createElement(LanguageContext.Provider, { value: language }, children)
}

export const useLanguage = () => useContext(LanguageContext)

/** Translator for the current language (see createTranslator). */
export function useT() {
  const language = useLanguage()
  return useMemo(() => createTranslator(language), [language])
}
