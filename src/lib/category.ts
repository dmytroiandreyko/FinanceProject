import type { Locale } from '../i18n/index.ts'

/** Значення пункту «Своя категорія…» у списку категорій */
export const NEW_CATEGORY = '__new'

/** Категорії, які бачить власник проєкту: загальні та його власні */
export const visibleCategoriesWhere = (ownerId: string) => ({ OR: [{ ownerId: null }, { ownerId }] })

/** Назва категорії мовою інтерфейсу; якщо англійської немає — українська */
export function categoryLabel(c: { name: string; nameEn: string }, locale: Locale): string {
  return locale === 'en' && c.nameEn ? c.nameEn : c.name
}

const isOther = (name: string) => /^(інш|other)/i.test(name.trim())

/**
 * Порядок категорій у формі: спершу ті, що найчастіше вживаються в проєкті,
 * далі за алфавітом, а «Інше…» — завжди в кінці.
 */
export function sortCategories<T extends { id: string; name: string; type: string }>(list: T[], usage: Map<string, number>, locale: Locale): T[] {
  return [...list].sort(
    (a, b) =>
      a.type.localeCompare(b.type) ||
      Number(isOther(a.name)) - Number(isOther(b.name)) ||
      (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) ||
      a.name.localeCompare(b.name, locale),
  )
}
