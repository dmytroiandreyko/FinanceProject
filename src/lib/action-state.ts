export type ActionState = {
  ok?: boolean
  error?: string
  message?: string
  fieldErrors?: Record<string, string[] | undefined>
  /** куди перейти після успішної дії */
  redirect?: string
  /** значення полів, щоб форма не очищалась після помилки */
  values?: Record<string, string>
} | null
