import { useEffect, useState, useCallback } from 'react';
import { Store } from 'lucide-react';
import Storefront from './components/Storefront';
import AdminDashboard from './components/AdminDashboard';
import { getOrders, getProducts, getStoreSettings } from './lib/store';
import { isSupabaseConfigured } from './lib/supabase';

function isAdminPath() {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.toLowerCase();
  return path === '/admin' || hash === '#/admin' || hash === '#admin';
}

export default function App() {
  const [view, setView] = useState(() => (isAdminPath() ? 'admin' : 'store'));
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [settings, setSettings] = useState({
    is_open: true,
    store_name: 'Cipukey',
    qris_image_url: '/qris-dummy.svg',
    bank_info: 'BCA 1234567890 a.n. Cipukey',
    whatsapp_number: '6283184445390',
    admin_password_hash: '',
  });
  const [loading, setLoading] = useState(true);
  const [splashDone, setSplashDone] = useState(() => isAdminPath());
  const [dbError, setDbError] = useState('');

  const loadAll = useCallback(async () => {
    setDbError('');
    try {
      const [prods, ords, sett] = await Promise.all([
        getProducts(),
        getOrders(),
        getStoreSettings(),
      ]);
      setProducts(prods);
      setOrders(ords);
      setSettings(sett);
    } catch (err) {
      setDbError(err?.message || 'Gagal terhubung ke database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const onRouteChange = () => {
      setView(isAdminPath() ? 'admin' : 'store');
      loadAll();
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);

    async function init() {
      const minSplashDelay = isAdminPath()
        ? Promise.resolve()
        : new Promise((resolve) => setTimeout(resolve, 1000));
      try {
        const [[prods, ords, sett]] = await Promise.all([
          Promise.all([getProducts(), getOrders(), getStoreSettings()]),
          minSplashDelay,
        ]);
        if (!active) return;
        setProducts(prods);
        setOrders(ords);
        setSettings(sett);
      } catch (err) {
        if (active) setDbError(err?.message || 'Gagal terhubung ke database.');
      } finally {
        if (active) {
          setLoading(false);
          setTimeout(() => {
            if (active) setSplashDone(true);
          }, 380);
        }
      }
    }

    init();
    return () => {
      active = false;
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, [loadAll]);

  function goToStore() {
    window.history.pushState(null, '', '/');
    loadAll();
    setView('store');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div>
      {!splashDone && (
        <div
          className={`splash-screen ${!loading ? 'done' : ''}`}
          aria-hidden={!loading}
        >
          <img
            src="/logo-cipukey.jpg"
            alt={settings.store_name}
            className="splash-logo-img"
          />
          <div className="splash-title">{settings.store_name}</div>
          <div className="splash-bar">
            <div className="splash-bar-fill" />
          </div>
          <div className="splash-caption">Menyiapkan menu hangat...</div>
        </div>
      )}

      <header className="site-header">
        <div className="container header-inner">
          <a
            href="#beranda"
            className="brand-logo"
            onClick={(e) => {
              e.preventDefault();
              if (view === 'admin') {
                goToStore();
              } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          >
            <img
              src="/logo-cipukey.jpg"
              alt={settings.store_name}
              className="brand-logo-img"
            />
            <div>
              <div className="brand-name">{settings.store_name}</div>
              <div className="brand-sub">
                {view === 'admin'
                  ? isSupabaseConfigured
                    ? 'Admin • Supabase'
                    : 'Admin • Mode Lokal'
                  : 'Freshly Made Crispy'}
              </div>
            </div>
          </a>

          {view === 'store' && (
            <nav className="header-nav" aria-label="Navigasi utama">
              <a href="#beranda" className="nav-link active">
                Beranda
              </a>
              <a href="#tentang" className="nav-link">
                Tentang Kami
              </a>
              <a href="#menu-kami" className="nav-link">
                Menu Kami
              </a>
            </nav>
          )}

          <div className="header-actions">
            <span
              className={`status-pill ${settings.is_open ? 'open' : 'closed'}`}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'currentColor',
                }}
              />
              {settings.is_open ? 'Buka' : 'Tutup'}
            </span>

            {view === 'admin' && (
              <button
                type="button"
                className="btn-outline"
                onClick={goToStore}
              >
                <Store size={16} />
                Lihat Toko
              </button>
            )}
          </div>
        </div>
      </header>

      {loading ? (
        <div
          className="container"
          style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}
        >
          Memuat data...
        </div>
      ) : view === 'store' ? (
        <Storefront products={products} settings={settings} />
      ) : (
        <AdminDashboard
          products={products}
          orders={orders}
          settings={settings}
          dbError={dbError}
          onRefresh={loadAll}
        />
      )}
    </div>
  );
}
