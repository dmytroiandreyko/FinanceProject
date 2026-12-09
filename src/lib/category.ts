import type { Locale } from '../i18n/index.ts'

/** Value of the "Custom category…" option in the category list */
export const NEW_CATEGORY = '__new'

/** Categories visible to the project owner: shared ones plus the owner's own */
export const visibleCategoriesWhere = (ownerId: string) => ({ OR: [{ ownerId: null }, { ownerId }] })

/** Category name in the UI language; falls back to Ukrainian if there is no English one */
export function categoryLabel(c: { name: string; nameEn: string }, locale: Locale): string {
  return locale === 'en' && c.nameEn ? c.nameEn : c.name
}

const isOther = (name: string) => /^(інш|other)/i.test(name.trim())

/**
 * Category order in the form: the most used in the project first,
 * then alphabetical, with "Other…" always last.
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
