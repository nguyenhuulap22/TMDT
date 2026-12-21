export function studioProductFromBackend(product) {
  const variants = (product.variants || []).filter(variant => (
    Number(variant.stockQuantity) > 0
  ));
  const images = product.images || [];
  const imageUrl = images.find(image => image.isPrimary)?.url
    || images[0]?.url
    || variants.find(variant => variant.imageUrl)?.imageUrl
    || '';

  return {
    id: product.id,
    product_id: product.id,
    name: product.productName,
    category_id: product.category?.slug || product.categoryId,
    category_name: product.category?.name || 'Phụ kiện',
    price: Number(product.price),
    image_url: product.mascotAccessory?.studioImageUrl || imageUrl,
    customizable: product.isCustomizable,
    stock_quantity: product.stockQuantity,
    mascotAccessory: product.mascotAccessory,
    available_colors: variants.map(variant => ({
      id: variant.id,
      variant_id: variant.id,
      name: variant.name || variant.colorName || product.productName,
      value: variant.colorHex || variant.id,
      colorHex: variant.colorHex,
      price: Number(variant.price ?? product.price),
      imageUrl: variant.imageUrl
    }))
  };
}

export function studioComponentFromTemplateLink(link) {
  const component = link.component;
  return {
    componentId: component.id,
    templateComponentId: link.id,
    componentType: component.componentType.toLowerCase(),
    componentName: component.componentName,
    imageUrl: component.imageUrl,
    thumbnailUrl: component.thumbnailUrl || component.imageUrl,
    recolorMaskUrl: component.recolorMaskUrl,
    supportsRecolor: component.supportsRecolor,
    selectedColor: component.supportsRecolor ? component.defaultColor : null,
    positionX: Number(link.positionX),
    positionY: Number(link.positionY),
    scale: Number(link.scale),
    rotation: Number(link.rotation),
    layerOrder: link.layerOrder,
    additionalPrice: Number(component.additionalPrice),
    isRequired: link.isRequired,
    isDefault: link.isDefault
  };
}

export function initialStudioDesign(template, size) {
  const links = [...(template?.components || [])].sort((left, right) => (
    left.displayOrder - right.displayOrder || left.layerOrder - right.layerOrder
  ));
  const selectedTypes = new Set();
  const components = links.flatMap(link => {
    const type = link.component.componentType.toLowerCase();
    const alreadySelected = selectedTypes.has(type);
    if (alreadySelected || (!link.isDefault && !link.isRequired)) return [];
    if (link.isDefault || !links.some(other => (
      other.component.componentType.toLowerCase() === type && other.isDefault
    ))) {
      selectedTypes.add(type);
      return [studioComponentFromTemplateLink(link)];
    }
    return [];
  });

  return {
    id: '',
    name: 'Mochi của mình',
    templateId: template?.id || '',
    templateName: template?.templateName || '',
    canvasWidth: template?.canvasWidth,
    canvasHeight: template?.canvasHeight,
    sizeId: size?.id || '',
    sizeCm: size?.sizeCm,
    components,
    items: [],
    previewImageUrl: null,
    totalPrice: null,
    savedAt: null
  };
}

export function shouldAutoSaveStudioDraft({ design, designReady, hasDraftConflict }) {
  return designReady && !hasDraftConflict && !design?.id;
}

export function studioDesignFromBackend(design, template, products) {
  const links = new Map((template?.components || []).map(link => [
    link.componentId,
    link.component
  ]));
  const variants = new Map((products || []).flatMap(product => (
    product.available_colors.map(variant => [variant.id, { product, variant }])
  )));

  return {
    id: design.id,
    name: design.designName,
    templateId: design.templateId,
    templateName: design.templateName,
    canvasWidth: template?.canvasWidth,
    canvasHeight: template?.canvasHeight,
    sizeId: design.sizeId,
    sizeCm: design.sizeCmSnapshot,
    dominantColor: design.dominantColor,
    components: design.components.map(component => {
      const current = links.get(component.componentId);
      return {
        componentId: component.componentId,
        templateComponentId: component.templateComponentId,
        componentType: component.componentType.toLowerCase(),
        componentName: component.componentName,
        imageUrl: component.imageUrl,
        thumbnailUrl: current?.thumbnailUrl || component.imageUrl,
        recolorMaskUrl: current?.recolorMaskUrl || null,
        supportsRecolor: current?.supportsRecolor || false,
        selectedColor: component.selectedColor,
        positionX: Number(component.positionX),
        positionY: Number(component.positionY),
        scale: Number(component.scale),
        rotation: Number(component.rotation),
        layerOrder: component.layerOrder,
        additionalPrice: Number(component.price),
        isRequired: true,
        isDefault: false
      };
    }),
    items: design.items.map(item => {
      const current = variants.get(item.variantId);
      return {
        design_item_id: item.id,
        product_id: current?.product.id || '',
        variant_id: item.variantId,
        name: item.itemName,
        category_id: current?.product.category_id || '',
        position_x: Number(item.positionX),
        position_y: Number(item.positionY),
        scale: Number(item.scale),
        rotation: Number(item.rotation),
        layer_order: item.layerOrder,
        selected_color: item.selectedColor || '',
        quantity: item.quantity,
        unit_price: Number(item.unitPrice),
        image_url: item.imageUrl || current?.variant.imageUrl || current?.product.image_url || '',
        available_colors: current?.product.available_colors || []
      };
    }),
    previewImageUrl: design.previewImageUrl,
    basePrice: Number(design.basePrice),
    componentsPrice: Number(design.componentsPrice),
    accessoriesPrice: Number(design.accessoriesPrice),
    totalPrice: Number(design.totalPrice),
    savedAt: design.updatedAt
  };
}

export function studioDesignPayload(design) {
  const decimal2 = value => {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      throw new Error('Thông số vị trí hoặc biến đổi của thiết kế không hợp lệ.');
    }
    return Number(number.toFixed(2));
  };

  return {
    templateId: design.templateId,
    sizeId: design.sizeId,
    designName: design.name.trim(),
    dominantColor: design.dominantColor || null,
    previewImageUrl: null,
    components: design.components.map(component => ({
      componentId: component.componentId,
      selectedColor: component.supportsRecolor ? component.selectedColor || null : null,
      positionX: decimal2(component.positionX),
      positionY: decimal2(component.positionY),
      scale: decimal2(component.scale),
      rotation: decimal2(component.rotation),
      layerOrder: component.layerOrder
    })),
    items: design.items.map(item => ({
      variantId: item.variant_id,
      quantity: item.quantity,
      selectedColor: item.selected_color || null,
      positionX: decimal2(item.position_x),
      positionY: decimal2(item.position_y),
      scale: decimal2(item.scale),
      rotation: decimal2(item.rotation),
      layerOrder: item.layer_order
    }))
  };
}
