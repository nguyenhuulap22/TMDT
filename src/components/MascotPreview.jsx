import React from 'react';
import { mascotPreviewComponents as components } from '../data/mascotPreviewArtwork';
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

function useImageDimensions(urls) {
  const urlsKey = [...new Set(urls.filter(Boolean))].sort().join('\n');
  const [dimensions, setDimensions] = React.useState({});
  const [failedUrls, setFailedUrls] = React.useState([]);

  React.useEffect(() => {
    let active = true;
    const nextDimensions = {};
    const nextFailures = [];
    const pending = urlsKey ? urlsKey.split('\n').map(url => new Promise(resolve => {
      const source = resolvePngAssetUrl(url);
      if (!source) {
        nextFailures.push(url);
        resolve();
        return;
      }

      const image = new Image();
      image.onload = () => {
        const width = Number(image.naturalWidth);
        const height = Number(image.naturalHeight);
        if (width > 0 && height > 0) nextDimensions[url] = { width, height };
        else nextFailures.push(url);
        resolve();
      };
      image.onerror = () => {
        nextFailures.push(url);
        resolve();
      };
      image.src = source;
    })) : [];

    Promise.all(pending).then(() => {
      if (!active) return;
      setDimensions(nextDimensions);
      setFailedUrls(nextFailures);
    });

    return () => { active = false; };
  }, [urlsKey]);

  return { dimensions, failedUrls };
}

function useImageContentBounds(urls) {
  const urlsKey = [...new Set(urls.filter(Boolean))].sort().join('\n');
  const [bounds, setBounds] = React.useState({});

  React.useEffect(() => {
    let active = true;
    const nextBounds = {};
    const pending = urlsKey ? urlsKey.split('\n').map(url => new Promise(resolve => {
      const source = resolvePngAssetUrl(url);
      if (!source) {
        resolve();
        return;
      }
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext('2d', { willReadFrequently: true });
          context.drawImage(image, 0, 0);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let left = canvas.width;
          let top = canvas.height;
          let right = -1;
          let bottom = -1;
          for (let y = 0; y < canvas.height; y += 1) {
            for (let x = 0; x < canvas.width; x += 1) {
              if (pixels[(y * canvas.width + x) * 4 + 3] > 8) {
                left = Math.min(left, x);
                top = Math.min(top, y);
                right = Math.max(right, x);
                bottom = Math.max(bottom, y);
              }
            }
          }
          if (right >= left && bottom >= top) {
            nextBounds[url] = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
          }
        } catch {
          // Cross-origin assets without canvas permission fall back to the image bounds.
        }
        resolve();
      };
      image.onerror = () => resolve();
      image.src = source;
    })) : [];
    Promise.all(pending).then(() => {
      if (active) setBounds(nextBounds);
    });
    return () => { active = false; };
  }, [urlsKey]);

  return bounds;
}

