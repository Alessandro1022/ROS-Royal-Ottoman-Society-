// Varumärkesgrafik för Royal Ottoman Society som SVG.
// Används av scripts/generate-assets.mjs för att skapa ikoner och splash.

export const COLORS = {
  crimson: '#8E1B2C',
  crimsonLight: '#A8293D',
  crimsonDark: '#5E0F1B',
  gold: '#D6B060',
  goldDeep: '#B8892E',
  parchment: '#F5EEDF',
  turquoise: '#1F8A88',
  night: '#0E1424',
};

export function starPoints(cx, cy, outer, inner) {
  const points = [];
  for (let i = 0; i < 16; i++) {
    const angle = (Math.PI / 8) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    points.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return points.join(' ');
}

/** Tulpanen i en 100×100-ruta (samma form som TulipMark i appen). */
export function tulip({ petal, outline, leaf, stroke = 1.6 }) {
  return `
    <path d="M50 60 C50 72 49 82 50 94" stroke="${outline}" stroke-width="${stroke * 1.5}" stroke-linecap="round" fill="none"/>
    <path d="M49.5 84 C40 80 31 72 29 60 C39 63 46 71 49.5 84 Z" fill="${leaf}" stroke="${outline}" stroke-width="${stroke * 0.9}"/>
    <path d="M50.5 78 C58 74 65 67 69 57 C61 59 54 66 50.5 78 Z" fill="${leaf}" stroke="${outline}" stroke-width="${stroke * 0.9}"/>
    <path d="M50 60 C36 56 27 44 29 24 C38 31 45 42 50 60 Z" fill="${petal}" stroke="${outline}" stroke-width="${stroke}"/>
    <path d="M50 60 C64 56 73 44 71 24 C62 31 55 42 50 60 Z" fill="${petal}" stroke="${outline}" stroke-width="${stroke}"/>
    <path d="M50 14 C59 25 61 41 50 60 C39 41 41 25 50 14 Z" fill="${petal}" stroke="${outline}" stroke-width="${stroke * 1.1}"/>
    <path d="M50 22 C54 31 55 41 50 52" stroke="${outline}" stroke-width="${stroke * 0.7}" stroke-linecap="round" fill="none" opacity="0.85"/>
  `;
}

function tilePattern(id, color, opacity) {
  return `
    <pattern id="${id}" width="128" height="128" patternUnits="userSpaceOnUse">
      <polygon points="${starPoints(64, 64, 26, 19)}" fill="none" stroke="${color}" stroke-width="2" opacity="${opacity}"/>
      <circle cx="64" cy="64" r="4" fill="${color}" opacity="${opacity}"/>
      <circle cx="0" cy="0" r="4" fill="${color}" opacity="${opacity}"/>
      <circle cx="128" cy="0" r="4" fill="${color}" opacity="${opacity}"/>
      <circle cx="0" cy="128" r="4" fill="${color}" opacity="${opacity}"/>
      <circle cx="128" cy="128" r="4" fill="${color}" opacity="${opacity}"/>
    </pattern>`;
}

/** Appikon 1024×1024 (iOS lägger själv på rundade hörn). */
export function appIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="bg" cx="50%" cy="40%" r="75%">
      <stop offset="0%" stop-color="${COLORS.crimsonLight}"/>
      <stop offset="100%" stop-color="${COLORS.crimsonDark}"/>
    </radialGradient>
    ${tilePattern('tiles', COLORS.gold, 0.16)}
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <rect width="1024" height="1024" fill="url(#tiles)"/>
  <circle cx="512" cy="512" r="388" fill="none" stroke="${COLORS.gold}" stroke-width="8" opacity="0.7"/>
  <polygon points="${starPoints(512, 512, 360, 286)}" fill="${COLORS.parchment}" stroke="${COLORS.gold}" stroke-width="14"/>
  <polygon points="${starPoints(512, 512, 322, 256)}" fill="none" stroke="${COLORS.gold}" stroke-width="4" opacity="0.8"/>
  <g transform="translate(512 528) scale(5.1) translate(-50 -54)">
    ${tulip({ petal: COLORS.crimson, outline: COLORS.goldDeep, leaf: COLORS.turquoise, stroke: 1.8 })}
  </g>
</svg>`;
}

/** Android adaptiv ikon (förgrund) – motivet inom den säkra zonen (66 %). */
export function adaptiveForegroundSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <polygon points="${starPoints(512, 512, 300, 238)}" fill="${COLORS.parchment}" stroke="${COLORS.gold}" stroke-width="12"/>
  <g transform="translate(512 526) scale(4.2) translate(-50 -54)">
    ${tulip({ petal: COLORS.crimson, outline: COLORS.goldDeep, leaf: COLORS.turquoise, stroke: 1.8 })}
  </g>
</svg>`;
}

export function adaptiveBackgroundSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="bg" cx="50%" cy="45%" r="75%">
      <stop offset="0%" stop-color="${COLORS.crimsonLight}"/>
      <stop offset="100%" stop-color="${COLORS.crimsonDark}"/>
    </radialGradient>
    ${tilePattern('tiles', COLORS.gold, 0.18)}
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <rect width="1024" height="1024" fill="url(#tiles)"/>
</svg>`;
}

/** Enfärgad siluett (Android 13 monokroma ikoner och notisikon). */
export function monochromeSvg(size = 1024, scale = 4.2) {
  const c = size / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <g transform="translate(${c} ${c + size * 0.012}) scale(${(scale * size) / 1024}) translate(-50 -54)">
    ${tulip({ petal: '#FFFFFF', outline: '#FFFFFF', leaf: '#FFFFFF', stroke: 1.4 })}
  </g>
</svg>`;
}

/** Splash-motiv (transparent bakgrund, färgen sätts i app.json). */
export function splashSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <polygon points="${starPoints(256, 256, 236, 188)}" fill="none" stroke="${COLORS.gold}" stroke-width="7"/>
  <polygon points="${starPoints(256, 256, 212, 168)}" fill="none" stroke="${COLORS.gold}" stroke-width="2.5" opacity="0.7"/>
  <g transform="translate(256 264) scale(3.1) translate(-50 -54)">
    ${tulip({ petal: COLORS.crimson, outline: COLORS.goldDeep, leaf: COLORS.turquoise, stroke: 1.8 })}
  </g>
</svg>`;
}
