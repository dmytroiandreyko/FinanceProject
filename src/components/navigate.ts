/** Клієнтська навігація: перехоплений pushState завантажує новий RSC-payload */
export function navigate(to: string) {
  if (typeof window === 'undefined') return
  window.history.pushState(null, '', to)
}
