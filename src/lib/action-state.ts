export type ActionState = {
  ok?: boolean
  error?: string
  message?: string
  fieldErrors?: Record<string, string[] | undefined>
  /** where to go after a successful action */
  redirect?: string
  /** field values, so the form isn't cleared after an error */
  values?: Record<string, string>
} | null
