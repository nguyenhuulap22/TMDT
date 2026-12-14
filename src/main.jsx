import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles.css';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('IdolCraft failed to render:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="container py-24 text-center">
          <div className="text-5xl">✿</div>
          <h1 className="heading mt-5 text-3xl font-bold">Đã xảy ra lỗi khi tải IdolCraft</h1>
          <p className="mt-3 text-sm text-[#897e8f]">Vui lòng tải lại trang để tiếp tục mua sắm.</p>
          <button onClick={() => window.location.reload()} className="mt-6 rounded-full bg-[#44364d] px-6 py-3 text-white">Tải lại trang</button>
        </main>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Không tìm thấy phần tử #root trong index.html.');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppErrorBoundary>
  </React.StrictMode>,
);