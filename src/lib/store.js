import { supabase, isSupabaseConfigured } from './supabase';

const STORAGE_KEYS = {
  PRODUCTS: 'cipuk_kekey_products_v1',
  ORDERS: 'cipuk_kekey_orders_v1',
  SETTINGS: 'cipuk_kekey_settings_v1',
};

const DEFAULT_PRODUCTS = [
  {
    id: 'prod-cipuk-1',
    name: 'Cipuk Original Crispy',
    description:
      'Cireng kerupuk gurih renyah di luar, kenyal di dalam. Disajikan hangat dengan bumbu rujak pedas manis khas.',
    price: 12000,
    image_url: '/cipuk-hero.svg',
    badge: 'Menu Andalan',
    is_available: true,
    created_at: new Date().toISOString(),
  },
];

const DEFAULT_SETTINGS = {
  id: 1,
  is_open: true,
  store_name: 'Cipukey',
  qris_image_url: '/qris-dummy.svg',
  bank_info: 'BCA 1234567890 a.n. Cipukey',
  whatsapp_number: '6283184445390',
  admin_password_hash: '',
};

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function generateOrderCode() {
  const num = Math.floor(100 + Math.random() * 900);
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const char = letters[Math.floor(Math.random() * letters.length)];
  return `CPK-${char}${num}`;
}

export async function hashAdminPassword(plain) {
  const salted = `cipukey_salt_v1:${plain}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(salted);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministik untuk akses non-HTTPS lokal (misal IP LAN)
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < salted.length; i += 1) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export async function verifyAdminPassword(input, settings) {
  const storedHash = settings?.admin_password_hash;
  if (storedHash) {
    const inputHash = await hashAdminPassword(input);
    return inputHash === storedHash;
  }
  const fallbackPin = import.meta.env.VITE_ADMIN_PIN || '1234';
  return input === fallbackPin;
}

export async function updateAdminPassword(
  currentPassword,
  newPassword,
  settings
) {
  const ok = await verifyAdminPassword(currentPassword, settings);
  if (!ok) {
    throw new Error('Password saat ini salah.');
  }
  if (!newPassword || newPassword.length < 4) {
    throw new Error('Password baru minimal 4 karakter.');
  }
  const newHash = await hashAdminPassword(newPassword);
  return updateStoreSettings({ admin_password_hash: newHash });
}

export async function getStoreSettings() {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('store_settings')
      .select('*')
      .eq('id', 1)
      .single();
    if (!error && data) {
      const needsStoreFix = data.store_name === 'Cipuk Kekey';
      const needsWaFix =
        !data.whatsapp_number || data.whatsapp_number === '6281234567890';
      if (needsStoreFix || needsWaFix) {
        const patch = {
          ...(needsStoreFix ? { store_name: 'Cipukey' } : {}),
          ...(needsWaFix ? { whatsapp_number: '6283184445390' } : {}),
        };
        // Sinkronkan nilai lama di Supabase secara otomatis
        supabase.from('store_settings').update(patch).eq('id', 1).then(() => {});
        return { ...DEFAULT_SETTINGS, ...data, ...patch };
      }
      return { ...DEFAULT_SETTINGS, ...data };
    }
  }
  const local = readLocal(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
  const needsStoreMigration = local.store_name === 'Cipuk Kekey';
  const needsWaMigration = local.whatsapp_number === '6281234567890';
  if (needsStoreMigration || needsWaMigration) {
    const migrated = {
      ...DEFAULT_SETTINGS,
      ...local,
      store_name: needsStoreMigration ? 'Cipukey' : local.store_name,
      whatsapp_number: needsWaMigration ? '6283184445390' : local.whatsapp_number,
    };
    writeLocal(STORAGE_KEYS.SETTINGS, migrated);
    return migrated;
  }
  return { ...DEFAULT_SETTINGS, ...local };
}

export async function updateStoreSettings(patch) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('store_settings')
      .update(patch)
      .eq('id', 1)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const current = readLocal(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
  const updated = { ...current, ...patch };
  writeLocal(STORAGE_KEYS.SETTINGS, updated);
  return updated;
}

export async function getProducts() {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data;
  }
  return readLocal(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
}

export async function addProduct(product) {
  const payload = {
    name: product.name.trim(),
    description: (product.description || '').trim(),
    price: Number(product.price) || 0,
    image_url: (product.image_url || '/cipuk-hero.svg').trim(),
    badge: (product.badge || '').trim(),
    is_available: product.is_available ?? true,
  };

  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('products')
      .insert([payload])
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const products = readLocal(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
  const created = {
    ...payload,
    id: `prod-${Date.now()}`,
    created_at: new Date().toISOString(),
  };
  writeLocal(STORAGE_KEYS.PRODUCTS, [...products, created]);
  return created;
}

export async function updateProduct(id, patch) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('products')
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const products = readLocal(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
  const updated = products.map((p) => (p.id === id ? { ...p, ...patch } : p));
  writeLocal(STORAGE_KEYS.PRODUCTS, updated);
  return updated.find((p) => p.id === id);
}

export async function deleteProduct(id) {
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) throw error;
    return true;
  }

  const products = readLocal(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
  writeLocal(
    STORAGE_KEYS.PRODUCTS,
    products.filter((p) => p.id !== id)
  );
  return true;
}

export async function getOrders() {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }
  return readLocal(STORAGE_KEYS.ORDERS, []);
}

export async function createOrder(orderInput) {
  const payload = {
    order_code: generateOrderCode(),
    customer_name: orderInput.customer_name.trim(),
    product_id: orderInput.product_id || null,
    product_name: orderInput.product_name,
    unit_price: Number(orderInput.unit_price),
    quantity: Number(orderInput.quantity),
    total_price: Number(orderInput.unit_price) * Number(orderInput.quantity),
    payment_method: orderInput.payment_method,
    notes: (orderInput.notes || '').trim(),
    payment_status: 'Belum Bayar',
    order_status: 'Diproses',
  };

  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('orders')
      .insert([payload])
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const orders = readLocal(STORAGE_KEYS.ORDERS, []);
  const created = {
    ...payload,
    id: `ord-${Date.now()}`,
    created_at: new Date().toISOString(),
  };
  writeLocal(STORAGE_KEYS.ORDERS, [created, ...orders]);
  return created;
}

export async function updateOrderStatus(id, patch) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('orders')
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const orders = readLocal(STORAGE_KEYS.ORDERS, []);
  const updated = orders.map((o) => (o.id === id ? { ...o, ...patch } : o));
  writeLocal(STORAGE_KEYS.ORDERS, updated);
  return updated.find((o) => o.id === id);
}

export async function deleteOrder(id) {
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('orders').delete().eq('id', id);
    if (error) throw error;
    return true;
  }

  const orders = readLocal(STORAGE_KEYS.ORDERS, []);
  writeLocal(
    STORAGE_KEYS.ORDERS,
    orders.filter((o) => o.id !== id)
  );
  return true;
}
