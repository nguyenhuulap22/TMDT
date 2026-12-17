const mascots = [
  ['Bunny Star', 'Thỏ nhỏ mang theo một ngôi sao may mắn.', '🐰'],
  ['Mochi Bear', 'Chú gấu mochi mềm mại yêu thích những buổi trà chiều.', '🐻'],
  ['Cloud Kitty', 'Mèo mây mơ màng luôn tìm thấy cầu vồng.', '🐱'],
  ['Cherry Dream', 'Cô nàng cherry ngọt ngào với chiếc nơ đỏ.', '🍒'],
  ['Lavender Mood', 'Bạn nhỏ lavender dịu dàng và yêu âm nhạc.', '🦄'],
  ['Starlight Pup', 'Cún con sân khấu luôn tỏa sáng dưới ánh đèn.', '🐶'],
  ['Secret Starlight', 'Phiên bản bí mật đặc biệt của bộ sưu tập.', '🌟']
];

const collectionInfo = [
  {
    id: 'sweet-idol',
    name: 'Sweet Idol Collection',
    subtitle: 'Những người bạn ngọt ngào bước ra từ sân khấu mơ ước.',
    accent: '#f5dce9'
  },
  {
    id: 'kpop-stage',
    name: 'K-Pop Stage Collection',
    subtitle: 'Bật lightstick lên — thần tượng nhỏ đã sẵn sàng debut!',
    accent: '#e8e1f7'
  },
  {
    id: 'dreamy-pastel',
    name: 'Dreamy Pastel Collection',
    subtitle: 'Một thế giới pastel dịu dàng dành riêng cho bạn.',
    accent: '#dff1ed'
  }
];

export function createBoxArtwork(name, accent, index = 0) {
  const safeName = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 620">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${accent}"/><stop offset="1" stop-color="#fff8f4"/></linearGradient><linearGradient id="box" x1="0" y1="0" x2="0.9" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs>
    <rect width="720" height="620" rx="42" fill="url(#bg)"/>
    <circle cx="92" cy="105" r="36" fill="#fff" opacity=".55"/><circle cx="624" cy="482" r="55" fill="#fff" opacity=".48"/>
    <path d="M75 472c38-32 58-32 96 0m379-321c25-26 47-26 72 0" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".8"/>
    <g transform="translate(192 92) rotate(-5 168 226)">
      <path d="M32 44 322 8v400L32 444Z" fill="#b98ca8" opacity=".26"/>
      <path d="M32 40 310 8v395L32 438Z" fill="url(#box)" stroke="#fff" stroke-width="8"/>
      <path d="m32 40 84 54v395l-84-51Z" fill="${accent}" opacity=".72"/>
      <path d="m32 40 278-32-82-47L-34-8Z" transform="translate(0 0)" fill="#fff" opacity=".75"/>
      <rect x="73" y="106" width="180" height="206" rx="85" fill="#fff" opacity=".68"/>
      <text x="164" y="167" text-anchor="middle" font-family="Arial,sans-serif" font-size="21" font-weight="700" fill="#44364d">IDOLMATE</text>
      <text x="164" y="211" text-anchor="middle" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="#6d526c">BLIND BOX</text>
      <text x="164" y="250" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" fill="#7e6a7c">${safeName}</text>
      <text x="164" y="291" text-anchor="middle" font-family="Arial,sans-serif" font-size="32" fill="#b46e94">${['✦', '♡', '✿'][index]}</text>
      <path d="M118 345h92" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
    </g>
    <text x="360" y="562" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" letter-spacing="4" fill="#806b7e">A LITTLE IDOL FRIEND INSIDE</text>
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function createMascotArtwork(emoji, index) {
  const palettes = [
    ['#f8ddea', '#fff8fa'],
    ['#e7e0f6', '#fbf9ff'],
    ['#dff1ed', '#f8fffc'],
    ['#f7e6cb', '#fffaf1'],
    ['#e1e9fa', '#f9fbff'],
    ['#f5d9d4', '#fff9f7'],
    ['#ebe2f1', '#fffafe']
  ];
  const [base, highlight] = palettes[index % palettes.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
    <defs><linearGradient id="avatar" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${base}"/><stop offset="1" stop-color="${highlight}"/></linearGradient></defs>
    <rect width="400" height="400" rx="52" fill="url(#avatar)"/>
    <circle cx="200" cy="205" r="118" fill="#fff" opacity=".66"/>
    <circle cx="72" cy="85" r="14" fill="#fff" opacity=".8"/><circle cx="330" cy="294" r="20" fill="#fff" opacity=".75"/>
    <text x="200" y="253" text-anchor="middle" font-family="Arial,sans-serif" font-size="128">${emoji}</text>
    <path d="M92 325c25-20 50-20 75 0m66 0c25-20 50-20 75 0" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const initialBlindBoxCollections = collectionInfo.map((collection, collectionIndex) => ({
  ...collection,
  active: true,
  randomPrice: 129000,
  fullSetPrice: 699000,
  randomStock: 80,
  fullSetStock: 12,
  secretRate: 1.39,
  boxImage: createBoxArtwork(collection.name, collection.accent, collectionIndex),
  characters: mascots.map(([name, description, emoji], index) => {
    return {
      id: `${collection.id}-${index + 1}`,
      name: collectionIndex === 0 ? name : `${name} ${['Bloom', 'Stage', 'Dream'][collectionIndex]}`,
      description,
      emoji,
      image: createMascotArtwork(emoji, collectionIndex * 7 + index),
      price: 159000,
      stock: index === 6 ? 0 : 20,
      secret: index === 6
    };
  })
}));
