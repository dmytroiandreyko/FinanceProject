'use server'

import { announcementSchema, categorySchema, idSchema, roleSchema } from '../lib/schemas.ts'
import { formAction, guard, UserError } from '../server/action-utils.ts'
import { audit } from '../server/audit.ts'
import { requireUser } from '../server/auth.ts'
import { db } from '../server/db.ts'
import { t } from '../server/i18n.ts'

/** The admin manages accounts and categories but cannot see financial data */

export async function setUserRoleAction(userId: unknown, role: unknown) {
  return guard(async () => {
    const admin = requireUser('ADMIN')
    const id = idSchema.parse(userId)
    const newRole = roleSchema.parse(role)
    if (id === admin.id) throw new UserError(t('err.ownRole'))
    const user = await db.user.update({ where: { id }, data: { role: newRole } })
    // end sessions so the new role applies immediately
    await db.session.deleteMany({ where: { userId: id } })
    if (newRole !== 'ANALYST') await db.projectAccess.deleteMany({ where: { userId: id } })
    await audit('ADMIN_USER_ROLE', { entity: 'User', entityId: id, details: { role: newRole, email: user.email } })
    return null
  })
}

export async function setUserBlockedAction(userId: unknown, blocked: unknown) {
  return guard(async () => {
    const admin = requireUser('ADMIN')
    const id = idSchema.parse(userId)
    const isBlocked = blocked === true
    if (id === admin.id) throw new UserError(t('err.ownBlock'))
    const user = await db.user.update({ where: { id }, data: { isBlocked } })
    if (isBlocked) await db.session.deleteMany({ where: { userId: id } })
    await audit('ADMIN_USER_BLOCK', { entity: 'User', entityId: id, details: { blocked: isBlocked, email: user.email } })
    return null
  })
}

export const createAnnouncementAction = formAction(announcementSchema, async (data) => {
  const admin = requireUser('ADMIN')
  const a = await db.announcement.create({ data: { ...data, createdById: admin.id } })
  await audit('ADMIN_ANNOUNCEMENT_CREATE', { entity: 'Announcement', entityId: a.id, details: { tone: data.tone } })
  return { ok: true, message: t('msg.announcementCreated') }
})

/** Hide a live announcement or show a hidden one again */
export async function toggleAnnouncementAction(announcementId: unknown) {
  return guard(async () => {
    requireUser('ADMIN')
    const id = idSchema.parse(announcementId)
    const a = await db.announcement.findUniqueOrThrow({ where: { id } })
    await db.announcement.update({ where: { id }, data: { active: !a.active } })
    await audit('ADMIN_ANNOUNCEMENT_UPDATE', { entity: 'Announcement', entityId: id, details: { active: !a.active } })
    return null
  })
}

export async function deleteAnnouncementAction(announcementId: unknown) {
  return guard(async () => {
    requireUser('ADMIN')
    const id = idSchema.parse(announcementId)
    await db.announcement.delete({ where: { id } })
    await audit('ADMIN_ANNOUNCEMENT_DELETE', { entity: 'Announcement', entityId: id })
    return null
  })
}

export const createCategoryAction = formAction(categorySchema, async (data) => {
  requireUser('ADMIN')
  const exists = await db.category.findFirst({ where: { name: data.name, type: data.type, ownerId: null } })
  if (exists) throw new UserError(t('err.categoryExists'))
  const c = await db.category.create({ data })
  await audit('ADMIN_CATEGORY_CREATE', { entity: 'Category', entityId: c.id, details: data })
  return { ok: true, message: t('msg.categoryCreated') }
})

export async function toggleCategoryAction(categoryId: unknown) {
  return guard(async () => {
    requireUser('ADMIN')
    const id = idSchema.parse(categoryId)
    const c = await db.category.findUniqueOrThrow({ where: { id } })
    await db.category.update({ where: { id }, data: { isActive: !c.isActive } })
    await audit('ADMIN_CATEGORY_UPDATE', { entity: 'Category', entityId: id, details: { isActive: !c.isActive } })
    return null
  })
}

export async function renameCategoryAction(categoryId: unknown, name: unknown, nameEn: unknown) {
  return guard(async () => {
    requireUser('ADMIN')
    const id = idSchema.parse(categoryId)
    const parsed = categorySchema.shape.name.parse(name)
    const parsedEn = categorySchema.shape.nameEn.parse(nameEn)
    const c = await db.category.findUniqueOrThrow({ where: { id } })
    const dup = await db.category.findFirst({ where: { name: parsed, type: c.type, ownerId: c.ownerId, NOT: { id } } })
    if (dup) throw new UserError(t('err.categoryExists'))
    await db.category.update({ where: { id }, data: { name: parsed, nameEn: parsedEn } })
    await audit('ADMIN_CATEGORY_UPDATE', { entity: 'Category', entityId: id, details: { name: parsed, nameEn: parsedEn } })
    return null
  })
}
