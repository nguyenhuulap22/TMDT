import React from 'react';
import { components } from '../data/mockData';
import { recolorLayerImage } from '../data/accessoryArtwork';

const eyeStyles = [['•', '•'], ['⌒', '⌒'], ['✦', '✦'], ['˘', '˘'], ['♡', '♡']];
const mouthStyles = ['ᴗ', '♡', 'ω', 'o'];
const accessoryIcons = ['🎀', '👑', '👜', '🕶️', '🎧', '🪽', '🌼', '🧣', '⭐', '💎'];
const optionalPngLayerTypes = new Set(['hair', 'outfit', 'accessory']);

function isRenderablePngLayer(layer) {
  if (!layer || typeof layer !== 'object' || layer.active === false || layer.is_placeholder
    || typeof layer.asset_url !== 'string' || !layer.asset_url.trim()) {
    return false;
  }
  return ['position_x', 'position_y', 'width', 'height', 'rotation', 'scale', 'layer_order']
    .every(field => Number.isFinite(Number(layer[field])))
    && Number(layer.width) > 0
    && Number(layer.height) > 0
    && Number(layer.scale) > 0;
}

function getRenderablePngTemplate(template) {
  if (template?.renderer !== 'png' || template.is_placeholder || !Array.isArray(template.layers)
    || !Number.isFinite(Number(template.canvas_width)) || Number(template.canvas_width) <= 0
    || !Number.isFinite(Number(template.canvas_height)) || Number(template.canvas_height) <= 0) {
    return null;
  }
  const bodyLayers = template.layers.filter(layer =>
    layer?.component_type === 'body' && isRenderablePngLayer(layer)
  );
  return bodyLayers.length ? template : null;
}

function getSelectedPngLayers(template, design) {
  const layersByType = new Map();
  for (const layer of template.layers) {
    if (!isRenderablePngLayer(layer)) continue;
    const typeLayers = layersByType.get(layer.component_type) || [];
    typeLayers.push(layer);
    layersByType.set(layer.component_type, typeLayers);
  }

  return [...layersByType.entries()].flatMap(([type, layers]) => {
    const selectedOption = design[type]
      || (optionalPngLayerTypes.has(type) ? null : template.default_options?.[type]);
    let selected = selectedOption
      ? layers.filter(layer => layer.option_id === selectedOption)
      : [];
    if (!selected.length && type === 'body') {
      const defaultBody = template.default_options?.body;
      selected = defaultBody
        ? layers.filter(layer => layer.option_id === defaultBody)
        : [layers[0]].filter(Boolean);
    }
    return selected;
  }).sort((left, right) => Number(left.layer_order) - Number(right.layer_order));
}

