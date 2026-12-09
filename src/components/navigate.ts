/** Client navigation: an intercepted pushState loads a new RSC payload */
export function navigate(to: string) {
  if (typeof window === 'undefined') return
  window.history.pushState(null, '', to)
}
