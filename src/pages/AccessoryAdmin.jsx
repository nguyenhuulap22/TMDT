import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AccessoryAdminPanel from '../components/admin/AccessoryAdminPanel';

export default function AccessoryAdmin() {
  return (
    <main className="min-h-screen bg-[#f7f5f8] p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <Link to="/admin" className="inline-flex items-center gap-2 text-sm text-[#766a79]">
          <ArrowLeft size={16} /> Quay lại Admin Dashboard
        </Link>
        <h1 className="heading text-3xl font-bold mt-5">Quản lý phụ kiện IdolCraft</h1>
        <p className="text-sm text-[#897e8f] mt-2">Cập nhật một lần để Cửa hàng và Mascot Studio cùng dùng catalog mới nhất.</p>
        <AccessoryAdminPanel />
      </div>
    </main>
  );
}
