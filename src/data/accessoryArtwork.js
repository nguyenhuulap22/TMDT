const line = (d, color, width = 5) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const gem = (color, accent) => `<path d="M50 46 61 59 50 76 39 59Z" fill="${accent}" stroke="${color}" stroke-width="3"/>`;

export function accessoryArtwork(categoryId, color, accent, variant = 0) {
  const detail = variant % 3;
  switch (categoryId) {
    case 'bows':
      return `<path d="M48 50 12 27 Q8 24 10 34 L21 69 Q24 75 48 56Z M52 50 88 27 Q92 24 90 34 L79 69 Q76 75 52 56Z" fill="${color}" stroke="#44364d" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="52" r="10" fill="${accent}" stroke="#44364d" stroke-width="3"/><path d="M49 61 38 90 50 84 62 90 53 61Z" fill="${color}" stroke="#44364d" stroke-width="3"/>`;
    case 'straps':
      return `${line('M20 17 Q18 57 43 84 M80 17 Q82 57 57 84', color, 9)}<path d="M19 18 Q50 31 81 18" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="59" r="9" fill="${accent}" stroke="#44364d" stroke-width="3"/>`;
    case 'necklaces':
      return `${line('M15 20 Q50 85 85 20', color, 5)}<circle cx="50" cy="56" r="7" fill="${accent}" stroke="#44364d" stroke-width="3"/>${detail === 1 ? gem(color, accent) : `<path d="M50 59 61 72 50 88 39 72Z" fill="${accent}" stroke="#44364d" stroke-width="3"/>`}`;
    case 'glasses':
      return `${line('M11 45 4 38 M89 45 96 38 M42 47 Q50 42 58 47', accent, 4)}<circle cx="28" cy="53" r="20" fill="#ffffff77" stroke="${color}" stroke-width="7"/><circle cx="72" cy="53" r="20" fill="#ffffff77" stroke="${color}" stroke-width="7"/>${detail === 0 ? '<path d="m23 49 5-7 5 7-5 7Z" fill="#fff"/>' : ''}`;
    case 'hats':
      return `<path d="M13 68 Q21 59 36 61 Q38 25 62 17 Q83 26 79 64 Q90 67 91 74 Q89 82 51 82 Q13 82 9 75Z" fill="${color}" stroke="#44364d" stroke-width="4" stroke-linejoin="round"/><path d="M31 63 Q52 72 81 63" fill="none" stroke="${accent}" stroke-width="6" stroke-linecap="round"/><circle cx="61" cy="27" r="5" fill="${accent}"/>`;
    case 'crossbody-bags':
      return `${line('M27 27 Q28 5 50 5 Q72 5 73 27', accent, 5)}<path d="M22 29 Q50 22 78 29 L83 82 Q50 92 17 82Z" fill="${color}" stroke="#44364d" stroke-width="4" stroke-linejoin="round"/><path d="M19 45 Q50 52 81 45" fill="none" stroke="${accent}" stroke-width="5"/><circle cx="50" cy="63" r="7" fill="${accent}" stroke="#44364d" stroke-width="3"/>`;
    case 'idol-outfits':
      return `<path d="M31 16 15 27 23 48 31 43 27 88 Q50 98 73 88 L69 43 77 48 85 27 69 16 60 26 50 34 40 26Z" fill="${color}" stroke="#44364d" stroke-width="4" stroke-linejoin="round"/><path d="M39 26 50 37 61 26 M50 38V85" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>${detail === 1 ? '<circle cx="50" cy="56" r="5" fill="#fff"/>' : '<path d="m50 53 3 5 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1Z" fill="#fff"/>'}`;
    case 'stage-items':
      return detail % 2 === 0
        ? `<path d="M42 8 61 16 55 38 72 47 64 67 72 88 56 94 48 71 52 52 38 44 45 25Z" fill="${color}" stroke="#44364d" stroke-width="4" stroke-linejoin="round"/><path d="M51 17 60 22 54 36 65 45 59 59" fill="none" stroke="${accent}" stroke-width="4"/>`
        : `<path d="M43 10 Q50 5 57 10 L54 54 46 54Z M39 49 Q50 43 61 49 L59 71 Q56 78 50 78 Q44 78 41 71Z M47 76 53 76 56 94 44 94Z" fill="${color}" stroke="#44364d" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="60" r="5" fill="${accent}"/>`;
    case 'hair-clips':
      return detail === 0
        ? `<path d="M50 8 58 35 86 25 66 47 91 63 61 58 53 91 44 61 14 74 35 51 10 34 40 41Z" fill="${color}" stroke="#44364d" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="50" r="8" fill="${accent}"/>`
        : `<circle cx="50" cy="50" r="10" fill="${accent}" stroke="#44364d" stroke-width="3"/><g fill="${color}" stroke="#44364d" stroke-width="3"><ellipse cx="50" cy="27" rx="10" ry="15"/><ellipse cx="50" cy="73" rx="10" ry="15"/><ellipse cx="27" cy="50" rx="15" ry="10"/><ellipse cx="73" cy="50" rx="15" ry="10"/></g>`;
    default:
      return `<circle cx="50" cy="50" r="32" fill="${color}" stroke="#44364d" stroke-width="4"/>`;
  }
}

