import {ru} from './ru'
import {en} from './en'
import type {LanguageCode} from '@voidex/shared'
export type MessageKey=string
export const useLanguage=()=>localStorage.language==='en'?'en':'ru'
const dict:Record<string,string>=useLanguage()==='ru'?ru:en
const translate=(key:string,vars:Record<string,string|number>={})=>(dict[key]||key).replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??''))
export const useT=()=>translate
export function formatDate(iso: string | Date, language: LanguageCode, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) {
  const d = typeof iso === "string" ? new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso) : iso;
  return new Intl.DateTimeFormat(language, { ...opts, ...(typeof iso === "string" && iso.length === 10 ? { timeZone: "UTC" } : {}) }).format(d);
}

/** Mail-list style: time today, "12 Mar" this year, full date otherwise. */
export function formatShortDate(iso: string, language: LanguageCode, now = new Date()) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(d);
  if (d.getFullYear() === now.getFullYear()) return new Intl.DateTimeFormat(language, { day: "numeric", month: "short" }).format(d);
  return new Intl.DateTimeFormat(language, { day: "numeric", month: "short", year: "numeric" }).format(d);
}

