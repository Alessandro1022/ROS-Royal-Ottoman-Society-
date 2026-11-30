// Skapar appikon, adaptiv Android-ikon, splash, notisikon och favicon
// från SVG-källorna i scripts/brand.mjs.
//   npm i -D @resvg/resvg-js && node scripts/generate-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Resvg } from '@resvg/resvg-js';

import {
  adaptiveBackgroundSvg,
  adaptiveForegroundSvg,
  appIconSvg,
  monochromeSvg,
  splashSvg,
} from './brand.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = path.join(root, 'assets');
const brand = path.join(assets, 'brand');
fs.mkdirSync(brand, { recursive: true });

function render(name, svg, width) {
  fs.writeFileSync(path.join(brand, name.replace(/\.png$/, '.svg')), svg);
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
  fs.writeFileSync(path.join(assets, name), png);
  console.log(`✓ assets/${name} (${width}px)`);
}

render('icon.png', appIconSvg(), 1024);
render('android-icon-foreground.png', adaptiveForegroundSvg(), 1024);
render('android-icon-background.png', adaptiveBackgroundSvg(), 1024);
render('android-icon-monochrome.png', monochromeSvg(1024, 4.2), 1024);
render('splash-icon.png', splashSvg(), 1024);
render('notification-icon.png', monochromeSvg(96, 4.8), 96);
render('favicon.png', appIconSvg(), 48);
