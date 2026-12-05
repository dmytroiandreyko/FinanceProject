/**
 * Логотип Forecasta: пласкa «F» на темно-зеленому квадраті. Верхня перекладина
 * злітає вгору трендовою кривою, і з неї вилітають монети.
 * Без градієнтів і обведень — читається і в шапці, і як favicon 16 px.
 */
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="12" fill="#1a573b"/>
  <g stroke="#f7f5f0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M23 18 L19.6 46 Q18.8 52 13 51"/>
    <path d="M23 18 H33 Q40.5 18 45 10.5"/>
    <path d="M21.4 33.5 H31"/>
  </g>
  <circle cx="50.5" cy="10" r="5.6" fill="#e2b04a"/>
  <rect x="47.4" y="9" width="6.2" height="2" rx="1" fill="#1a573b" opacity=".55"/>
  <circle cx="47.5" cy="25" r="4.4" fill="#e2b04a"/>
  <circle cx="41.5" cy="37.5" r="3.2" fill="#e2b04a" opacity=".85"/>
</svg>`

export const LOGO_DATA_URI = `data:image/svg+xml,${encodeURIComponent(LOGO_SVG)}`

export const BRAND = 'Forecasta'