function BackendTemplateLayers({
  design,
  selectedComponentId,
  selectedAccessoryId,
  onComponentSelect,
  onAccessorySelect,
  onComponentPointerDown,
  onAccessoryPointerDown,
  onAssetStatus,
  onTransformPointerDown,
  onSurfacePointerDown
}) {
  const componentsList = design.components || [];
  const accessoryList = design.items || [];
  const urls = [
    ...componentsList.flatMap(component => [component.imageUrl, component.recolorMaskUrl]),
    ...accessoryList.map(item => item.image_url)
  ];
  const { dimensions, failedUrls } = useImageDimensions(urls);
  const contentBounds = useImageContentBounds(urls);
  const requiredUrls = React.useMemo(() => [
    ...componentsList.flatMap(component => [
      component.imageUrl,
      ...(component.supportsRecolor && component.selectedColor ? [component.recolorMaskUrl] : [])
    ]),
    ...accessoryList.map(item => item.image_url)
  ], [componentsList, accessoryList]);
  const assetStatus = React.useMemo(() => {
    const invalid = requiredUrls.filter(url => !resolvePngAssetUrl(url));
    const failed = requiredUrls.filter(url => url && failedUrls.includes(url));
    const pending = requiredUrls.filter(url => (
      url && !dimensions[url] && !failedUrls.includes(url)
    ));
    const missingMask = componentsList.some(component => (
      component.supportsRecolor
      && component.selectedColor
      && !component.recolorMaskUrl
    ));
    const canvasWidth = Number(design.studioTemplate?.canvasWidth) || 250;
    const canvasHeight = Number(design.studioTemplate?.canvasHeight) || 300;
    const invalidCanvas = !Number.isFinite(canvasWidth) || canvasWidth <= 0
      || !Number.isFinite(canvasHeight) || canvasHeight <= 0;
    return {
      ready: requiredUrls.length > 0
        && invalid.length === 0
        && failed.length === 0
        && pending.length === 0
        && !missingMask
        && !invalidCanvas,
      errors: missingMask || invalid.length > 0 || failed.length > 0 || invalidCanvas,
      dimensions
    };
  }, [componentsList, design.studioTemplate, dimensions, failedUrls, requiredUrls]);
  React.useEffect(() => {
    onAssetStatus?.(assetStatus);
  }, [assetStatus, onAssetStatus]);
  const layers = [
    ...componentsList.map(component => ({ kind: 'component', ...component })),
    ...accessoryList.map(item => ({ kind: 'accessory', ...item }))
  ].sort((left, right) => (
    Number(left.layerOrder ?? left.layer_order) - Number(right.layerOrder ?? right.layer_order)
  ));
  const failures = new Set(failedUrls);

  return (
    <>
      {layers.map(layer => {
        const selected = selectedComponentId
          ? selectedComponentId === layer.componentId
          : selectedAccessoryId
            ? selectedAccessoryId === layer.design_item_id
            : true;
        if (layer.kind === 'accessory') {
          const href = resolvePngAssetUrl(layer.image_url);
          if (!href) {
            return <text key={layer.design_item_id} x="8" y="18" fontSize="8" fill="#b42318">Ảnh phụ kiện không hợp lệ</text>;
          }
          const natural = dimensions[layer.image_url];
          const fit = natural
            ? Math.min(100 / natural.width, 100 / natural.height)
            : 1;
          const renderedWidth = natural ? natural.width * fit : 100;
          const renderedHeight = natural ? natural.height * fit : 100;
          const offsetX = natural ? (100 - renderedWidth) / 2 : 0;
          const offsetY = natural ? (100 - renderedHeight) / 2 : 0;
          const alpha = natural ? contentBounds[layer.image_url] : null;
          const localBounds = alpha
            ? {
                x: -50 + offsetX + (alpha.x / natural.width) * renderedWidth,
                y: -50 + offsetY + (alpha.y / natural.height) * renderedHeight,
                width: (alpha.width / natural.width) * renderedWidth,
                height: (alpha.height / natural.height) * renderedHeight
              }
            : { x: -50, y: -50, width: 100, height: 100 };
          const selected = selectedAccessoryId === layer.design_item_id;
          return (
            <g
              key={layer.design_item_id}
              data-layer-order={layer.layer_order}
              transform={`translate(${layer.position_x} ${layer.position_y}) rotate(${layer.rotation}) scale(${layer.scale})`}
              onClick={event => {
                event.stopPropagation();
                onAccessorySelect?.(layer.design_item_id);
              }}
              onPointerDown={event => onAccessoryPointerDown?.(layer, event)}
              role="button"
              aria-label={`Chọn phụ kiện ${layer.name}`}
              style={{ cursor: 'grab', touchAction: 'none' }}
            >
              <image
                href={href}
                crossOrigin="anonymous"
                x="-50"
                y="-50"
                width="100"
                height="100"
                preserveAspectRatio="xMidYMid meet"
              />
              {selected && (
                <g data-selection-overlay="true">
                  <rect x={localBounds.x} y={localBounds.y} width={localBounds.width} height={localBounds.height} fill="none" stroke="#f5a3c7" strokeWidth="2" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                  {[['nw', localBounds.x, localBounds.y], ['ne', localBounds.x + localBounds.width, localBounds.y], ['sw', localBounds.x, localBounds.y + localBounds.height], ['se', localBounds.x + localBounds.width, localBounds.y + localBounds.height]].map(([handle, x, y]) => (
                    <circle key={handle} cx={x} cy={y} r="5" fill="#fff" stroke="#e987b2" strokeWidth="2" vectorEffect="non-scaling-stroke" style={{ cursor: 'nwse-resize', touchAction: 'none' }}
                      onPointerDown={event => {
                        event.preventDefault();
                        event.stopPropagation();
                        onTransformPointerDown?.(layer, 'accessory', event, 'resize', Number(layer.position_x), Number(layer.position_y));
                      }}
                    />
                  ))}
                  <line x1={localBounds.x + localBounds.width / 2} y1={localBounds.y} x2={localBounds.x + localBounds.width / 2} y2={localBounds.y - 24} stroke="#e987b2" strokeWidth="2" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                  <circle cx={localBounds.x + localBounds.width / 2} cy={localBounds.y - 24} r="6" fill="#fff" stroke="#e987b2" strokeWidth="2" vectorEffect="non-scaling-stroke" style={{ cursor: 'grab', touchAction: 'none' }}
                    onPointerDown={event => {
                      event.preventDefault();
                      event.stopPropagation();
                      onTransformPointerDown?.(layer, 'accessory', event, 'rotate', Number(layer.position_x), Number(layer.position_y));
                    }}
                  />
                </g>
              )}
            </g>
          );
        }

        const href = resolvePngAssetUrl(layer.imageUrl);
        const size = dimensions[layer.imageUrl];
        if (!href || failures.has(layer.imageUrl)) {
          return <text key={layer.componentId} x="8" y="18" fontSize="8" fill="#b42318">Không tải được ảnh Component: {layer.componentName}</text>;
        }
        if (!size) return null;

        const canvasWidth = Number(design.studioTemplate?.canvasWidth) || 250;
        const canvasHeight = Number(design.studioTemplate?.canvasHeight) || 300;
        const renderScale = Math.min(1, canvasWidth / size.width, canvasHeight / size.height);
        const width = size.width * renderScale;
        const height = size.height * renderScale;
        const centerX = Number(layer.positionX) + width / 2;
        const centerY = Number(layer.positionY) + height / 2;
        const alpha = contentBounds[layer.imageUrl];
        const localBounds = alpha
          ? {
              x: -width / 2 + (alpha.x / size.width) * width,
              y: -height / 2 + (alpha.y / size.height) * height,
              width: (alpha.width / size.width) * width,
              height: (alpha.height / size.height) * height
            }
          : { x: -width / 2, y: -height / 2, width, height };
        const maskHref = resolvePngAssetUrl(layer.recolorMaskUrl);
        const maskId = `recolor-${layer.componentId}`;

        return (
          <g
            key={layer.componentId}
            data-layer-order={layer.layerOrder}
            transform={`translate(${centerX} ${centerY}) rotate(${layer.rotation}) scale(${layer.scale})`}
            onClick={event => {
              event.stopPropagation();
              onComponentSelect?.(layer.componentId);
            }}
            onPointerDown={event => onComponentPointerDown?.(layer, event)}
            role="button"
            aria-label={`Chọn Component ${layer.componentName}`}
            style={{ cursor: 'grab', touchAction: 'none' }}
          >
            <image
              href={href}
              crossOrigin="anonymous"
              x={-width / 2}
              y={-height / 2}
              width={width}
              height={height}
              preserveAspectRatio="xMidYMid meet"
            />
            {layer.supportsRecolor && maskHref && layer.selectedColor && (
              <>
                <defs>
                  <mask id={maskId} x={-width / 2} y={-height / 2} width={width} height={height}>
                    <image
                      href={maskHref}
                      x={-width / 2}
                      y={-height / 2}
                      width={width}
                      height={height}
                      preserveAspectRatio="none"
                    />
                  </mask>
                </defs>
                <rect
                  x={-width / 2}
                  y={-height / 2}
                  width={width}
                  height={height}
                  fill={layer.selectedColor}
                  mask={`url(#${maskId})`}
                  pointerEvents="none"
                />
              </>
            )}
            {selectedComponentId === layer.componentId && (
              <g data-selection-overlay="true">
                <rect x={localBounds.x} y={localBounds.y} width={localBounds.width} height={localBounds.height} fill="none" stroke="#f5a3c7" strokeWidth="2" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                {[['nw', localBounds.x, localBounds.y], ['ne', localBounds.x + localBounds.width, localBounds.y], ['sw', localBounds.x, localBounds.y + localBounds.height], ['se', localBounds.x + localBounds.width, localBounds.y + localBounds.height]].map(([handle, x, y]) => (
                  <circle key={handle} cx={x} cy={y} r="5" fill="#fff" stroke="#e987b2" strokeWidth="2" vectorEffect="non-scaling-stroke" style={{ cursor: 'nwse-resize', touchAction: 'none' }}
                    onPointerDown={event => {
                      event.preventDefault();
                      event.stopPropagation();
                      onTransformPointerDown?.(layer, 'component', event, 'resize', centerX, centerY);
                    }}
                  />
                ))}
                <line x1={localBounds.x + localBounds.width / 2} y1={localBounds.y} x2={localBounds.x + localBounds.width / 2} y2={localBounds.y - 24} stroke="#e987b2" strokeWidth="2" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                <circle cx={localBounds.x + localBounds.width / 2} cy={localBounds.y - 24} r="6" fill="#fff" stroke="#e987b2" strokeWidth="2" vectorEffect="non-scaling-stroke" style={{ cursor: 'grab', touchAction: 'none' }}
                  onPointerDown={event => {
                    event.preventDefault();
                    event.stopPropagation();
                    onTransformPointerDown?.(layer, 'component', event, 'rotate', centerX, centerY);
                  }}
                />
              </g>
            )}
          </g>
        );
      })}
    </>
  );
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
  showName = false,
  svgRef,
  selectedAccessoryId,
  onAssetStatus,
  onAccessorySelect,
  selectedComponentId,
  onComponentSelect,
  onComponentPointerDown,
  onAccessoryPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onTransformPointerDown,
  onSurfacePointerDown
}) {
  const body = components.find(item => item.id === design.body && item.type === 'body') || components.find(item => item.id === 'bunny');
  const appearance = body.appearance;
  const pngTemplate = getRenderablePngTemplate(design.mascot_template);
  const studioTemplate = design.studioTemplate;
  const bodyName = studioTemplate?.templateName || pngTemplate?.name || body.name;
  const canvasWidth = studioTemplate
    ? Number(studioTemplate.canvasWidth)
    : Number(pngTemplate?.canvas_width) || 250;
  const canvasHeight = studioTemplate
    ? Number(studioTemplate.canvasHeight)
    : Number(pngTemplate?.canvas_height) || 300;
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
      onPointerDown={event => {
        if (event.target === event.currentTarget) onSurfacePointerDown?.();
      }}
      role={showName ? 'img' : undefined}
      aria-hidden={showName ? undefined : true}
      aria-label={showName ? `Mascot ${bodyName}${design.name ? `, ${design.name}` : ''}` : undefined}
      style={{ transform: `scale(${zoom})` }}
    >
      {!pngTemplate && !studioTemplate && <ellipse cx="125" cy="278" rx="75" ry="9" fill="#dcd3dd" opacity=".55" />}

      {pngTemplate ? (
        <PngTemplateLayers template={pngTemplate} design={design} />
      ) : studioTemplate ? (
        <BackendTemplateLayers
          design={design}
          selectedComponentId={selectedComponentId}
          selectedAccessoryId={selectedAccessoryId}
          onComponentSelect={onComponentSelect}
          onAccessorySelect={onAccessorySelect}
          onComponentPointerDown={onComponentPointerDown}
          onAccessoryPointerDown={onAccessoryPointerDown}
          onAssetStatus={onAssetStatus}
          onTransformPointerDown={onTransformPointerDown}
          onSurfacePointerDown={onSurfacePointerDown}
        />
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

      {!studioTemplate && accessoryLayers.map(item => (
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
    </svg>
  );
}
