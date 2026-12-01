/**
 * Логотип Forecasta: курсивна «F», верхня перекладина якої злітає вгору
 * трендовою кривою, а з неї вилітають монети й банкнота.
 * Один SVG-рядок використовується і для favicon, і для логотипа в шапці.
 */
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6366f1"/>
      <stop offset="1" stop-color="#7c3aed"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="15" fill="url(#bg)"/>
  <g stroke="#fff" stroke-linecap="round" fill="none">
    <path d="M36 25 L42.5 21.5" stroke-opacity=".45" stroke-width="2.4"/>
    <path d="M33 29 L37 27" stroke-opacity=".25" stroke-width="2"/>
    <path d="M35 40 L40 39" stroke-opacity=".4" stroke-width="2.2"/>
  </g>
  <g stroke="#fff" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M24 17 L20.6 45 Q19.6 52.5 12.5 51"/>
    <path d="M24 17 H33 Q41 17 45.5 9.5"/>
    <path d="M22 33.5 H31.5"/>
  </g>
  <g transform="translate(50 9) rotate(-15)">
    <ellipse rx="6.2" ry="5.6" fill="#fbbf24" stroke="#b45309" stroke-width="1.6"/>
    <path d="M-2.4 -1.1 H2.4 M-2.4 1.3 H2.4 M0.9 -3.2 Q-1.8 0 -0.9 3.2" stroke="#b45309" stroke-width="1.2" stroke-linecap="round" fill="none"/>
  </g>
  <g transform="translate(50.5 24.5) rotate(-24)">
    <rect x="-7.5" y="-4.6" width="15" height="9.2" rx="1.8" fill="#34d399" stroke="#047857" stroke-width="1.4"/>
    <circle r="2.2" fill="none" stroke="#047857" stroke-width="1.3"/>
  </g>
  <ellipse cx="45" cy="38" rx="3.8" ry="3.3" transform="rotate(20 45 38)" fill="#fbbf24" stroke="#b45309" stroke-width="1.4"/>
</svg>`

export const LOGO_DATA_URI = `data:image/svg+xml,${encodeURIComponent(LOGO_SVG)}`

export const BRAND = 'Forecasta'