export function toSvgDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createLayerImage(categoryId, color, accent, variant = 0) {
  return toSvgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${accessoryArtwork(categoryId, color, accent, variant)}</svg>`
  );
}

export function createProductImage(categoryId, color, accent, variant = 0) {
  return toSvgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" rx="44" fill="#faf3f7"/><circle cx="200" cy="200" r="145" fill="${accent}" opacity=".28"/><circle cx="105" cy="105" r="9" fill="${color}" opacity=".45"/><circle cx="296" cy="287" r="12" fill="${color}" opacity=".35"/><g transform="translate(140 140) scale(1.2)">${accessoryArtwork(categoryId, color, accent, variant)}</g><path d="m296 95 5 11 12 2-9 8 2 12-10-6-10 6 2-12-9-8 12-2Z" fill="${color}"/></svg>`
  );
}

export function recolorLayerImage(product, color) {
  if (!product || !color) return product?.layer_image_url || '';
  if (product.artwork && product.artwork_source !== 'uploaded') {
    return createLayerImage(
      product.artwork.category_id,
      color,
      product.artwork.accent_color,
      product.artwork.style_variant
    );
  }

  const source = product.layer_image_url || '';
  const parts = source.match(/^data:image\/svg\+xml(;charset=utf-8)?(;base64)?,(.*)$/);
  if (!parts) return source;
  const svg = parts[2] ? atob(parts[3]) : decodeURIComponent(parts[3]);
  const originalColor = product.default_color || product.available_colors?.[0]?.value;
  if (!originalColor) return source;
  const recolored = svg.replaceAll(originalColor, color);
  return parts[2]
    ? `data:image/svg+xml;base64,${btoa(recolored)}`
    : toSvgDataUrl(recolored);
}

