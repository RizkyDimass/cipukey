import { useState } from 'react';
import {
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Store,
  Package,
  ClipboardList,
  ImagePlus,
  Pencil,
  QrCode,
  X,
  LogOut,
  KeyRound,
} from 'lucide-react';
import {
  addProduct,
  deleteOrder,
  deleteProduct,
  updateAdminPassword,
  updateOrderStatus,
  updateProduct,
  updateStoreSettings,
  verifyAdminPassword,
} from '../lib/store';
import { compressImageFile } from '../lib/image';
import { isSupabaseConfigured } from '../lib/supabase';

const SESSION_KEY = 'cipukey_admin_auth';
const ATTEMPT_KEY = 'cipukey_admin_attempts';
const LOCK_KEY = 'cipukey_admin_lock_until';

function getSessionToken(settings) {
  return settings?.admin_password_hash || 'default_v1';
}

function formatRupiah(num) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(num);
}

const EMPTY_PRODUCT_FORM = {
  name: '',
  price: '',
  description: '',
  badge: '',
  image_url: '/cipuk-hero.svg',
};

export default function AdminDashboard({
  products,
  orders,
  settings,
  dbError,
  onRefresh,
}) {
  const [unlocked, setUnlocked] = useState(
    () => sessionStorage.getItem(SESSION_KEY) === getSessionToken(settings)
  );
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [checkingLogin, setCheckingLogin] = useState(false);
  const [activeTab, setActiveTab] = useState('orders');

  // Form tambah / edit produk
  const [editingId, setEditingId] = useState(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [imageError, setImageError] = useState('');
  const [productSaveError, setProductSaveError] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  // Pengaturan QRIS & Bank
  const [qrisPreview, setQrisPreview] = useState(
    settings.qris_image_url || '/qris-dummy.svg'
  );
  const [bankInfo, setBankInfo] = useState(settings.bank_info || '');
  const [whatsappNumber, setWhatsappNumber] = useState(
    settings.whatsapp_number || '6283184445390'
  );
  const [storeName, setStoreName] = useState(settings.store_name || 'Cipukey');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');

  // Ubah Password Admin
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  async function handleUnlock(e) {
    e.preventDefault();
    setPinError('');

    const lockUntil = Number(sessionStorage.getItem(LOCK_KEY) || 0);
    if (lockUntil > Date.now()) {
      const secs = Math.ceil((lockUntil - Date.now()) / 1000);
      setPinError(`Terlalu banyak percobaan. Tunggu ${secs} detik.`);
      return;
    }

    setCheckingLogin(true);
    try {
      const valid = await verifyAdminPassword(pinInput, settings);
      if (valid) {
        sessionStorage.removeItem(ATTEMPT_KEY);
        sessionStorage.removeItem(LOCK_KEY);
        sessionStorage.setItem(SESSION_KEY, getSessionToken(settings));
        setUnlocked(true);
        setPinInput('');
      } else {
        const nextAttempts = Number(sessionStorage.getItem(ATTEMPT_KEY) || 0) + 1;
        if (nextAttempts >= 5) {
          sessionStorage.setItem(LOCK_KEY, String(Date.now() + 30000));
          sessionStorage.setItem(ATTEMPT_KEY, '0');
          setPinError('5× salah. Login dikunci selama 30 detik.');
        } else {
          sessionStorage.setItem(ATTEMPT_KEY, String(nextAttempts));
          setPinError(`Password salah (sisa percobaan: ${5 - nextAttempts}).`);
        }
      }
    } finally {
      setCheckingLogin(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    setUnlocked(false);
    setPinInput('');
    setPinError('');
  }

  async function handleToggleStore() {
    await updateStoreSettings({ is_open: !settings.is_open });
    onRefresh();
  }

  async function handleTogglePayment(order) {
    const next =
      order.payment_status === 'Sudah Bayar' ? 'Belum Bayar' : 'Sudah Bayar';
    await updateOrderStatus(order.id, { payment_status: next });
    onRefresh();
  }

  async function handleToggleOrderStatus(order) {
    const next = order.order_status === 'Selesai' ? 'Diproses' : 'Selesai';
    await updateOrderStatus(order.id, { order_status: next });
    onRefresh();
  }

  async function handleDeleteOrder(id) {
    if (!confirm('Hapus pesanan ini?')) return;
    await deleteOrder(id);
    onRefresh();
  }

  async function handleProductPhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError('');
    try {
      const compressed = await compressImageFile(file);
      setProductForm((prev) => ({ ...prev, image_url: compressed }));
    } catch (err) {
      setImageError(err.message || 'Gagal memproses foto.');
    }
  }

  function startEditProduct(product) {
    setEditingId(product.id);
    setProductForm({
      name: product.name || '',
      price: String(product.price ?? ''),
      description: product.description || '',
      badge: product.badge || '',
      image_url: product.image_url || '/cipuk-hero.svg',
    });
    setImageError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEditProduct() {
    setEditingId(null);
    setProductForm(EMPTY_PRODUCT_FORM);
    setImageError('');
    setProductSaveError('');
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    if (!productForm.name.trim() || !productForm.price) return;
    setSavingProduct(true);
    setProductSaveError('');
    try {
      const payload = {
        name: productForm.name.trim(),
        price: Number(productForm.price),
        description: productForm.description.trim(),
        badge: productForm.badge.trim(),
        image_url: productForm.image_url.trim() || '/cipuk-hero.svg',
      };

      if (editingId) {
        await updateProduct(editingId, payload);
      } else {
        await addProduct({ ...payload, is_available: true });
      }
      cancelEditProduct();
      onRefresh();
    } catch (err) {
      setProductSaveError(
        err?.message || 'Gagal menyimpan produk ke database.'
      );
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleToggleProduct(product) {
    await updateProduct(product.id, { is_available: !product.is_available });
    onRefresh();
  }

  async function handleDeleteProduct(id) {
    if (!confirm('Hapus produk ini?')) return;
    if (editingId === id) cancelEditProduct();
    await deleteProduct(id);
    onRefresh();
  }

  async function handleQrisUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 700, 0.85);
      setQrisPreview(compressed);
    } catch (err) {
      alert(err.message || 'Gagal mengunggah gambar QRIS.');
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSavedMsg('');
    try {
      await updateStoreSettings({
        store_name: storeName.trim() || 'Cipukey',
        qris_image_url: qrisPreview.trim() || '/qris-dummy.svg',
        bank_info: bankInfo.trim(),
        whatsapp_number: whatsappNumber.trim(),
      });
      setSettingsSavedMsg('Pengaturan toko berhasil disimpan.');
      onRefresh();
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleUpdatePassword(e) {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setSavingPassword(true);
    try {
      const updated = await updateAdminPassword(
        currentPassword,
        newPassword,
        settings
      );
      sessionStorage.setItem(SESSION_KEY, getSessionToken(updated));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Password admin berhasil diperbarui!');
      onRefresh();
    } catch (err) {
      setPasswordError(err.message || 'Gagal memperbarui password.');
    } finally {
      setSavingPassword(false);
    }
  }

  if (!unlocked) {
    return (
      <div className="container">
        <div className="pin-card">
          <div className="pin-icon-wrap">
            <Lock size={26} color="#d91e2a" />
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 800 }}>
            Masuk Admin
          </h2>
          <p style={{ margin: '0 0 18px', fontSize: 13, color: '#64748b' }}>
            Halaman terproteksi. Masukkan password admin untuk melanjutkan.
          </p>
          <form onSubmit={handleUnlock}>
            <input
              type="password"
              className="form-input"
              placeholder="Password (default: 1234)"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              style={{ textAlign: 'center', fontSize: 16, letterSpacing: 3 }}
              autoFocus
              required
            />
            {pinError && <p className="error-text">{pinError}</p>}
            <button
              type="submit"
              className="btn-primary"
              style={{ width: '100%', marginTop: 14 }}
              disabled={checkingLogin}
            >
              {checkingLogin ? 'Memverifikasi...' : 'Masuk Dashboard'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const totalPorsi = orders.reduce((sum, o) => sum + Number(o.quantity || 0), 0);
  const totalOmzet = orders.reduce(
    (sum, o) => sum + Number(o.total_price || 0),
    0
  );
  const totalCash = orders
    .filter((o) => o.payment_method === 'Cash')
    .reduce((sum, o) => sum + Number(o.total_price || 0), 0);
  const totalNonCash = totalOmzet - totalCash;

  return (
    <div className="container admin-wrap">
      <div className="admin-header">
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 800 }}>
            Dashboard Admin
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
            Pantau pesanan masuk &amp; kelola menu {settings.store_name}.
          </p>
        </div>
        <div className="admin-header-actions">
          <button
            type="button"
            className="btn-outline"
            onClick={handleToggleStore}
          >
            <Store size={16} />
            {settings.is_open ? 'Tutup Toko' : 'Buka Toko'}
          </button>
          <button type="button" className="btn-outline" onClick={onRefresh}>
            <RefreshCw size={16} />
            Refresh
          </button>
          <button
            type="button"
            className="btn-outline"
            onClick={handleLogout}
            style={{ color: '#d91e2a', borderColor: '#fecaca' }}
          >
            <LogOut size={16} />
            Keluar
          </button>
        </div>
      </div>

      {/* Status Koneksi Database */}
      {dbError ? (
        <div
          style={{
            background: '#fee2e2',
            color: '#991b1b',
            border: '1px solid #fecaca',
            padding: '12px 16px',
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 700,
            marginBottom: 18,
          }}
        >
          Error koneksi Supabase: {dbError} — Pastikan file{' '}
          <code>supabase/schema.sql</code> sudah dijalankan di SQL Editor Supabase.
        </div>
      ) : !isSupabaseConfigured ? (
        <div
          style={{
            background: '#fef3c7',
            color: '#92400e',
            border: '1px solid #fde68a',
            padding: '12px 16px',
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 700,
            marginBottom: 18,
          }}
        >
          Mode Lokal aktif (data hanya tersimpan di browser ini, belum masuk ke
          Supabase). Tambahkan <code>VITE_SUPABASE_URL</code> dan{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> lalu redeploy agar tersimpan ke
          Supabase.
        </div>
      ) : null}

      {/* Ringkasan */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Order</div>
          <div className="stat-value">{orders.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Porsi Terjual</div>
          <div className="stat-value">{totalPorsi}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Pemasukan</div>
          <div className="stat-value" style={{ color: '#d91e2a' }}>
            {formatRupiah(totalOmzet)}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Cash / QRIS &amp; TF</div>
          <div className="stat-sub-value">
            <div>Cash: {formatRupiah(totalCash)}</div>
            <div>QRIS/TF: {formatRupiah(totalNonCash)}</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-bar">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
          onClick={() => setActiveTab('orders')}
        >
          <ClipboardList size={15} />
          Pesanan ({orders.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'products' ? 'active' : ''}`}
          onClick={() => setActiveTab('products')}
        >
          <Package size={15} />
          Produk ({products.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          <QrCode size={15} />
          QRIS &amp; Toko
        </button>
      </div>

      {activeTab === 'orders' && (
        <div className="table-card">
          {orders.length === 0 ? (
            <div style={{ padding: 36, textAlign: 'center', color: '#64748b' }}>
              Belum ada pesanan masuk.
            </div>
          ) : (
            <table className="orders-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Nama</th>
                  <th>Pesanan</th>
                  <th>Total</th>
                  <th>Metode</th>
                  <th>Bayar</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong>{order.order_code}</strong>
                    </td>
                    <td>
                      <strong>{order.customer_name}</strong>
                      {order.notes && (
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          Catatan: {order.notes}
                        </div>
                      )}
                    </td>
                    <td>
                      {order.quantity}× {order.product_name}
                    </td>
                    <td>
                      <strong>{formatRupiah(order.total_price)}</strong>
                    </td>
                    <td>{order.payment_method}</td>
                    <td>
                      <button
                        type="button"
                        className={`badge-btn ${
                          order.payment_status === 'Sudah Bayar'
                            ? 'badge-paid'
                            : 'badge-unpaid'
                        }`}
                        onClick={() => handleTogglePayment(order)}
                      >
                        {order.payment_status}
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`badge-btn ${
                          order.order_status === 'Selesai'
                            ? 'badge-done'
                            : 'badge-process'
                        }`}
                        onClick={() => handleToggleOrderStatus(order)}
                      >
                        {order.order_status}
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn-icon-danger"
                        onClick={() => handleDeleteOrder(order.id)}
                        title="Hapus"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'products' && (
        <div className="admin-products-grid">
          <div className="panel-card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <h3 className="panel-title" style={{ margin: 0 }}>
                {editingId ? <Pencil size={18} /> : <Plus size={18} />}
                {editingId ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={cancelEditProduct}
                >
                  <X size={14} />
                  Batal
                </button>
              )}
            </div>

            <form onSubmit={handleSaveProduct}>
              {/* Preview & Upload Foto */}
              <div className="form-group">
                <label className="form-label">Foto Produk</label>
                <div className="photo-upload-box">
                  <img
                    src={productForm.image_url || '/cipuk-hero.svg'}
                    alt="Preview produk"
                    className="photo-preview"
                  />
                  <div className="photo-upload-controls">
                    <label className="upload-btn-label">
                      <ImagePlus size={15} />
                      Pilih Foto dari HP/Laptop
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleProductPhotoUpload}
                        hidden
                      />
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      style={{ fontSize: 12, padding: '8px 10px' }}
                      placeholder="Atau tempel URL foto..."
                      value={productForm.image_url}
                      onChange={(e) =>
                        setProductForm((p) => ({
                          ...p,
                          image_url: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
                {imageError && <p className="error-text">{imageError}</p>}
              </div>

              <div className="form-group">
                <label className="form-label">Nama Produk</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Contoh: Cipuk Keju Lumer"
                  value={productForm.name}
                  onChange={(e) =>
                    setProductForm((p) => ({ ...p, name: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label className="form-label">Harga (Rp)</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="15000"
                    value={productForm.price}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, price: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Label (Opsional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Best Seller"
                    value={productForm.badge}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, badge: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Deskripsi</label>
                <textarea
                  rows={2}
                  className="form-textarea"
                  placeholder="Deskripsi singkat rasa, isi, atau level pedas..."
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm((p) => ({
                      ...p,
                      description: e.target.value,
                    }))
                  }
                />
              </div>

              {productSaveError && <p className="error-text">{productSaveError}</p>}

              <button
                type="submit"
                className="btn-primary"
                style={{ width: '100%' }}
                disabled={savingProduct}
              >
                {savingProduct
                  ? 'Menyimpan...'
                  : editingId
                    ? 'Simpan Perubahan'
                    : 'Tambah Produk'}
              </button>
            </form>
          </div>

          <div className="admin-product-list">
            {products.map((product) => (
              <div key={product.id} className="admin-product-item">
                <img
                  className="admin-product-thumb"
                  src={product.image_url || '/cipuk-hero.svg'}
                  alt={product.name}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4 style={{ margin: '0 0 2px', fontSize: 15, fontWeight: 800 }}>
                    {product.name}
                  </h4>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 800,
                      color: '#d91e2a',
                      marginBottom: 8,
                    }}
                  >
                    {formatRupiah(product.price)}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button
                      type="button"
                      className={`badge-btn ${
                        product.is_available ? 'badge-paid' : 'badge-unpaid'
                      }`}
                      onClick={() => handleToggleProduct(product)}
                    >
                      {product.is_available ? 'Tersedia' : 'Habis'}
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      onClick={() => startEditProduct(product)}
                    >
                      <Pencil size={12} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn-icon-danger"
                      onClick={() => handleDeleteProduct(product.id)}
                      title="Hapus"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="admin-products-grid">
          <div className="panel-card">
            <h3 className="panel-title">
              <QrCode size={18} />
              Pengaturan Toko &amp; Gambar QRIS
            </h3>
            <form onSubmit={handleSaveSettings}>
              <div className="form-group">
                <label className="form-label">Nama Toko</label>
                <input
                  type="text"
                  className="form-input"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Gambar QRIS Pembayaran</label>
                <div className="photo-upload-box">
                  <img
                    src={qrisPreview || '/qris-dummy.svg'}
                    alt="Preview QRIS"
                    className="photo-preview"
                    style={{ objectFit: 'contain', background: '#fff' }}
                  />
                  <div className="photo-upload-controls">
                    <label className="upload-btn-label">
                      <ImagePlus size={15} />
                      Ganti Gambar QRIS
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleQrisUpload}
                        hidden
                      />
                    </label>
                    <span style={{ fontSize: 11, color: '#64748b' }}>
                      Gambar ini langsung tampil saat pembeli memilih metode QRIS.
                    </span>
                  </div>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Info Rekening Transfer</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Contoh: BCA 1234567890 a.n. Cipukey"
                  value={bankInfo}
                  onChange={(e) => setBankInfo(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Nomor WhatsApp Konfirmasi</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Contoh: 081234567890 atau 6281234567890"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                />
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  Pembeli akan diarahkan ke nomor ini setelah membayar.
                </span>
              </div>

              {settingsSavedMsg && (
                <p
                  style={{
                    color: '#16a34a',
                    fontSize: 13,
                    fontWeight: 700,
                    margin: '0 0 12px',
                  }}
                >
                  {settingsSavedMsg}
                </p>
              )}

              {productSaveError && <p className="error-text">{productSaveError}</p>}

              <button
                type="submit"
                className="btn-primary"
                disabled={savingSettings}
              >
                {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </form>
          </div>

          <div className="panel-card">
            <h3 className="panel-title">
              <KeyRound size={18} />
              Keamanan &amp; Password Admin
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
              Ubah password login untuk halaman <code>/admin</code>. Gunakan
              minimal 4 karakter (huruf/angka).
            </p>
            <form onSubmit={handleUpdatePassword}>
              <div className="form-group">
                <label className="form-label">Password Saat Ini</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Masukkan password saat ini"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Password Baru</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Minimal 4 karakter"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Konfirmasi Password Baru</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Ulangi password baru"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              {passwordError && <p className="error-text">{passwordError}</p>}
              {passwordSuccess && (
                <p
                  style={{
                    color: '#16a34a',
                    fontSize: 13,
                    fontWeight: 700,
                    margin: '0 0 12px',
                  }}
                >
                  {passwordSuccess}
                </p>
              )}

              {productSaveError && <p className="error-text">{productSaveError}</p>}

              <button
                type="submit"
                className="btn-primary"
                disabled={savingPassword}
              >
                {savingPassword ? 'Memperbarui...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
