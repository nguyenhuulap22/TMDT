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
