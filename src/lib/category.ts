import type { Locale } from '../i18n/index.ts'

/** Назва категорії мовою інтерфейсу; якщо англійської немає — українська */
export function categoryLabel(c: { name: string; nameEn: string }, locale: Locale): string {
  return locale === 'en' && c.nameEn ? c.nameEn : c.name
}
