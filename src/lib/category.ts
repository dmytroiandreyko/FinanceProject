import type { Locale } from '../i18n/index.ts'

/** Значення пункту «Своя категорія…» у списку категорій */
export const NEW_CATEGORY = '__new'

/** Категорії, які бачить власник проєкту: загальні та його власні */
export const visibleCategoriesWhere = (ownerId: string) => ({ OR: [{ ownerId: null }, { ownerId }] })

/** Назва категорії мовою інтерфейсу; якщо англійської немає — українська */
export function categoryLabel(c: { name: string; nameEn: string }, locale: Locale): string {
  return locale === 'en' && c.nameEn ? c.nameEn : c.name
}