export function createCatalogProductImage(categoryId, variant = 0) {
  const palettes = [
    ['#f4d8e7', '#b99bd8', '#fff8fc'],
    ['#d9eaf7', '#86bdd6', '#fafdff'],
    ['#f8dfc9', '#eca99f', '#fffaf6'],
    ['#dcebcf', '#82b99a', '#fbfff8'],
    ['#e5dcf5', '#9d87c7', '#fcfbff'],
    ['#f3d1d8', '#d96f8c', '#fffafb']
  ];
  const [pink, accent, background] = palettes[variant % palettes.length];
  const n = variant % 6;
  let artwork = '';

  if (categoryId === 'mascot' || categoryId === 'custom') {
    const earShapes = [
      '<path d="M132 116 112 42Q108 24 128 31L164 101Z" fill="#fff" stroke="#44364d" stroke-width="8"/><path d="M268 116 288 42Q292 24 272 31L236 101Z" fill="#fff" stroke="#44364d" stroke-width="8"/>',
      '<path d="M135 110Q105 55 137 43Q169 50 164 115Z" fill="#fff" stroke="#44364d" stroke-width="8"/><path d="M265 110Q295 55 263 43Q231 50 236 115Z" fill="#fff" stroke="#44364d" stroke-width="8"/>',
      '<path d="M132 117 114 61Q110 43 132 51L170 107Z" fill="#fff" stroke="#44364d" stroke-width="8"/><path d="M268 117 286 61Q290 43 268 51L230 107Z" fill="#fff" stroke="#44364d" stroke-width="8"/>'
    ];
    artwork = `
      ${earShapes[n % earShapes.length]}
      <ellipse cx="200" cy="232" rx="112" ry="104" fill="${pink}" stroke="#44364d" stroke-width="9"/>
      <ellipse cx="200" cy="250" rx="71" ry="55" fill="#fff" opacity=".72"/>
      <circle cx="161" cy="217" r="12" fill="#44364d"/><circle cx="239" cy="217" r="12" fill="#44364d"/>
      <circle cx="157" cy="213" r="3" fill="#fff"/><circle cx="235" cy="213" r="3" fill="#fff"/>
      <path d="M188 242Q200 255 212 242" fill="none" stroke="#44364d" stroke-width="7" stroke-linecap="round"/>
      <ellipse cx="137" cy="247" rx="16" ry="8" fill="#ed9eb9" opacity=".75"/><ellipse cx="263" cy="247" rx="16" ry="8" fill="#ed9eb9" opacity=".75"/>
      <path d="M153 314Q200 339 247 314L261 358H139Z" fill="${accent}" stroke="#44364d" stroke-width="8"/>
      <path d="M200 327l18 18-18 18-18-18Z" fill="#fff" stroke="#44364d" stroke-width="5"/>`;
  } else if (categoryId === 'doll') {
    const hairStyles = [
      '<path d="M116 178Q117 68 200 64Q283 68 284 178L253 145Q200 112 147 145Z" fill="#644b68"/>',
      '<path d="M112 188Q109 67 200 58Q291 67 288 188Q261 148 200 145Q139 148 112 188Z" fill="#b79b76"/>',
      '<path d="M121 170Q133 70 200 67Q267 70 279 170L251 137Q200 102 149 137Z" fill="#4d536d"/>'
    ];
    artwork = `
      ${hairStyles[n % hairStyles.length]}
      <ellipse cx="200" cy="164" rx="73" ry="86" fill="#f5d2bf" stroke="#44364d" stroke-width="7"/>
      <path d="M128 136Q200 90 272 136" fill="none" stroke="#44364d" stroke-width="11"/>
      <ellipse cx="172" cy="168" rx="8" ry="11" fill="#44364d"/><ellipse cx="228" cy="168" rx="8" ry="11" fill="#44364d"/>
      <path d="M185 203Q200 215 215 203" fill="none" stroke="#d47d93" stroke-width="6" stroke-linecap="round"/>
      <path d="M136 240Q200 274 264 240L291 356H109Z" fill="${pink}" stroke="#44364d" stroke-width="8"/>
      <path d="M147 250Q200 288 253 250" fill="none" stroke="${accent}" stroke-width="12"/>
      <path d="M143 251l-20-27M257 251l20-27" stroke="#44364d" stroke-width="7" stroke-linecap="round"/>
      <circle cx="120" cy="218" r="12" fill="${accent}"/><circle cx="280" cy="218" r="12" fill="${accent}"/>`;
  } else if (categoryId === 'outfit') {
    const outfits = [
      '<path d="M144 106 112 134 139 183 157 166 151 350H249L243 166 261 183 288 134 256 106 229 128H171Z" fill="#f6b8cf" stroke="#44364d" stroke-width="8"/>',
      '<path d="M145 110 108 137 137 188 158 169 150 350H250L242 169 263 188 292 137 255 110 229 129H171Z" fill="#acd1e8" stroke="#44364d" stroke-width="8"/>',
      '<path d="M146 108 107 136 137 184 158 168 151 350H249L242 168 263 184 293 136 254 108 228 128H172Z" fill="#d9caef" stroke="#44364d" stroke-width="8"/>'
    ];
    artwork = `${outfits[n % outfits.length]}
      <path d="M170 129Q200 155 230 129" fill="none" stroke="#fff" stroke-width="10"/>
      <path d="M151 210Q200 230 249 210" fill="none" stroke="${accent}" stroke-width="10"/>
      <circle cx="200" cy="166" r="8" fill="#fff" stroke="#44364d" stroke-width="4"/>
      <path d="M173 349h54" stroke="#44364d" stroke-width="8"/>`;
  } else if (categoryId === 'accessory') {
    const accessories = [
      '<path d="M192 194 105 126Q91 116 98 142L131 229Q139 248 192 211Z M208 194 295 126Q309 116 302 142L269 229Q261 248 208 211Z" fill="#f0a5c5" stroke="#44364d" stroke-width="8"/><circle cx="200" cy="203" r="27" fill="#fff" stroke="#44364d" stroke-width="7"/>',
      '<circle cx="151" cy="210" r="59" fill="#ffffff55" stroke="#44364d" stroke-width="11"/><circle cx="249" cy="210" r="59" fill="#ffffff55" stroke="#44364d" stroke-width="11"/><path d="M210 208H190M92 200 56 184M308 200l36-16" fill="none" stroke="#44364d" stroke-width="11"/>',
      '<path d="M200 90Q128 105 121 181Q114 247 200 310Q286 247 279 181Q272 105 200 90Z" fill="#f7d7a8" stroke="#44364d" stroke-width="8"/><path d="M200 130Q145 210 200 267Q255 210 200 130Z" fill="#fff" opacity=".65"/>',
      '<path d="M112 180Q200 100 288 180L270 296Q200 326 130 296Z" fill="#f3bbca" stroke="#44364d" stroke-width="8"/><path d="M200 180l17 32 36 5-26 25 6 36-33-17-33 17 6-36-26-25 36-5Z" fill="#fff" stroke="#44364d" stroke-width="5"/>',
      '<path d="M113 296Q113 82 200 82Q287 82 287 296Z" fill="#d9ccec" stroke="#44364d" stroke-width="8"/><ellipse cx="200" cy="292" rx="88" ry="24" fill="#b990cc" stroke="#44364d" stroke-width="8"/><circle cx="200" cy="137" r="20" fill="#fff" stroke="#44364d" stroke-width="6"/>',
      '<path d="M93 173Q200 94 307 173" fill="none" stroke="#44364d" stroke-width="13"/><circle cx="200" cy="238" r="81" fill="#fae6ef" stroke="#44364d" stroke-width="8"/><path d="M200 176l14 28 31 5-23 22 6 31-28-15-28 15 6-31-23-22 31-5Z" fill="#fff" stroke="#44364d" stroke-width="5"/>'
    ];
    artwork = accessories[n];
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
    <rect width="400" height="400" rx="48" fill="${background}"/>
    <circle cx="58" cy="64" r="18" fill="${pink}" opacity=".7"/>
    <circle cx="340" cy="88" r="26" fill="${accent}" opacity=".22"/>
    <path d="m329 292 7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2Z" fill="${accent}" opacity=".7"/>
    ${artwork}
  </svg>`;
  return toSvgDataUrl(svg);
}