function resolvePngAssetUrl(assetUrl) {
  try {
    const url = new URL(assetUrl, typeof window === 'undefined'
      ? 'https://mascot-assets.invalid/'
      : window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function PngTemplateLayers({ template, design }) {
  const [failedLayers, setFailedLayers] = React.useState([]);
  const layers = getSelectedPngLayers(template, design);
  const visibleFailures = failedLayers.filter(id => layers.some(layer => layer.id === id));
  return (
    <>
      {layers.map(layer => {
        const width = Number(layer.width);
        const height = Number(layer.height);
        const centerX = Number(layer.position_x) + width / 2;
        const centerY = Number(layer.position_y) + height / 2;
        const href = resolvePngAssetUrl(layer.asset_url);
        if (!href) {
          return (
            <text key={layer.id} x="8" y="18" fontSize="8" fill="#b42318">
              URL PNG không hợp lệ: {layer.id}
            </text>
          );
        }
        return (
          <g
            key={layer.id}
            data-layer-id={layer.id}
            data-layer-order={layer.layer_order}
            transform={`translate(${centerX} ${centerY}) rotate(${Number(layer.rotation) || 0}) scale(${Number(layer.scale) || 1})`}
          >
            <image
              href={href}
              x={-width / 2}
              y={-height / 2}
              width={width}
              height={height}
              preserveAspectRatio="none"
              onError={() => setFailedLayers(previous =>
                previous.includes(layer.id) ? previous : [...previous, layer.id]
              )}
              onLoad={() => setFailedLayers(previous =>
                previous.filter(id => id !== layer.id)
              )}
            />
          </g>
        );
      })}
      {visibleFailures.length > 0 && (
        <text x="8" y="18" fontSize="8" fill="#b42318">
          Không tải được PNG: {visibleFailures.join(', ')}
        </text>
      )}
    </>
  );
}

export default function MascotPreview({
  design = {},
  zoom = 1,
  showName = true,
  svgRef,
  selectedAccessoryId,
  onAccessorySelect,
  onAccessoryPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel
}) {
  const body = components.find(item => item.id === design.body && item.type === 'body') || components.find(item => item.id === 'bunny');
  const appearance = body.appearance;
  const pngTemplate = getRenderablePngTemplate(design.mascot_template);
  const bodyName = pngTemplate?.name || body.name;
  const canvasWidth = Number(pngTemplate?.canvas_width) || 250;
  const canvasHeight = Number(pngTemplate?.canvas_height) || 300;
  const color = components.find(item => item.id === design.color && item.type === 'color');
  const fill = color?.color || body.color || '#f2cbdc';
  const eyeIndex = Number((design.eyes || 'eyes0').replace('eyes', '')) || 0;
  const mouthIndex = Number((design.mouth || 'mouth0').replace('mouth', '')) || 0;
  const accessoryIndex = Number((design.accessory || 'acc0').replace('acc', '')) || 0;
  const outfitIndex = Number((design.outfit || 'outfit0').replace('outfit', '')) || 0;
  const hairIndex = Number((design.hair || 'hair0').replace('hair', '')) || 0;
  const shoeColor = appearance.shoeColor || '#d8c3eb';
  const eyeY = appearance.variant === 'duck' ? 140 : 151;
  const accessoryLayers = [...(design.items || [])].sort((left, right) => left.layer_order - right.layer_order);

  return (
    <svg
      viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
      className="mascot-svg"
      ref={svgRef}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      role={showName ? 'img' : undefined}
      aria-hidden={showName ? undefined : true}
      aria-label={showName ? `Mascot ${bodyName}${design.name ? `, ${design.name}` : ''}` : undefined}
      style={{ transform: `scale(${zoom})` }}
    >
      {!pngTemplate && <ellipse cx="125" cy="278" rx="75" ry="9" fill="#dcd3dd" opacity=".55" />}

      {pngTemplate ? (
        <PngTemplateLayers template={pngTemplate} design={design} />
      ) : (
        <>
          {appearance.tail && (
            <path d={appearance.tail} fill={fill} stroke="#44364d" strokeWidth="3" strokeLinejoin="round" />
          )}
          {appearance.earL && (
            <>
              <path d={appearance.earL} fill={fill} stroke="#44364d" strokeWidth="3" strokeLinejoin="round" />
              <path d={appearance.earR} fill={fill} stroke="#44364d" strokeWidth="3" strokeLinejoin="round" />
            </>
          )}
          {appearance.innerEarL && (
            <>
              <path d={appearance.innerEarL} fill="#e7a9c3" />
              <path d={appearance.innerEarR} fill="#e7a9c3" />
            </>
          )}
          {appearance.wingL && (
            <>
              <path d={appearance.wingL} fill={fill} stroke="#44364d" strokeWidth="2.5" strokeLinejoin="round" />
              <path d={appearance.wingR} fill={fill} stroke="#44364d" strokeWidth="2.5" strokeLinejoin="round" />
            </>
          )}

          <path d="M92 246 Q86 259 94 264 Q105 269 116 262 L119 250Z" fill={shoeColor} stroke="#44364d" strokeWidth="2.5" />
          <path d="M131 250 L134 262 Q145 269 156 264 Q164 259 158 246Z" fill={shoeColor} stroke="#44364d" strokeWidth="2.5" />
          <path d={appearance.shape} fill={fill} stroke="#44364d" strokeWidth="3.2" strokeLinejoin="round" />

          {appearance.crest && (
            <path d={appearance.crest} fill="#f5a84d" stroke="#44364d" strokeWidth="2.5" strokeLinejoin="round" />
          )}
          {appearance.variant === 'fox' && (
            <>
              <path d="M177 184 Q199 164 203 139 Q218 161 207 183 Q199 198 180 205Z" fill="#fffdf8" stroke="#44364d" strokeWidth="2" />
              <path d={appearance.muzzle} fill="#fffdf8" stroke="#44364d" strokeWidth="2" />
            </>
          )}
          {appearance.beak && (
            <path d={appearance.beak} fill="#f3a94a" stroke="#44364d" strokeWidth="2" strokeLinejoin="round" />
          )}
          {appearance.variant === 'dino' && (
            <path d="M82 220 Q125 203 168 220 L164 244 Q125 253 86 244Z" fill="#a6dfb4" opacity=".9" />
          )}
          {appearance.variant !== 'duck' && appearance.variant !== 'fox' && (
            <ellipse cx="125" cy="226" rx="30" ry="18" fill="#fff7f7" opacity=".7" />
          )}

          {design.outfit && (
            <g>
              <path
                d={outfitIndex % 2 === 0
                  ? 'M78 190 Q125 202 172 190 L185 245 Q125 263 65 245Z'
                  : 'M82 190 Q125 200 168 190 L174 249 Q125 256 76 249Z'}
                fill={['#d8c3eb', '#f1adc8', '#b9dbe8', '#c5e0c8'][outfitIndex % 4]}
                stroke="#44364d"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path d="M110 197 L125 211 L140 197" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
              <text x="125" y="235" fontSize="19" textAnchor="middle" fill="#fff">
                {['♡', '✿', '★', '✦'][outfitIndex % 4]}
              </text>
            </g>
          )}

          {design.hair && (
            <g fill="#70566e" stroke="#44364d" strokeWidth="2">
              <path d={hairIndex % 2 === 0
                ? 'M80 111 Q82 65 125 69 Q168 65 171 111 Q149 93 128 99 Q103 92 80 111Z'
                : 'M79 111 Q82 67 125 69 Q168 67 171 111 Q153 94 145 104 Q124 88 104 104 Q91 96 79 111Z'} />
              <path d="M91 91 Q111 103 126 97 Q144 102 159 89" fill="none" />
            </g>
          )}

          <g fontFamily="Arial, sans-serif" textAnchor="middle" fill="#44364d">
            <text x="102" y={eyeY} fontSize="20">{eyeStyles[eyeIndex]?.[0] || eyeStyles[0][0]}</text>
            <text x="149" y={eyeY} fontSize="20">{eyeStyles[eyeIndex]?.[1] || eyeStyles[0][1]}</text>
            <text x="125" y={appearance.variant === 'duck' ? '185' : '180'} fontSize="22">{mouthStyles[mouthIndex] || mouthStyles[0]}</text>
          </g>
          <ellipse cx="83" cy="174" rx="11" ry="5.5" fill="#e9a8bb" opacity=".68" />
          <ellipse cx="167" cy="174" rx="11" ry="5.5" fill="#e9a8bb" opacity=".68" />
        </>
      )}

      {accessoryLayers.map(item => (
        <g
          key={item.design_item_id}
          transform={`translate(${item.position_x} ${item.position_y}) rotate(${item.rotation}) scale(${item.scale})`}
          onClick={event => {
            event.stopPropagation();
            onAccessorySelect?.(item.design_item_id);
          }}
          onPointerDown={event => onAccessoryPointerDown?.(item, event)}
          role="button"
          aria-label={`Chọn phụ kiện ${item.name}`}
          style={{ cursor: 'grab', touchAction: 'none' }}
        >
          <image
            href={recolorLayerImage(item, item.selected_color)}
            x="-50"
            y="-50"
            width="100"
            height="100"
            preserveAspectRatio="xMidYMid meet"
          />
          {selectedAccessoryId === item.design_item_id && (
            <rect
              x="-50"
              y="-50"
              width="100"
              height="100"
              fill="none"
              stroke="#b76f93"
              strokeWidth="2"
              strokeDasharray="5 4"
              pointerEvents="none"
            />
          )}
        </g>
      ))}
      {!pngTemplate && design.accessory && (
        <text x="179" y="103" fontSize="31" textAnchor="middle">
          {accessoryIcons[accessoryIndex] || accessoryIcons[0]}
        </text>
      )}
      {showName && (
        <text x="125" y="292" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="11" fill="#766a79">
          {design.name || 'little friend'}
        </text>
      )}
    </svg>
  );
}
