import React from 'react';
import MascotPreview from '../components/MascotPreview';
import { mascotPngTestTemplate } from '../data/mascotPngTestTemplate';

const missingHairLayer = {
  id: 'mascot-png-test-missing-hair',
  template_id: mascotPngTestTemplate.id,
  component_type: 'hair',
  option_id: 'hair-missing',
  asset_url: '/mascots/png-test/missing-hair.png',
  position_x: 0,
  position_y: 0,
  width: 250,
  height: 300,
  rotation: 0,
  scale: 1,
  layer_order: 35,
  active: true,
  is_placeholder: false
};

export default function MascotPngTest() {
  const [template, setTemplate] = React.useState(mascotPngTestTemplate);
  const [showMissingLayer, setShowMissingLayer] = React.useState(false);

  const updateEyePosition = offset => {
    setTemplate(current => ({
      ...current,
      layers: current.layers.map(layer => layer.component_type === 'eyes'
        ? { ...layer, position_x: layer.position_x + offset }
        : layer)
    }));
  };

  const displayedTemplate = showMissingLayer
    ? { ...template, layers: [...template.layers, missingHairLayer] }
    : template;
  const design = {
    body: 'bunny',
    color: 'color0',
    eyes: 'eyes-test',
    mouth: 'mouth-test',
    ears: 'ears-test',
    hair: showMissingLayer ? 'hair-missing' : undefined,
    mascot_template: displayedTemplate
  };

  return (
    <main className="container py-10">
      <header className="mb-6">
        <p className="text-xs uppercase tracking-[.18em] text-[#bd789e] font-bold">Developer test</p>
        <h1 className="heading text-3xl font-bold mt-1">Mascot PNG layer test</h1>
        <p className="text-sm text-[#766a79] mt-2">
          Artwork minh họa được tạo riêng để thử renderer; không phải thiết kế sản xuất.
        </p>
      </header>

      <section className="grid lg:grid-cols-2 gap-5">
        <article className="bg-white rounded-2xl p-5">
          <h2 className="heading font-bold text-xl">PNG layers</h2>
          <div className="studio-board rounded-xl min-h-[380px] mt-3 flex items-center justify-center">
            <div className="w-[250px] h-[300px]">
              <MascotPreview design={design} showName={false} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-4">
            <button
              type="button"
              onClick={() => updateEyePosition(10)}
              className="border rounded-lg px-3 py-2 text-sm"
            >
              Dịch layer mắt +10 px
            </button>
            <button
              type="button"
              onClick={() => updateEyePosition(-10)}
              className="border rounded-lg px-3 py-2 text-sm"
            >
              Dịch layer mắt −10 px
            </button>
            <button
              type="button"
              aria-pressed={showMissingLayer}
              onClick={() => setShowMissingLayer(value => !value)}
              className="border rounded-lg px-3 py-2 text-sm"
            >
              {showMissingLayer ? 'Ẩn layer PNG thiếu' : 'Thử layer PNG thiếu'}
            </button>
          </div>
        </article>

        <article className="bg-white rounded-2xl p-5">
          <h2 className="heading font-bold text-xl">SVG renderer hiện tại</h2>
          <div className="studio-board rounded-xl min-h-[380px] mt-3 flex items-center justify-center">
            <div className="w-[250px] h-[300px]">
              <MascotPreview
                design={{ body: 'bunny', color: 'color0', eyes: 'eyes1', mouth: 'mouth0' }}
                showName={false}
              />
            </div>
          </div>
          <p className="text-xs text-[#766a79] mt-3">
            Preview đối chiếu để xác nhận dữ liệu SVG cũ tiếp tục render bình thường.
          </p>
        </article>
      </section>

      <section className="bg-white rounded-2xl p-5 mt-5">
        <h2 className="heading font-bold text-lg">Metadata layer đang render</h2>
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b text-[#766a79]">
                <th className="py-2 pr-3">Layer / thứ tự</th>
                <th className="py-2 pr-3">Asset</th>
                <th className="py-2 pr-3">X / Y</th>
                <th className="py-2">W × H</th>
              </tr>
            </thead>
            <tbody>
              {displayedTemplate.layers.map(layer => (
                <tr key={layer.id} className="border-b last:border-0">
                  <td className="py-2 pr-3">{layer.component_type} / {layer.layer_order}</td>
                  <td className="py-2 pr-3">{layer.asset_url}</td>
                  <td className="py-2 pr-3">{layer.position_x} / {layer.position_y}</td>
                  <td className="py-2">{layer.width} × {layer.height}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
