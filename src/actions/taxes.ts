'use server'

import { employeeSchema, idSchema, taxSettingsSchema } from '../lib/schemas.ts'
import { requireProjectAccess } from '../server/access.ts'
import { formAction, guard, UserError } from '../server/action-utils.ts'
import { audit } from '../server/audit.ts'
import { db } from '../server/db.ts'
import { t } from '../server/i18n.ts'

/** Tax regime and payroll mode; taxes are recomputed from the operations on the next load */
export const saveTaxSettingsAction = formAction(taxSettingsSchema, async (data) => {
  const { project } = await requireProjectAccess(data.projectId, 'write')
  await db.project.update({ where: { id: project.id }, data: { taxRegime: data.taxRegime, payrollInOps: data.payrollInOps } })
  await audit('TAX_SETTINGS_SAVE', { entity: 'Project', entityId: project.id, details: { regime: data.taxRegime, payrollInOps: data.payrollInOps } })
  return { ok: true, message: t('msg.taxSaved') }
})

/** Create or edit a staff group */
export const saveEmployeeAction = formAction(employeeSchema, async (data) => {
  const { project } = await requireProjectAccess(data.projectId, 'write')
  const values = { role: data.role, count: data.count, salary: data.salary, startDate: data.startDate, endDate: data.endDate ?? null }
  if (data.employeeId) {
    const { count } = await db.employee.updateMany({ where: { id: data.employeeId, projectId: project.id }, data: values })
    if (count === 0) throw new UserError(t('err.itemNotFound'))
  } else {
    await db.employee.create({ data: { ...values, projectId: project.id } })
  }
  await audit('EMPLOYEE_SAVE', { entity: 'Employee', entityId: data.employeeId, details: { projectId: project.id, count: data.count } })
  return {
    ok: true,
    message: t(data.employeeId ? 'msg.employeeUpdated' : 'msg.employeeAdded'),
    redirect: data.employeeId ? `/projects/${project.id}?tab=taxes` : undefined,
  }
})

export async function deleteEmployeeAction(projectId: unknown, employeeId: unknown) {
  return guard(async () => {
    const pid = idSchema.parse(projectId)
    const eid = idSchema.parse(employeeId)
    await requireProjectAccess(pid, 'write')
    const { count } = await db.employee.deleteMany({ where: { id: eid, projectId: pid } })
    if (count === 0) throw new UserError(t('err.itemNotFound'))
    await audit('EMPLOYEE_DELETE', { entity: 'Employee', entityId: eid, details: { projectId: pid } })
    return null
  })
}
