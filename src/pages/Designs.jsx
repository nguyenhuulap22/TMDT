import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Edit3, ShoppingBag, Trash2 } from 'lucide-react';
import { money } from '../components/common';
import { designService } from '../services/designService';
import {
  mascot3dDesignService
} from '../services/mascot3dService';
import { mascot3dAdminService } from '../services/mascot3dAdminService';
import { useShopStore } from '../stores/useShopStore';

export default function Designs() {
  const [designs, setDesigns] = React.useState([]);
  const [mascots, setMascots] = React.useState([]);
  const [legacyDesigns, setLegacyDesigns] = React.useState([]);
  const [busy, setBusy] = React.useState(true);
  const { add, notify } = useShopStore();
  const navigate = useNavigate();

  const load = React.useCallback(() => {
    let active = true;
    Promise.all([
      designService.list(),
      mascot3dDesignService.listRemote(),
      mascot3dAdminService.listMascots({ purpose: 'studio' })
    ])
      .then(([legacyResult, saved3D, availableMascots]) => {
        if (!active) return;
        setLegacyDesigns(legacyResult.data || legacyResult || []);
        setDesigns(saved3D);
        setMascots(availableMascots);
      })
      .catch(error => notify(error.message || 'Không thể tải các thiết kế đã lưu.'))
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [notify]);

  React.useEffect(() => load(), [load]);

  const remove = async id => {
    if (!window.confirm('Xóa thiết kế 3D này?')) return;
    try {
      await mascot3dDesignService.removeRemote(id);
      setDesigns(await mascot3dDesignService.listRemote());
      notify('Đã xóa thiết kế 3D.');
    } catch (error) {
      notify(error.message || 'Không thể xóa thiết kế 3D.');
    }
  };

  const duplicate = async design => {
    try {
      const copy = await mascot3dDesignService.saveRemote({
        ...design,
        id: '',
        name: `${design.name || 'Mascot 3D'} bản sao`,
        createdAt: new Date().toISOString()
      });
      setDesigns(await mascot3dDesignService.listRemote());
      notify(`Đã nhân bản ${copy.name}.`);
    } catch (error) {
      notify(error.message || 'Không thể nhân bản thiết kế.');
    }
  };

  const addDesignToCart = design => {
    add({
      id: `design3d-${design.id}`,
      kind: 'design',
      name: design.name,
      price: design.total || 0,
      preview_image: design.preview_image,
      design,
      size: '20 cm',
      qty: 1
    });
  };

  return (
    <main className="container py-12">
      <p className="text-[10px] uppercase tracking-[.2em] text-[#bd789e] font-bold">Your creations</p>
      <div className="flex justify-between items-end mt-2">
        <h1 className="heading text-4xl font-bold">Thiết kế của tôi</h1>
        <Link to="/studio-3d" className="bg-[#44364d] text-white px-5 py-3 rounded-full text-xs">+ Tạo thiết kế 3D</Link>
      </div>
      {busy ? (
        <p className="py-20 text-center">Đang tải thiết kế...</p>
      ) : designs.length ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-8">
          {designs.map(design => {
            const character = mascots.find(item => item.id === design.mascot_id);
            const characterName = character?.name || design.mascot_id || 'Mascot 3D';
            return (
              <article key={design.id} className="bg-white rounded-[22px] p-4">
                <div className="studio-board rounded-2xl h-56 flex items-center justify-center overflow-hidden">
                  {design.preview_image
                    ? <img src={design.preview_image} alt={`Bản xem trước ${design.name}`} className="w-full h-full object-contain" />
                    : character?.thumbnailUrl
                      ? <img src={character.thumbnailUrl} alt={characterName} className="h-full object-contain" />
                      : <span className="text-sm text-[#897e8f]">Chưa có ảnh xem trước</span>}
                </div>
                <div className="flex justify-between mt-4 gap-3">
                  <div><h3 className="font-bold">{design.name}</h3><p className="text-xs text-[#897e8f] mt-1">{characterName} · {(design.items || []).length} sản phẩm</p></div>
                  <b>{money(design.total)}</b>
                </div>
                <small className="block text-[#897e8f] mt-2">{new Date(design.updatedAt || design.createdAt).toLocaleDateString('vi-VN')}</small>
                <div className="grid grid-cols-4 gap-2 mt-4">
                  <button onClick={() => navigate(`/studio-3d?id=${design.id}`)} className="border rounded-xl py-2 grid place-items-center" aria-label="Chỉnh sửa"><Edit3 size={15}/></button>
                  <button onClick={() => duplicate(design)} className="border rounded-xl py-2 grid place-items-center" aria-label="Nhân bản"><Copy size={15}/></button>
                  <button onClick={() => remove(design.id)} className="border rounded-xl py-2 grid place-items-center text-[#d96c75]" aria-label="Xóa"><Trash2 size={15}/></button>
                  <button onClick={() => addDesignToCart(design)} className="border rounded-xl py-2 grid place-items-center" aria-label="Thêm vào giỏ"><ShoppingBag size={15}/></button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-24">
          <div className="text-5xl">🐟</div>
          <h2 className="heading text-2xl font-bold mt-4">Chưa có thiết kế 3D</h2>
          <p className="text-[#897e8f] mt-2">Thiết kế đầu tiên đang chờ bạn trong Mascot Studio 3D.</p>
          <Link to="/studio-3d" className="inline-block mt-5 bg-[#44364d] text-white px-5 py-3 rounded-full">Bắt đầu thiết kế</Link>
        </div>
      )}

      {legacyDesigns.length > 0 && (
        <section className="mt-12 border-t pt-7">
          <h2 className="font-bold">Thiết kế 2D đã lưu trước đây</h2>
          <p className="text-sm text-[#897e8f] mt-1">Các thiết kế cũ được giữ nguyên trong kho lưu trữ và không bị xóa khi chuyển sang Studio 3D.</p>
          <ul className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {legacyDesigns.map(design => (
              <li key={design.id} className="rounded-xl bg-white px-4 py-3 text-sm">
                <b>{design.name || 'Thiết kế cũ'}</b>
                <span className="block text-xs text-[#897e8f] mt-1">{design.createdAt ? new Date(design.createdAt).toLocaleDateString('vi-VN') : 'Ngày chưa rõ'} · Chỉ lưu trữ</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
