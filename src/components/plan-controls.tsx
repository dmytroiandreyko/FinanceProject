'use client'

import { launchProjectAction, savePlanAction, unlaunchProjectAction } from '../actions/plan.ts'
import { ActionButton } from './form.tsx'
import { useI18n } from './i18n.tsx'

/** Planning → running business; the forecast is frozen as the plan */
export function LaunchProjectButton({ projectId }: { projectId: string }) {
  const { t } = useI18n()
  return (
    <ActionButton
      action={() => launchProjectAction(projectId)}
      confirm={t('stage.launchConfirm')}
      className="btn-primary"
      armedClassName="btn-primary"
    >
      {t('stage.launch')}
    </ActionButton>
  )
}

/** Replace the plan of a running business with the current data */
export function SavePlanButton({ projectId, label }: { projectId: string; label: string }) {
  const { t } = useI18n()
  return (
    <ActionButton
      action={() => savePlanAction(projectId)}
      confirm={t('plan.replaceConfirm')}
      className="btn-secondary px-3 py-1.5 text-xs"
      armedClassName="btn-primary px-3 py-1.5 text-xs"
    >
      {label}
    </ActionButton>
  )
}

export function UnlaunchButton({ projectId }: { projectId: string }) {
  const { t } = useI18n()
  return (
    <ActionButton
      action={() => unlaunchProjectAction(projectId)}
      confirm={t('stage.unlaunchConfirm')}
      className="btn-secondary px-3 py-1.5 text-xs text-red-700 hover:border-red-300 hover:bg-red-50 dark:text-red-400 dark:hover:border-red-500/50 dark:hover:bg-red-500/10"
      armedClassName="btn-danger px-3 py-1.5 text-xs"
    >
      {t('stage.unlaunch')}
    </ActionButton>
  )
}
