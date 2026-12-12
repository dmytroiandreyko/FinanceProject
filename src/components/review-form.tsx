'use client'

import { deleteReviewAction, saveReviewAction } from '../actions/reviews.ts'
import { ActionButton, ActionForm, Field } from './form.tsx'
import { useI18n } from './i18n.tsx'

type Verdict = 'RECOMMEND' | 'CONDITIONAL' | 'REJECT'

/** Analyst's conclusion: verdict plus reasoning */
export function ReviewForm({ projectId, review }: { projectId: string; review?: { verdict: Verdict; text: string } }) {
  const { t } = useI18n()
  return (
    <ActionForm action={saveReviewAction} submitLabel={review ? t('common.save') : t('review.submit')} hidden={{ projectId }}>
      <Field
        name="verdict"
        label={t('review.verdict')}
        defaultValue={review?.verdict ?? 'RECOMMEND'}
        options={(['RECOMMEND', 'CONDITIONAL', 'REJECT'] as const).map((v) => ({ value: v, label: t(`review.v.${v}`) }))}
      />
      <Field
        name="text"
        label={t('review.text')}
        textarea
        defaultValue={review?.text}
        placeholder={t('review.textPh')}
        hint={t('review.textHint')}
        required
      />
    </ActionForm>
  )
}

export function DeleteReviewButton({ projectId }: { projectId: string }) {
  const { t } = useI18n()
  return (
    <ActionButton
      action={() => deleteReviewAction(projectId)}
      confirm={t('common.confirmDelete')}
      className="btn-secondary px-2 py-1 text-xs text-red-700 hover:border-red-300 hover:bg-red-50 dark:text-red-400 dark:hover:border-red-500/50 dark:hover:bg-red-500/10"
      armedClassName="btn-danger px-2 py-1 text-xs"
    >
      {t('common.delete')}
    </ActionButton>
  )
}
