import { useState } from 'react';
import {
  ArrowDown,
  Check,
  CheckCircle2,
  Copy,
  Download,
  MessageCircle,
  ShoppingBag,
  X,
} from 'lucide-react';
import { createOrder } from '../lib/store';

function formatRupiah(num) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(num);
}

function normalizeWhatsApp(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '6283184445390';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function buildWhatsAppUrl(order, settings) {
  const phone = normalizeWhatsApp(settings.whatsapp_number);
  const paymentNote =
    order.payment_method === 'Cash'
      ? 'Saya akan bayar tunai (Cash).'
      : `Saya sudah melakukan pembayaran via ${order.payment_method}.`;

  const lines = [
    `Halo ${settings.store_name}, saya mau konfirmasi pesanan:`,
    '',
    `• Kode Order: ${order.order_code}`,
    `• Nama: ${order.customer_name}`,
    `• Pesanan: ${order.quantity}x ${order.product_name}`,
    `• Total: ${formatRupiah(order.total_price)}`,
    `• Metode Bayar: ${order.payment_method}`,
    order.notes ? `• Catatan: ${order.notes}` : null,
    '',
    paymentNote,
  ].filter((line) => line !== null);

  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export default function Storefront({ products, settings }) {
  const availableProducts = products.filter((p) => p.is_available);

  // Produk yang sedang dibuka form pemesanannya (null = form tertutup)
  const [activeProduct, setActiveProduct] = useState(null);
  const [customerName, setCustomerName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [copiedBank, setCopiedBank] = useState(false);

  async function handleCopyBankInfo() {
    const raw = settings.bank_info || '';
    const digitMatch = raw.match(/\d{6,}/);
    const textToCopy = digitMatch ? digitMatch[0] : raw;
    if (!textToCopy) return;

    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = textToCopy;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedBank(true);
    setTimeout(() => setCopiedBank(false), 2000);
  }

  async function handleDownloadQris() {
    const src = settings.qris_image_url || '/qris-dummy.svg';
    const baseName = `QRIS-${(settings.store_name || 'Cipuk').replace(/\s+/g, '-')}`;

    function triggerDownload(href, filename) {
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    if (src.startsWith('data:image/')) {
      const extMatch = src.match(/^data:image\/([a-zA-Z0-9+]+);/);
      const ext = extMatch?.[1] === 'jpeg' ? 'jpg' : extMatch?.[1] || 'png';
      triggerDownload(src, `${baseName}.${ext}`);
      return;
    }

    try {
      const res = await fetch(src);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const ext = blob.type.includes('svg')
        ? 'svg'
        : blob.type.includes('png')
          ? 'png'
          : 'jpg';
      triggerDownload(blobUrl, `${baseName}.${ext}`);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
      window.open(src, '_blank', 'noopener,noreferrer');
    }
  }

  const totalPrice = activeProduct ? activeProduct.price * quantity : 0;

  const heroProduct = availableProducts[0] || products[0];
  const minPriceRibu = heroProduct
    ? Math.max(1, Math.floor(heroProduct.price / 1000))
    : 12;

  function openOrderForm(product) {
    if (!product.is_available) return;
    setActiveProduct(product);
    setQuantity(1);
    setError('');
  }

  function closeOrderForm() {
    setActiveProduct(null);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!settings.is_open) {
      setError('Maaf, toko sedang tutup sementara.');
      return;
    }
    if (!activeProduct || !activeProduct.is_available) {
      setError('Menu sedang tidak tersedia.');
      return;
    }
    if (!customerName.trim()) {
      setError('Nama pemesan wajib diisi.');
      return;
    }

    try {
      setSubmitting(true);
      const created = await createOrder({
        customer_name: customerName,
        product_id: activeProduct.id,
        product_name: activeProduct.name,
        unit_price: activeProduct.price,
        quantity,
        payment_method: paymentMethod,
        notes,
      });
      setActiveProduct(null);
      setConfirmedOrder(created);
      setCustomerName('');
      setQuantity(1);
      setNotes('');
    } catch (err) {
      setError(err.message || 'Gagal mengirim pesanan. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {/* Hero Section (Burger Bite Warm Cream & Sunburst Style) */}
      <section id="beranda" className="hero-section">
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="hero-eyebrow">Freshly Made • Crispy &amp; Gurih</span>
            <h1 className="hero-title">
              Cipuk Hangat <span>Renyah</span> Nagih!
            </h1>
            <p className="hero-desc">
              Dibuat fresh saat dipesan dengan tekstur renyah di luar, kenyal di
              dalam, dan cocolan bumbu pedas manis yang bikin susah berhenti.
            </p>
            <div className="hero-cta-row">
              {heroProduct && heroProduct.is_available ? (
                <button
                  type="button"
                  className="hero-cta-primary"
                  onClick={() => openOrderForm(heroProduct)}
                >
                  <ShoppingBag size={16} />
                  Pesan Sekarang
                </button>
              ) : (
                <a href="#menu-kami" className="hero-cta-primary">
                  <ShoppingBag size={16} />
                  Pesan Sekarang
                </a>
              )}
              <a href="#menu-kami" className="hero-cta-secondary">
                Lihat Menu
                <ArrowDown size={15} />
              </a>
            </div>
          </div>

          <div className="hero-showcase">
            <div className="hero-sunburst-rays" aria-hidden="true" />
            <div className="hero-sunburst" aria-hidden="true" />
            <span className="hero-sparkle s1" aria-hidden="true">✦</span>
            <span className="hero-sparkle s2" aria-hidden="true">✦</span>
            <span className="hero-sparkle s3" aria-hidden="true">✦</span>

            <div className="hero-food-card">
              <img
                src={heroProduct?.image_url || '/cipuk-hero.svg'}
                alt={heroProduct?.name || 'Cipuk Kekey'}
              />
            </div>
            <div className="hero-price-badge">
              <small>mulai dari</small>
              <strong>{minPriceRibu}</strong>
              <span>ribu-an</span>
            </div>
          </div>
        </div>
      </section>

      {/* Tentang Kami */}
      <section id="tentang" className="about-section">
        <div className="container">
          <div className="yellow-pill-wrap">
            <span className="yellow-pill-dot" />
            <span className="yellow-pill-text">Tentang Kami</span>
          </div>
          <h2 className="editorial-title">
            Selalu Ada <span>Kenikmatan</span> di Setiap Porsi
          </h2>
          <p className="editorial-copy">
            {settings.store_name} menghadirkan jajanan cipuk rumahan berkualitas
            dengan bahan pilihan dan proses goreng hangat. Klik menu di bawah
            untuk langsung mengisi pesanan, bayar praktis, lalu konfirmasi lewat
            WhatsApp.
          </p>
        </div>
      </section>

      {/* Menu Kami */}
      <section id="menu-kami" className="order-section">
        <div className="container">
          <div className="section-header-center">
            <div className="yellow-pill-wrap">
              <span className="yellow-pill-dot" />
              <span className="yellow-pill-text">Menu Kami</span>
            </div>
            <h2 className="editorial-title">
              Pilih Menu untuk <span>Mulai Memesan</span>
            </h2>
            <p className="editorial-copy" style={{ marginBottom: 28 }}>
              Ketuk salah satu menu di bawah untuk membuka form pemesanan.
            </p>
          </div>

          {!settings.is_open && (
            <div className="store-closed-banner">
              Toko sedang tutup sementara. Pesanan belum dapat diproses.
            </div>
          )}

          {products.length === 0 ? (
            <div className="panel-card" style={{ textAlign: 'center' }}>
              <p style={{ margin: 0, color: '#6b7280' }}>
                Belum ada menu yang tersedia.
              </p>
            </div>
          ) : (
            <div className="menu-grid-showcase">
              {products.map((product) => (
                <div
                  key={product.id}
                  className={`menu-card ${!product.is_available ? 'unavailable' : ''
                    }`}
                  onClick={() => openOrderForm(product)}
                >
                  <div className="menu-card-media">
                    <img
                      src={product.image_url || '/cipuk-hero.svg'}
                      alt={product.name}
                    />
                    {!product.is_available ? (
                      <span className="menu-badge sold-out">Habis</span>
                    ) : (
                      product.badge && (
                        <span className="menu-badge">{product.badge}</span>
                      )
                    )}
                  </div>
                  <div className="menu-card-body">
                    <h3 className="menu-card-title">{product.name}</h3>
                    <p className="menu-card-desc">
                      {product.description ||
                        'Cipuk hangat gurih renyah siap dinikmati.'}
                    </p>
                    <div className="menu-card-footer">
                      <span className="menu-price">
                        {formatRupiah(product.price)}
                      </span>
                      <span className="menu-order-cta">
                        <ShoppingBag size={13} />
                        {product.is_available ? 'Pesan' : 'Habis'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container footer-inner">
          <strong>{settings.store_name}</strong>
          <span>Freshly Made • Pesan Cepat Tanpa Ribet</span>
        </div>
      </footer>

      {/* Modal Form Pemesanan (Muncul saat menu diklik) */}
      {activeProduct && (
        <div className="modal-backdrop" onClick={closeOrderForm}>
          <div
            className="modal-card modal-card-form"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-row">
              <div className="modal-product-mini">
                <img
                  src={activeProduct.image_url || '/cipuk-hero.svg'}
                  alt={activeProduct.name}
                />
                <div>
                  <h3 style={{ margin: '0 0 2px', fontSize: 16, fontWeight: 800 }}>
                    {activeProduct.name}
                  </h3>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 800,
                      color: '#d91e2a',
                    }}
                  >
                    {formatRupiah(activeProduct.price)} / porsi
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: 7 }}
                onClick={closeOrderForm}
                aria-label="Tutup form"
              >
                <X size={16} />
              </button>
            </div>

            {!settings.is_open && (
              <div className="store-closed-banner" style={{ marginBottom: 14 }}>
                Toko sedang tutup sementara.
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label" htmlFor="customerName">
                  Nama Pemesan
                </label>
                <input
                  id="customerName"
                  type="text"
                  className="form-input"
                  placeholder="Contoh: Budi / Kelas 12A"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Jumlah Pesanan</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div className="qty-control">
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    >
                      −
                    </button>
                    <div className="qty-value">{quantity}</div>
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => setQuantity((q) => q + 1)}
                    >
                      +
                    </button>
                  </div>
                  <span
                    style={{ fontSize: 13, color: '#6b7280', fontWeight: 600 }}
                  >
                    porsi
                  </span>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Metode Pembayaran</label>
                <div className="payment-grid">
                  {['QRIS', 'Cash', 'Transfer'].map((method) => (
                    <button
                      key={method}
                      type="button"
                      className={`payment-option ${paymentMethod === method ? 'active' : ''
                        }`}
                      onClick={() => setPaymentMethod(method)}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="notes">
                  Catatan (Opsional)
                </label>
                <textarea
                  id="notes"
                  rows={2}
                  className="form-textarea"
                  placeholder="Contoh: Level pedas, atau ambil jam 4 sore"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="order-summary-box">
                <div className="summary-row">
                  <span>Menu</span>
                  <strong>{activeProduct.name}</strong>
                </div>
                <div className="summary-row">
                  <span>Jumlah</span>
                  <span>
                    {quantity} × {formatRupiah(activeProduct.price)}
                  </span>
                </div>
                <div className="summary-row total">
                  <span>Total Bayar</span>
                  <span>{formatRupiah(totalPrice)}</span>
                </div>
              </div>

              {error && <p className="error-text">{error}</p>}

              <button
                type="submit"
                className="btn-primary"
                style={{ width: '100%' }}
                disabled={submitting || !settings.is_open}
              >
                {submitting ? 'Memproses...' : 'Pesan Sekarang'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Pembayaran + Tombol WhatsApp */}
      {confirmedOrder && (
        <div className="modal-backdrop" onClick={() => setConfirmedOrder(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: 6 }}
                onClick={() => setConfirmedOrder(null)}
                aria-label="Tutup"
              >
                <X size={16} />
              </button>
            </div>

            <CheckCircle2
              size={46}
              color="#16a34a"
              style={{ margin: '0 auto 8px' }}
            />
            <h3 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>
              Pesanan Tercatat!
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
              Kode Order:{' '}
              <strong style={{ color: '#18181b' }}>
                {confirmedOrder.order_code}
              </strong>
            </p>

            <div className="order-summary-box" style={{ textAlign: 'left' }}>
              <div className="summary-row">
                <span>Nama</span>
                <strong>{confirmedOrder.customer_name}</strong>
              </div>
              <div className="summary-row">
                <span>Pesanan</span>
                <span>
                  {confirmedOrder.quantity}× {confirmedOrder.product_name}
                </span>
              </div>
              <div className="summary-row">
                <span>Pembayaran</span>
                <strong>{confirmedOrder.payment_method}</strong>
              </div>
              <div className="summary-row total">
                <span>Total</span>
                <span>{formatRupiah(confirmedOrder.total_price)}</span>
              </div>
            </div>

            {confirmedOrder.payment_method === 'QRIS' && (
              <div className="qris-box">
                <p
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    margin: '0 0 8px',
                    color: '#18181b',
                  }}
                >
                  Scan QRIS di bawah ini untuk membayar:
                </p>
                <img
                  src={settings.qris_image_url || '/qris-dummy.svg'}
                  alt="QRIS Pembayaran"
                />
                <button
                  type="button"
                  className="btn-outline"
                  style={{ width: '100%', marginTop: 10 }}
                  onClick={handleDownloadQris}
                >
                  <Download size={15} />
                  Download Gambar QRIS
                </button>
              </div>
            )}

            {confirmedOrder.payment_method === 'Transfer' && (
              <div
                style={{
                  background: '#fff8db',
                  padding: 14,
                  borderRadius: 14,
                  fontSize: 13,
                  fontWeight: 700,
                  marginBottom: 14,
                }}
              >
                <div style={{ marginBottom: 10 }}>
                  Transfer ke: {settings.bank_info}
                </div>
                <button
                  type="button"
                  className="btn-outline"
                  style={{
                    background: '#ffffff',
                    width: '100%',
                    borderColor: copiedBank ? '#16a34a' : undefined,
                    color: copiedBank ? '#16a34a' : undefined,
                  }}
                  onClick={handleCopyBankInfo}
                >
                  {copiedBank ? <Check size={15} /> : <Copy size={15} />}
                  {copiedBank ? 'Nomor Rekening Tersalin!' : 'Salin No. Rekening'}
                </button>
              </div>
            )}

            {confirmedOrder.payment_method === 'Cash' && (
              <p style={{ fontSize: 13, color: '#64748b', marginBottom: 14 }}>
                Pembayaran dilakukan tunai saat pesanan diterima.
              </p>
            )}

            <a
              href={buildWhatsAppUrl(confirmedOrder, settings)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-whatsapp"
            >
              <MessageCircle size={18} />
              Sudah Bayar? Konfirmasi via WhatsApp
            </a>

            <button
              type="button"
              className="btn-outline"
              style={{ width: '100%', marginTop: 10 }}
              onClick={() => setConfirmedOrder(null)}
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </>
  );
}
