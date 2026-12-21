import React from 'react';
import { Plus, Search, Pencil, Trash2, Eye, Pause, Play } from 'lucide-react';
import { voucherService } from '../services/voucherService';
import { money } from '../components/common';
import { categoryService } from '../services/categoryService';

const blank=()=>({code:'',name:'',description:'',type:'fixed',value:'',maxDiscount:'',minSubtotal:'',startDate:new Date().toISOString().slice(0,10),endDate:new Date(Date.now()+90*86400000).toISOString().slice(0,10),totalLimit:'1000',usedCount:0,perCustomerLimit:'1',scopeType:'all',scopeIds:[],newCustomerOnly:false,active:true,public:true});
const typeNames={percent:'Giảm phần trăm',fixed:'Giảm cố định'};

export default function VoucherAdmin(){
  const [items,setItems]=React.useState([]);
  const [categories,setCategories]=React.useState([]);
  const [query,setQuery]=React.useState('');
  const [filter,setFilter]=React.useState('all');
  const [draft,setDraft]=React.useState(null);
  const [detail,setDetail]=React.useState(null);
  const [deleteTarget,setDeleteTarget]=React.useState(null);
  const [error,setError]=React.useState('');
  const [toast,setToast]=React.useState('');
  const [loading,setLoading]=React.useState(true);
  const load=React.useCallback(async()=>{
    setLoading(true);
    setError('');
    try {
      const result=await voucherService.list();
      setItems(result.data||[]);
    } catch(loadError) {
      setError(loadError.message||'Không thể tải Voucher từ Backend.');
    } finally {
      setLoading(false);
    }
  },[]);
  React.useEffect(()=>{
    const loadCategories=()=>categoryService.list()
      .then(result=>setCategories(result.data||[]))
      .catch(loadError=>setError(loadError.message||'Không thể tải danh mục áp dụng Voucher.'));
    load();
    loadCategories();
  },[load]);
  const notify=text=>{setToast(text);setTimeout(()=>setToast(''),2600)};
  const today=new Date().toISOString().slice(0,10);
  const stats={
    total:items.length,
    active:items.filter(v=>v.active&&v.endDate>=today).length,
    expired:items.filter(v=>v.endDate<today).length,
    usageCount:items.reduce((sum,v)=>sum+Number(v.usedCount||0),0)
  };
  const filtered=items.filter(v=>(!query||`${v.code} ${v.name}`.toLowerCase().includes(query.toLowerCase()))&&(filter==='all'||(filter==='active'&&v.active&&v.endDate>=today)||(filter==='expired'&&v.endDate<today)||(filter==='paused'&&!v.active)));
  const save=async event=>{event.preventDefault();setError('');try{await voucherService.save(draft);setDraft(null);await load();notify('Đã lưu Voucher.')}catch(saveError){setError(saveError.message)}};
  const remove=async()=>{try{await voucherService.remove(deleteTarget.id);setDeleteTarget(null);await load();notify('Đã xóa hoặc ngừng Voucher.')}catch(removeError){setError(removeError.message)}};
  const toggle=async v=>{try{await voucherService.save({...v,active:!v.active});await load();notify(v.active?'Đã tạm dừng Voucher.':'Đã bật Voucher.')}catch(toggleError){setError(toggleError.message)}};
  const update=(key,value)=>setDraft(previous=>({...previous,[key]:value}));
  return <div className="admin-page">
    {toast&&<div className="admin-toast">{toast}</div>}
    <div className="admin-page-toolbar"><div><p>Marketing & Voucher</p><h2>Khuyến mãi & Voucher</h2></div><button className="admin-primary-button" onClick={()=>{setError('');setDraft(blank())}}><Plus size={16}/>Thêm Voucher</button></div>
    <div className="voucher-admin-stats"><Stat label="Tổng số Voucher" value={stats.total}/><Stat label="Đang hoạt động" value={stats.active}/><Stat label="Đã hết hạn" value={stats.expired}/><Stat label="Lượt sử dụng" value={stats.usageCount}/></div>
    <div className="admin-table-card"><div className="admin-table-tools"><label><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tìm mã hoặc tên chương trình"/></label><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tất cả</option><option value="active">Đang hoạt động</option><option value="paused">Đang tạm dừng</option><option value="expired">Đã hết hạn</option></select></div>
      {loading?<div className="account-empty">Đang tải Voucher...</div>:error?<div role="alert" className="account-empty">{error}<button onClick={load} className="ml-3 underline">Thử lại</button></div>:filtered.length?<div className="admin-table-wrap"><table className="admin-table voucher-table"><thead><tr><th>Mã / chương trình</th><th>Loại giảm</th><th>Mức giảm</th><th>Điều kiện</th><th>Thời hạn</th><th>Lượt dùng</th><th>Trạng thái</th><th /></tr></thead><tbody>{filtered.map(v=><tr key={v.id}><td><b>{v.code}</b><small>{v.name}</small></td><td>{typeNames[v.type]}</td><td>{v.type==='percent'?`${v.value}%`:money(v.value)}</td><td>{v.scopeType==='all'?'Toàn cửa hàng':v.scopeType==='category'?`Danh mục: ${(v.scopeIds||[]).map(id=>categories.find(category=>category.id===categoryService.canonicalId(id))?.name||id).join(', ')}`:`Sản phẩm: ${(v.scopeIds||[]).join(', ')}`}<small>Tối thiểu {money(v.minSubtotal||0)}</small></td><td>{v.startDate}<br/>→ {v.endDate}</td><td>{v.usedCount||0}/{v.totalLimit||'∞'}</td><td><span className={`admin-status ${v.active?(v.endDate<today?'muted':'success'):'muted'}`}>{v.active?(v.endDate<today?'Hết hạn':'Đang hoạt động'):'Tạm dừng'}</span></td><td><div className="admin-row-actions"><button title="Xem" onClick={()=>setDetail(v)}><Eye size={15}/></button><button title="Sửa" onClick={()=>setDraft({...v,value:String(v.value),maxDiscount:v.maxDiscount==null?'':String(v.maxDiscount),minSubtotal:String(v.minSubtotal||0),totalLimit:String(v.totalLimit||0),perCustomerLimit:String(v.perCustomerLimit||1),scopeIds:[...(v.scopeIds||[])]})}><Pencil size={15}/></button><button title={v.active?'Tạm dừng':'Bật'} onClick={()=>toggle(v)}>{v.active?<Pause size={15}/>:<Play size={15}/>}</button><button title="Xóa" onClick={()=>setDeleteTarget(v)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>:<div className="account-empty">Chưa có Voucher phù hợp.</div>}
    </div>
    {draft&&<div className="voucher-modal-backdrop" onMouseDown={()=>setDraft(null)}><form className="voucher-modal" onSubmit={save} onMouseDown={e=>e.stopPropagation()}><div className="voucher-modal-head"><div><p>{draft.id?'Chỉnh sửa':'Thêm mới'} Voucher</p><h3>{draft.code||'Mã giảm giá mới'}</h3></div><button type="button" onClick={()=>setDraft(null)}>×</button></div>{error&&<p className="voucher-error">{error}</p>}<div className="voucher-form-grid">
      <Field label="Mã giảm giá *" value={draft.code} onChange={v=>update('code',v.toUpperCase())}/>
      <Field label="Tên chương trình *" value={draft.name} onChange={v=>update('name',v)} />
      <label>Loại giảm giá<select value={draft.type} onChange={e=>update('type',e.target.value)}><option value="percent">Giảm phần trăm</option><option value="fixed">Giảm số tiền cố định</option></select></label>
      <Field label={draft.type==='percent'?'Giá trị (%) *':'Giá trị giảm *'} type="number" value={draft.value} onChange={v=>update('value',v)} />
      <Field label="Giảm tối đa" type="number" value={draft.maxDiscount} onChange={v=>update('maxDiscount',v)} />
      <Field label="Đơn tối thiểu" type="number" value={draft.minSubtotal} onChange={v=>update('minSubtotal',v)} />
      <Field label="Ngày bắt đầu" type="date" value={draft.startDate} onChange={v=>update('startDate',v)} />
      <Field label="Ngày kết thúc" type="date" value={draft.endDate} onChange={v=>update('endDate',v)} />
      <Field label="Tổng lượt sử dụng" type="number" value={draft.totalLimit} onChange={v=>update('totalLimit',v)} />
      <Field label="Giới hạn mỗi khách" type="number" value={draft.perCustomerLimit} onChange={v=>update('perCustomerLimit',v)} />
      <label>Phạm vi áp dụng<select value={draft.scopeType} onChange={e=>update('scopeType',e.target.value)}><option value="all">Toàn cửa hàng</option><option value="category">Theo danh mục</option><option value="product">Theo sản phẩm</option></select></label>
      {draft.scopeType==='category'&&<label>Danh mục<select multiple value={(draft.scopeIds||[]).map(id=>categoryService.canonicalId(id))} onChange={e=>update('scopeIds',[...e.target.selectedOptions].map(o=>o.value))}>{categories.map(category=><option key={category.id} value={category.id}>{category.name}{category.active===false?' · Đang ẩn':''}</option>)}</select></label>}
      {draft.scopeType==='product'&&<Field label="ID sản phẩm (dấu phẩy)" value={(draft.scopeIds||[]).join(',')} onChange={v=>update('scopeIds',v.split(',').map(x=>x.trim()).filter(Boolean))}/>}
      <label className="voucher-wide">Mô tả<textarea rows="3" value={draft.description} onChange={e=>update('description',e.target.value)}/></label>
      <label className="voucher-check"><input type="checkbox" checked={draft.newCustomerOnly} onChange={e=>update('newCustomerOnly',e.target.checked)}/> Chỉ khách hàng mới</label>
      <label className="voucher-check"><input type="checkbox" checked={draft.active} onChange={e=>update('active',e.target.checked)}/> Đang hoạt động</label>
      <label className="voucher-check"><input type="checkbox" checked={draft.public} onChange={e=>update('public',e.target.checked)}/> Công khai</label>
    </div><div className="voucher-modal-actions"><button type="button" onClick={()=>setDraft(null)}>Hủy</button><button>Lưu Voucher</button></div></form></div>}
    {detail&&<div className="voucher-modal-backdrop" onMouseDown={()=>setDetail(null)}><div className="voucher-modal voucher-detail" onMouseDown={e=>e.stopPropagation()}><div className="voucher-modal-head"><div><p>Chi tiết Voucher</p><h3>{detail.code}</h3></div><button onClick={()=>setDetail(null)}>×</button></div><div className="voucher-detail-grid"><Detail label="Tên chương trình" value={detail.name}/><Detail label="Loại giảm" value={typeNames[detail.type]}/><Detail label="Giá trị" value={detail.type==='percent'?`${detail.value}%`:money(detail.value)}/><Detail label="Đã dùng" value={`${detail.usedCount||0}/${detail.totalLimit||'Không giới hạn'}`}/><Detail label="Giới hạn mỗi khách" value={detail.perCustomerLimit}/><Detail label="Thời gian" value={`${detail.startDate} → ${detail.endDate}`}/><Detail label="Tối thiểu" value={money(detail.minSubtotal||0)}/><Detail label="Chế độ" value={detail.public?'Công khai':'Riêng tư'}/></div></div></div>}
    {deleteTarget&&<div className="voucher-modal-backdrop" onMouseDown={()=>setDeleteTarget(null)}><div className="voucher-confirm" onMouseDown={e=>e.stopPropagation()}><h3>Xác nhận xóa Voucher</h3><p>{deleteTarget.usedCount>0?'Voucher đã có lượt sử dụng và sẽ được ngừng thay vì xóa vĩnh viễn.':`Xóa mã ${deleteTarget.code}?`}</p><div><button onClick={()=>setDeleteTarget(null)}>Hủy</button><button onClick={remove}>Xác nhận</button></div></div></div>}
  </div>
}
function Stat({label,value}){return <div><span>{label}</span><b>{value}</b></div>}
function Field({label,value,onChange,type='text'}){return <label>{label}<input type={type} value={value??''} onChange={e=>onChange(e.target.value)}/></label>}
function Detail({label,value}){return <div><small>{label}</small><b>{value}</b></div>}
