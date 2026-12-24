(() => {
  'use strict';

  const API = '../api';
  const CACHE_KEYS = {
    recent: 'bakim_cache_recent',
    fiyat: 'bakim_cache_fiyat',
    queue: 'bakim_offline_queue',
    rapor: 'bakim_cache_rapor',
    board: 'bakim_cache_board',
  };

  const state = {
    user: null,
    csrf: '',
    modalLocked: false,
    users: [],
    route: 'home',
    params: {},
    stack: [],
    isemri: null,
    musteri: null,
    ayarlar: null,
    recent: [],
    fiyatlar: [],
    scanner: null,
    online: navigator.onLine,
    scanBusy: false,
  };

  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const modalEl = document.getElementById('modal');
  const modalSheet = document.getElementById('modal-sheet');

  const TIP_LABEL = {
    yag_bakimi: 'Yağ bakımı',
    filtre: 'Filtre',
    genel: 'Genel bakım',
    diger: 'Diğer',
  };

  const DURUM_LABEL = {
    bekliyor: 'Bekliyor',
    islemde: 'İşlemde',
    hazir: 'Hazır',
    teslim: 'Teslim',
  };

  const YONTEM_LABEL = {
    nakit: 'Nakit',
    kart: 'Kart',
    havale: 'Havale/EFT',
    diger: 'Diğer',
  };

  const ODEME_LABEL = {
    yok: 'Tutar yok',
    odendi: 'Ödendi',
    kismi: 'Kısmi ödeme',
    odenmedi: 'Ödenmedi',
    fazla: 'Fazla ödeme / avans',
  };

  // Çevrimdışı kuyruğa ASLA alınmayan uçlar (çift kayıt / para riski)
  const NO_QUEUE = /\/(odeme|musteri|ayarlar)\.php/;

  const DURUM_NEXT = {
    bekliyor: 'islemde',
    islemde: 'hazir',
    hazir: 'teslim',
  };

  const ICONS = {
    home: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/></svg>',
    board: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/></svg>',
    scan: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><rect x="8" y="8" width="8" height="8" rx="1"/></svg>',
    rapor: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/></svg>',
    prices: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M16 8.2c0-1.6-1.8-2.7-4-2.7S8 6.7 8 8.3s1.5 2.5 4 2.8 4 1.3 4 2.8-1.8 2.7-4 2.7-4-1.1-4-2.7"/></svg>',
    users: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.2 2.7-5.2 6-5.2s6 2 6 5.2"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.2c1.8.7 3 2.3 3 4.8"/></svg>',
    audit: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg>',
    account: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/></svg>',
    bakim: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18M12 13.5v3l2 1.2"/></svg>',
    customers: '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.5 16.2c.6-1.6 2-2.4 3.5-2.4s2.9.8 3.5 2.4M14.5 9.5h4M14.5 13h4"/></svg>',
  };

  const AKSIYON_LABEL = {
    login: 'Giriş yaptı',
    logout: 'Çıkış yaptı',
    login_basarisiz: 'Hatalı giriş denemesi',
    login_engellendi: 'Giriş engellendi (çok deneme)',
    login_pasif_hesap: 'Pasif hesapla giriş denemesi',
    sifre_degistirdi: 'Şifresini değiştirdi',
    sifre_degistirme_hatali: 'Hatalı şifre değiştirme denemesi',
    sifre_sifirla: 'Şifre sıfırlandı',
    kullanici_olustur: 'Kullanıcı oluşturuldu',
    kullanici_guncelle: 'Kullanıcı güncellendi',
    arac_olustur: 'Araç eklendi',
    arac_guncelle: 'Araç güncellendi',
    islem_ekle: 'İşlem eklendi',
    islem_sil: 'İşlem silindi',
    fiyat_olustur: 'Birim fiyat eklendi',
    fiyat_guncelle: 'Birim fiyat güncellendi',
    fiyat_pasif: 'Birim fiyat pasifleştirildi',
    isemri_ac: 'İş emri açıldı',
    isemri_durum: 'İş emri durumu değişti',
    etiket_olustur: 'Etiket oluşturuldu',
    etiket_bagla: 'Etiket bağlandı',
    etiket_cikar: 'Etiket çıkarıldı',
    foto_ekle: 'Fotoğraf eklendi',
    musteri_olustur: 'Müşteri eklendi',
    musteri_guncelle: 'Müşteri güncellendi',
    odeme_al: 'Ödeme alındı',
    odeme_iptal: 'Ödeme iptal edildi',
    isemri_indirim: 'İş emrine indirim uygulandı',
    ayar_guncelle: 'Firma ayarları güncellendi',
    bakim_plan: 'Bakım planı kaydetti',
    bakim_hatirlatma: 'Bakım hatırlatması gönderdi',
    yedek_indir: 'Veritabanı yedeğini indirdi',
  };

  function isAdmin() {
    return state.user?.rol === 'admin';
  }

  function formatDateTime(d) {
    if (!d) return '—';
    const dt = new Date(String(d).replace(' ', 'T'));
    if (Number.isNaN(dt.getTime())) return String(d);
    return dt.toLocaleString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function detailText(raw) {
    if (!raw) return '';
    try {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        return Object.entries(o)
          .map(([k, v]) => `${k}: ${v !== null && typeof v === 'object' ? JSON.stringify(v) : v}`)
          .join(' · ');
      }
    } catch (_) { /* düz metin */ }
    return String(raw);
  }

  function money(n) {
    return (Number(n) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
  }

  // ——— Türkiye plaka bileşeni (mavi AB şeridi + TR, beyaz zemin, siyah yazı) ———
  const PLATE_STARS = (() => {
    let s = '';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s += `<circle cx="${(12 + 7.6 * Math.sin(a)).toFixed(2)}" cy="${(12 - 7.6 * Math.cos(a)).toFixed(2)}" r="1.6"/>`;
    }
    return `<svg viewBox="0 0 24 24" fill="#fc0" aria-hidden="true">${s}</svg>`;
  })();

  function plateParts(plaka) {
    const p = String(plaka || '').toUpperCase().replace(/\s+/g, '');
    const m = p.match(/^(\d{2})([A-ZÇĞİÖŞÜ]{1,3})(\d{2,4})$/);
    return m ? m.slice(1) : [p || '— — —'];
  }

  function plateHtml(plaka, size = '') {
    const parts = plateParts(plaka).map((x) => `<i>${escapeHtml(x)}</i>`).join('');
    return `<span class="plate${size ? ' plate-' + size : ''}" role="img" aria-label="Plaka ${escapeHtml(plaka || '')}"><span class="eu">${PLATE_STARS}<b>TR</b></span><span class="num">${parts}</span></span>`;
  }

  function plateInputHtml({ id = '', name = '', value = '', required = false, placeholder = '34 ABC 123' } = {}) {
    return `<div class="plate plate-lg plate-input"><span class="eu">${PLATE_STARS}<b>TR</b></span>`
      + `<input class="plate-in" ${id ? `id="${id}"` : ''} ${name ? `name="${name}"` : ''} ${required ? 'required' : ''} value="${escapeHtml(value)}" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${placeholder}" inputmode="text"></div>`;
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDate(d) {
    if (!d) return '—';
    const dt = new Date(String(d).replace(' ', 'T'));
    if (Number.isNaN(dt.getTime())) return String(d);
    return dt.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function mediaUrl(path) {
    if (!path) return '';
    if (path.startsWith('http')) return path;
    return '../' + path.replace(/^\//, '');
  }

  function toast(msg, type = '', ms = 2800) {
    toastEl.hidden = false;
    toastEl.className = 'toast' + (type ? ' ' + type : '');
    toastEl.textContent = msg;
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => { toastEl.hidden = true; }, ms);
  }

  function lsGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function lsSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function queueGet() {
    return lsGet(CACHE_KEYS.queue, []);
  }

  function queuePush(item) {
    const q = queueGet();
    q.push({ ...item, id: Date.now() + Math.random() });
    lsSet(CACHE_KEYS.queue, q);
    updateOfflineBanner();
  }

  async function flushQueue() {
    if (!navigator.onLine) return;
    const q = queueGet();
    if (!q.length) return;
    const remain = [];
    for (const item of q) {
      try {
        await apiRaw(item.path, { method: item.method || 'POST', body: item.body });
      } catch (_) {
        remain.push(item);
      }
    }
    lsSet(CACHE_KEYS.queue, remain);
    if (q.length !== remain.length) toast('Offline kayıtlar senkronize edildi', 'ok');
    updateOfflineBanner();
  }

  function updateOfflineBanner() {
    const el = document.getElementById('offline-banner');
    if (!el) return;
    const q = queueGet().length;
    if (!state.online) {
      el.hidden = false;
      el.textContent = q
        ? `Çevrimdışı — ${q} işlem kuyrukta`
        : 'Çevrimdışı mod — son veriler gösteriliyor';
      el.className = 'offline-banner warn';
    } else if (q) {
      el.hidden = false;
      el.textContent = `${q} offline işlem senkron bekliyor`;
      el.className = 'offline-banner sync';
    } else {
      el.hidden = true;
    }
  }

  function apiError(message, status, kod) {
    const err = new Error(message);
    err.status = status;
    err.kod = kod;
    return err;
  }

  async function apiRaw(path, opts = {}) {
    const options = { credentials: 'same-origin', ...opts, headers: { ...(opts.headers || {}) } };
    if (state.csrf) options.headers['X-CSRF-Token'] = state.csrf;
    if (options.body && !(options.body instanceof FormData)) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    const res = await fetch(API + path, options);
    let data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 401 && !path.includes('auth.php')) {
      state.user = null;
      state.csrf = '';
      render();
      throw apiError('Oturum süresi doldu, tekrar giriş yapın', 401);
    }
    if (res.status === 403 && data && data.kod === 'sifre_degistir') {
      if (state.user) state.user.sifre_degistirmeli = true;
      render();
    }
    if (!res.ok || (data && data.ok === false)) {
      throw apiError((data && data.error) || 'İstek başarısız', res.status, data && data.kod);
    }
    return data;
  }

  async function api(path, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    const isGet = method === 'GET';

    try {
      const data = await apiRaw(path, opts);
      if (path.includes('arac.php?action=recent')) lsSet(CACHE_KEYS.recent, data.items || []);
      if (path.includes('fiyat.php?action=list')) lsSet(CACHE_KEYS.fiyat, data.items || []);
      if (path.includes('rapor.php')) lsSet(CACHE_KEYS.rapor, data);
      if (path.includes('isemri.php?action=board')) lsSet(CACHE_KEYS.board, data);
      return data;
    } catch (e) {
      // Yalnızca ağ hatasında (sunucuya ulaşılamadı) önbellek / offline kuyruk devreye girer.
      // Sunucunun verdiği hatalar (422, 403, 409...) olduğu gibi gösterilir.
      const network = e.status === undefined;
      if (!network) throw e;
      if (isGet) {
        if (path.includes('arac.php?action=recent')) {
          const items = lsGet(CACHE_KEYS.recent, []);
          if (items.length) return { ok: true, items, offline: true };
        }
        if (path.includes('fiyat.php?action=list')) {
          const items = lsGet(CACHE_KEYS.fiyat, []);
          if (items.length) return { ok: true, items, offline: true };
        }
        if (path.includes('rapor.php')) {
          const cached = lsGet(CACHE_KEYS.rapor, null);
          if (cached) return { ...cached, offline: true };
        }
        if (path.includes('isemri.php?action=board')) {
          const cached = lsGet(CACHE_KEYS.board, null);
          if (cached) return { ...cached, offline: true };
        }
      } else if (NO_QUEUE.test(path)) {
        throw apiError('Bu işlem için internet bağlantısı gerekli', undefined);
      } else if (!(opts.body instanceof FormData) && !path.includes('auth.php')) {
        queuePush({ path, method, body: opts.body || {} });
        toast('Offline kaydedildi — bağlantıda senkron olur', 'ok');
        return { ok: true, queued: true };
      }
      throw e;
    }
  }

  const TOP_ROUTES = ['home', 'board', 'bakim', 'scan', 'musteriler', 'account', 'prices', 'rapor', 'users', 'audit', 'ayarlar'];

  function navigate(route, params = {}, opts = {}) {
    stopScanner();
    if (opts.top) {
      state.stack = [];
    } else if (opts.replace !== true) {
      state.stack.push({ route: state.route, params: state.params });
      if (state.stack.length > 30) state.stack.shift();
    }
    state.route = route;
    state.params = params;
    render();
    window.scrollTo(0, 0);
  }

  function goBack() {
    const prev = state.stack.pop();
    stopScanner();
    if (prev) {
      state.route = prev.route;
      state.params = prev.params;
    } else {
      state.route = 'home';
      state.params = {};
    }
    render();
    window.scrollTo(0, 0);
  }

  function fisUrl(id, print = false) {
    return `${API}/fis.php?id=${Number(id)}${print ? '&print=1' : ''}`;
  }

  function odemeChip(ozet) {
    if (!ozet || ozet.odeme_durumu === 'yok') return '';
    const cls = { odendi: 'pay-chip-odendi', kismi: 'pay-chip-kismi', fazla: 'pay-chip-kismi', odenmedi: 'pay-chip-odenmedi' }[ozet.odeme_durumu] || '';
    return `<span class="chip ${cls}">${escapeHtml(ODEME_LABEL[ozet.odeme_durumu] || '')}</span>`;
  }

  function closeModal(force = false) {
    if (state.modalLocked && !force) return;
    state.modalLocked = false;
    fotoDraftReset();
    modalEl.hidden = true;
    modalSheet.innerHTML = '';
  }

  async function clearApiCache() {
    try {
      for (const key of await caches.keys()) {
        const cache = await caches.open(key);
        for (const req of await cache.keys()) {
          if (req.url.includes('/api/')) await cache.delete(req);
        }
      }
    } catch (_) { /* önbellek yoksa sorun değil */ }
  }

  async function doLogout() {
    try { await api('/auth.php?action=logout', { method: 'POST', body: {} }); } catch (_) {}
    state.user = null;
    state.csrf = '';
    [CACHE_KEYS.recent, CACHE_KEYS.fiyat, CACHE_KEYS.rapor, CACHE_KEYS.board].forEach((k) => {
      try { localStorage.removeItem(k); } catch (_) {}
    });
    clearApiCache();
    closeModal(true);
    state.stack = [];
    state.isemri = null;
    state.musteri = null;
    state.route = 'home';
    render();
  }

  function openModal(html) {
    modalSheet.innerHTML = html;
    modalEl.hidden = false;
  }

  async function stopScanner() {
    if (state.scanner) {
      try { await state.scanner.stop(); } catch (_) {}
      try { await state.scanner.clear(); } catch (_) {}
      state.scanner = null;
    }
    state.scanBusy = false;
  }

  function durumChip(durum) {
    const map = {
      bekliyor: 'chip-warn',
      islemde: 'chip-accent',
      hazir: 'chip-ok',
      teslim: 'chip',
    };
    return `<span class="chip ${map[durum] || 'chip'}">${escapeHtml(DURUM_LABEL[durum] || durum)}</span>`;
  }

  // ——— Views ———

  function viewLogin() {
    return `
      <div class="login">
        <aside class="login-panel">
          <div class="brand-mark"><span class="wordmark"><b>M&amp;A</b> OTO TAMİR</span></div>
          <div class="hero-copy">
            <div class="hero-plate">${plateHtml('34ABC123', 'xl')}</div>
            <h2>Araç bakım ve etiket takibi</h2>
            <p>İş emri, QR/barkod, garanti riski ve raporlar — mobil ve masaüstü.</p>
          </div>
          <div class="panel-foot">Atölye operasyon paneli</div>
        </aside>
        <div class="login-main">
          <div class="login-card">
            <div class="mobile-brand"><span class="wordmark"><b>M&amp;A</b> OTO TAMİR</span></div>
            <h1>Giriş yap</h1>
            <p class="login-sub">Hesabınızla devam edin</p>
            <form id="login-form">
              <div>
                <label class="label">Kullanıcı adı</label>
                <input class="field" name="kullanici_adi" autocomplete="username" required placeholder="Kullanıcı adınız" autocapitalize="none">
              </div>
              <div>
                <label class="label">Şifre</label>
                <input class="field" type="password" name="sifre" autocomplete="current-password" required placeholder="••••••••">
              </div>
              <button class="btn btn-primary btn-block" type="submit">Giriş yap</button>
            </form>
          </div>
        </div>
      </div>`;
  }

  function shell(title, content, activeNav) {
    const user = state.user || {};
    const initial = String(user.ad || user.kullanici_adi || 'U').trim().charAt(0).toUpperCase();
    const showBack = !['home', 'board', 'scan', 'musteriler', 'account'].includes(state.route);

    const sideItems = [
      ['home', 'Araç ara', ICONS.home],
      ['board', 'İş emirleri', ICONS.board],
      ['bakim', 'Bakım takvimi', ICONS.bakim],
      ['musteriler', 'Müşteriler', ICONS.customers],
      ['scan', 'QR / Barkod', ICONS.scan],
      ['prices', 'Birim fiyat', ICONS.prices],
    ];
    if (isAdmin()) {
      sideItems.push(
        ['rapor', 'Raporlar', ICONS.rapor],
        ['users', 'Kullanıcılar', ICONS.users],
        ['audit', 'İşlem kayıtları', ICONS.audit],
        ['ayarlar', 'Firma ayarları', ICONS.account],
      );
    }
    sideItems.push(['account', 'Hesabım', ICONS.account]);
    const sideNav = sideItems.map(([key, label, icon]) =>
      `<button type="button" data-nav="${key}" class="${activeNav === key ? 'active' : ''}">${icon} ${label}</button>`
    ).join('');

    // Mobil alt menü: yönetim sayfaları "Hesap" altında toplanır
    const mobActive = ['rapor', 'users', 'audit', 'account', 'prices', 'ayarlar', 'bakim'].includes(activeNav) ? 'account' : activeNav;
    const mobItems = [
      ['home', 'Ara', ICONS.home],
      ['board', 'İşler', ICONS.board],
      ['scan', 'Tara', ICONS.scan],
      ['musteriler', 'Müşteri', ICONS.customers],
      ['account', 'Hesap', ICONS.account],
    ];
    const mobNav = mobItems.map(([key, label, icon]) =>
      `<button type="button" data-nav="${key}" class="${mobActive === key ? 'active' : ''}">${icon}${label}</button>`
    ).join('');

    return `
      <div class="shell">
        <aside class="sidebar">
          <div class="sidebar-brand"><span class="wordmark"><b>M&amp;A</b> OTO TAMİR</span></div>
          <nav class="sidebar-nav">${sideNav}</nav>
          <div class="sidebar-user">
            <div class="avatar">${escapeHtml(initial)}</div>
            <div class="info">
              <div class="name">${escapeHtml(user.ad || user.kullanici_adi || '')}</div>
              <div class="role">${escapeHtml(user.rol === 'admin' ? 'Yönetici' : 'Personel')}</div>
            </div>
            <button type="button" class="logout-link" data-logout>Çıkış</button>
          </div>
        </aside>

        <header class="topbar">
          ${showBack
            ? `<button class="icon-btn" type="button" data-back aria-label="Geri">←</button>`
            : `<span class="icon-btn" style="visibility:hidden" aria-hidden="true"></span>`}
          <h1>${escapeHtml(title)}</h1>
          <span class="topbar-meta">${escapeHtml(user.ad || user.kullanici_adi || '')}</span>
          <button class="icon-btn" type="button" data-logout title="Çıkış">⎋</button>
        </header>

        <div class="content-wrap">
          <div id="offline-banner" class="offline-banner" hidden></div>
          <main class="page">${content}</main>
        </div>

        <nav class="nav-mobile nav-5">${mobNav}</nav>
      </div>`;
  }

  function bakimBannerHtml() {
    const o = state.bakimOzet;
    if (!o) return '';
    const var_ = o.gecikmis + o.yaklasan > 0;
    return `
      <button type="button" class="bakim-banner${o.gecikmis ? ' danger' : var_ ? ' warn' : ''}" data-nav="bakim">
        <span class="bakim-ico">${ICONS.bakim}</span>
        <span class="bakim-banner-text"><strong>Bakım takvimi</strong>
          <span>${var_ ? `${o.gecikmis} gecikmiş · ${o.yaklasan} yaklaşan bakım` : 'Yaklaşan bakım yok'}</span></span>
        <span aria-hidden="true">›</span>
      </button>`;
  }

  async function loadHome() {
    await loadRecent();
    try { state.bakimOzet = await api('/bakim.php?action=ozet'); } catch (_) { state.bakimOzet = null; }
  }

  function viewHome() {
    const items = state.recent.map((a) => `
      <button type="button" class="list-item" data-open-arac="${a.id}">
        ${a.foto ? `<img class="thumb" src="${escapeHtml(mediaUrl(a.foto))}" alt="">` : `<div class="thumb"></div>`}
        <div class="meta">
          <div class="title">${plateHtml(a.plaka, 'sm')}</div>
          <div class="sub">${escapeHtml(a.marka_model || a.musteri_adi || 'Kayıtlı araç')}</div>
        </div>
      </button>`).join('');

    const content = `
      <div class="page-head">
        <div>
          <h2>Araç sorgula</h2>
          <p>Plaka yazın, OCR ile okutun veya yeni kayıt açın</p>
        </div>
      </div>
      <div class="hero-search">
        <div class="search-field">
          <label class="label">Plaka</label>
          ${plateInputHtml({ id: 'plaka-input' })}
        </div>
        <div class="actions actions-3">
          <button class="btn btn-primary" type="button" id="btn-search">Sorgula</button>
          <button class="btn btn-ghost" type="button" id="btn-ocr">Plaka OCR</button>
          <button class="btn btn-ghost" type="button" id="btn-new-arac">Yeni kayıt</button>
        </div>
      </div>
      ${bakimBannerHtml()}
      <div class="section-title">Son araçlar</div>
      <div class="recent-grid">
        ${items || '<div class="empty-state" style="grid-column:1/-1">Henüz kayıt yok.</div>'}
      </div>`;
    return shell('Panel', content, 'home');
  }

  function viewBoard(board) {
    const col = (key, title) => {
      const items = (board[key] || []).map((e) => `
        <div class="board-card">
          <button type="button" class="board-card-main" data-open-isemri="${e.id}">
            ${plateHtml(e.plaka, 'sm')}
            <span>${escapeHtml(e.no || '')} · ${escapeHtml(e.marka_model || e.musteri_adi || '—')}</span>
          </button>
          ${e.genel_toplam > 0 ? `<div class="mini-money">${money(e.genel_toplam)} ${odemeChip(e)}${e.kalan > 0 && e.odenen > 0 ? ' · kalan ' + money(e.kalan) : ''}</div>` : ''}
          <div class="board-card-actions">
            ${durumSelect(e.id, e.durum, 'durum-select-sm')}
          </div>
        </div>`).join('');
      return `
        <div class="board-col">
          <div class="board-col-head">${title} <span>${(board[key] || []).length}</span></div>
          <div class="board-col-body">${items || '<div class="empty-mini">Boş</div>'}</div>
        </div>`;
    };

    const content = `
      <div class="page-head">
        <div>
          <h2>İş emirleri</h2>
          <p>Atölye panosu — bekleyen, işlemde, hazır</p>
        </div>
      </div>
      <div class="board-grid">
        ${col('bekliyor', 'Bekliyor')}
        ${col('islemde', 'İşlemde')}
        ${col('hazir', 'Hazır')}
      </div>`;
    return shell('İş emirleri', content, 'board');
  }

  function viewVehicle(arac) {
    const foto = arac.fotograflar?.[0]?.dosya_yolu || null;
    const etiket = arac.etiket;
    const emir = arac.isemri;
    const islemler = (arac.islemler || []).map((i) => `
      <div class="islem-item">
        <div class="top">
          <strong>${escapeHtml(TIP_LABEL[i.tip] || i.tip)}</strong>
          <span class="amount">${money(i.tutar)}</span>
          <button type="button" class="btn btn-sm btn-ghost" data-islem-foto="${i.id}" data-arac="${arac.id}" title="Bu işleme fotoğraf ekle">+ Foto</button>
          ${isAdmin() ? `<button type="button" class="btn btn-sm btn-ghost" data-del-islem="${i.id}" title="İşlemi sil">Sil</button>` : ''}
        </div>
        <div class="desc">
          ${escapeHtml(i.birim_fiyat_ad || i.aciklama || '—')}
          · ${formatDate(i.created_at)}
          ${i.garanti_bitis ? ` · Garanti: ${formatDate(i.garanti_bitis)}` : ''}
          ${i.is_emri_id ? ` · <button type="button" class="link-btn" data-open-isemri="${i.is_emri_id}">${escapeHtml(i.is_emri_no || 'İş emri')}</button>` : ''}
        </div>
        ${fotoGridHtml(i.fotograflar)}
      </div>`).join('');

    const gecmis = (arac.isemirleri || []).map((e) => `
      <button type="button" class="list-item" data-open-isemri="${e.id}">
        <div class="meta">
          <div class="title" style="letter-spacing:0">${escapeHtml(e.no || '#' + e.id)}</div>
          <div class="sub">${formatDate(e.created_at)} · ${money(e.genel_toplam)}${e.kalan > 0 ? ' · kalan ' + money(e.kalan) : ''}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${durumChip(e.durum)} ${odemeChip(e)}</div>
      </button>`).join('');

    const fotolar = fotoGridHtml((arac.fotograflar || []).filter((f) => !f.islem_id));

    const content = `
      <div class="vehicle-layout">
        <div class="vehicle-hero">
          <div class="vehicle-photo">
            ${foto ? `<img src="${escapeHtml(mediaUrl(foto))}" alt="">` : `<div class="empty">Fotoğraf yok</div>`}
          </div>
          <div class="vehicle-body">
            <div class="vehicle-plaka">${plateHtml(arac.plaka, 'xl')}</div>
            <div class="vehicle-info">
              ${escapeHtml(arac.marka_model || 'Model yok')}
              ${arac.musteri_adi
                ? ' · ' + (arac.musteri_id
                  ? `<button type="button" class="link-btn" data-open-musteri="${arac.musteri_id}">${escapeHtml(arac.musteri_adi)}</button>`
                  : escapeHtml(arac.musteri_adi))
                : ''}
              ${arac.telefon ? ' · ' + escapeHtml(arac.telefon) : ''}
            </div>
            <div class="vehicle-tags">
              ${emir ? durumChip(emir.durum) : '<span class="chip">Açık iş emri yok</span>'}
              ${etiket ? `<span class="chip chip-accent">Etiket ${escapeHtml(etiket.kod)}</span>` : `<span class="chip">Etiket yok</span>`}
              ${arac.garanti_aktif > 0
                ? `<span class="chip chip-ok">${arac.garanti_aktif} aktif garanti</span>`
                : `<span class="chip">Garanti yok</span>`}
            </div>

            ${bakimBoxHtml(arac)}

            <div class="isemri-box">
              ${emir ? `
                <div class="isemri-row">
                  <div>
                    <div class="label">İş emri</div>
                    <div class="emir-head"><span class="emir-no">${escapeHtml(emir.no || '#' + emir.id)}</span> ${durumChip(emir.durum)} ${odemeChip(emir.ozet)}</div>
                    ${emir.ozet && emir.ozet.genel_toplam > 0
                      ? `<div class="hint">Toplam ${money(emir.ozet.genel_toplam)} · Ödenen ${money(emir.ozet.odenen)} · <strong>Kalan ${money(emir.ozet.kalan)}</strong></div>`
                      : '<div class="hint">Henüz kalem eklenmedi</div>'}
                  </div>
                  <div class="isemri-actions">
                    ${durumSelect(emir.id, emir.durum)}
                  </div>
                </div>
                <div class="btn-row" style="margin-top:10px">
                  <button class="btn btn-sm btn-ghost" type="button" data-open-isemri="${emir.id}">Detay / Ödeme</button>
                  <a class="btn btn-sm btn-ghost" href="${fisUrl(emir.id)}" target="_blank" rel="noopener">Fiş</a>
                </div>
              ` : `
                <button class="btn btn-primary btn-block" type="button" id="btn-open-isemri">İş emri aç</button>
              `}
            </div>

            <div class="quick-actions">
              <button class="btn btn-primary" type="button" id="btn-add-islem">+ İşlem</button>
              <button class="btn btn-ghost" type="button" id="btn-add-foto">Fotoğraf</button>
              <button class="btn btn-ghost" type="button" id="btn-etiket">${etiket ? 'Etiket yönet' : '+ Etiket'}</button>
              <button class="btn btn-ghost" type="button" id="btn-edit-arac">Düzenle</button>
              <button class="btn btn-wa quick-wide" type="button" id="btn-wa">${ICON_WA} WhatsApp ile müşteriye mesaj</button>
              <button class="btn btn-ghost quick-wide" type="button" id="btn-takip">Müşteri bilgilendirme linki</button>
            </div>
          </div>
        </div>

        <div class="vehicle-side">
          <div class="section-title">İşlemler</div>
          <div class="stack">${islemler || '<div class="empty-state">İşlem kaydı yok</div>'}</div>
          <div class="section-title">İş emri geçmişi</div>
          <div class="list">${gecmis || '<div class="empty-state">İş emri yok</div>'}</div>
          <div class="section-title">Fotoğraflar</div>
          ${fotolar || '<div class="empty-state">Fotoğraf yok</div>'}
        </div>
      </div>
    `;
    return shell(arac.plaka, content, 'home');
  }

  function ozetKv(o) {
    return `
      <div class="kv">
        <span class="k">Ara toplam</span><span class="v">${money(o.ara_toplam)}</span>
        ${o.indirim > 0 ? `<span class="k">İndirim</span><span class="v">− ${money(o.indirim)}</span>` : ''}
        <span class="sep"></span>
        <span class="k">Genel toplam</span><span class="v big">${money(o.genel_toplam)}</span>
        ${o.kdv_orani > 0 ? `<span class="k hint">KDV %${Number(o.kdv_orani)} (dahil)</span><span class="v hint">${money(o.kdv)}</span>` : ''}
        <span class="k">Ödenen</span><span class="v">${money(o.odenen)}</span>
        <span class="k">${o.kalan < 0 ? 'Fazla ödeme' : 'Kalan'}</span><span class="v big" style="color:${o.kalan > 0.004 ? 'var(--danger)' : 'var(--ok)'}">${money(Math.abs(o.kalan))}</span>
      </div>`;
  }

  function viewIsemri(d) {
    const e = d.isemri;
    const a = d.arac || {};
    const o = d.ozet;
    const kapali = e.durum === 'teslim';

    const kalemler = d.kalemler.map((i) => `
      <div class="islem-item">
        <div class="top">
          <strong>${escapeHtml(i.birim_fiyat_ad || i.aciklama || TIP_LABEL[i.tip] || i.tip)}</strong>
          <span class="amount">${money(i.tutar)}</span>
          <button type="button" class="btn btn-sm btn-ghost" data-islem-foto="${i.id}" data-arac="${i.arac_id}" title="Bu işleme fotoğraf ekle">+ Foto</button>
          ${isAdmin() ? `<button type="button" class="btn btn-sm btn-ghost" data-del-islem="${i.id}">Sil</button>` : ''}
        </div>
        <div class="desc">
          ${Number(i.miktar) !== 1 ? `${Number(i.miktar)} × ` : ''}${escapeHtml(TIP_LABEL[i.tip] || i.tip)}
          ${i.birim_fiyat_ad && i.aciklama ? ' · ' + escapeHtml(i.aciklama) : ''}
          · ${formatDateTime(i.created_at)}${i.garanti_bitis ? ` · Garanti: ${formatDate(i.garanti_bitis)}` : ''}
        </div>
        ${fotoGridHtml(i.fotograflar)}
      </div>`).join('');

    const odemeler = d.odemeler.map((p) => {
      const iptal = !!p.iptal_at;
      return `
      <div class="islem-item">
        <div class="top">
          <strong class="${iptal ? 'odeme-iptal' : ''}">${escapeHtml(YONTEM_LABEL[p.yontem] || p.yontem)}</strong>
          <span class="amount ${iptal ? 'odeme-iptal' : ''}">${money(p.tutar)}</span>
          ${isAdmin() && !iptal ? `<button type="button" class="btn btn-sm btn-ghost" data-iptal-odeme="${p.id}">İptal</button>` : ''}
        </div>
        <div class="desc">
          ${formatDateTime(p.created_at)} · ${escapeHtml(p.kullanici_ad || '')}
          ${p.aciklama ? ' · ' + escapeHtml(p.aciklama) : ''}
          ${iptal ? `<br><span style="color:var(--danger)">İptal: ${escapeHtml(p.iptal_neden || '')} (${formatDateTime(p.iptal_at)})</span>` : ''}
        </div>
      </div>`;
    }).join('');

    const content = `
      <div class="page-head">
        <div>
          <h2>${escapeHtml(e.no || '#' + e.id)}</h2>
          <p>${formatDateTime(e.created_at)}${e.kullanici_ad ? ' · ' + escapeHtml(e.kullanici_ad) : ''}</p>
        </div>
      </div>
      <div class="detail-grid">
        <div class="stack">
          <div class="panel stack">
            <div class="emir-head">${durumChip(e.durum)} ${odemeChip(o)}</div>
            <div>
              <div class="label">Araç</div>
              <button type="button" class="link-btn" data-open-arac="${a.id}">${plateHtml(a.plaka, 'md')}</button>
              <span class="hint"> ${escapeHtml(a.marka_model || '')}</span>
            </div>
            <div>
              <div class="label">Müşteri</div>
              ${a.musteri_id
                ? `<button type="button" class="link-btn" data-open-musteri="${a.musteri_id}">${escapeHtml(a.musteri_adi || '—')}</button>`
                : `<span>${escapeHtml(a.musteri_adi || '—')}</span>`}
              ${a.telefon ? `<span class="hint"> · <a href="tel:${escapeHtml(a.telefon)}">${escapeHtml(a.telefon)}</a></span>` : ''}
            </div>
            ${e.aciklama ? `<div><div class="label">Açıklama</div>${escapeHtml(e.aciklama)}</div>` : ''}
            <div class="btn-row">
              ${durumSelect(e.id, e.durum)}
              <a class="btn btn-ghost" href="${fisUrl(e.id)}" target="_blank" rel="noopener">Fiş / PDF</a>
              <a class="btn btn-ghost" href="${fisUrl(e.id, true)}" target="_blank" rel="noopener">Yazdır</a>
            </div>
          </div>

          <div class="section-title" style="margin-top:4px">Kalemler</div>
          <div class="stack">${kalemler || '<div class="empty-state">Kalem yok</div>'}</div>
          ${kapali ? '<p class="hint">Teslim edilmiş iş emrine kalem eklenemez.</p>'
            : `<button class="btn btn-primary btn-block" type="button" data-add-kalem="${e.id}" data-arac="${a.id}">+ Kalem ekle</button>`}
        </div>

        <div class="stack">
          <div class="panel stack">
            <strong>Hesap özeti</strong>
            ${ozetKv(o)}
            <div class="btn-row">
              <button class="btn btn-primary" type="button" data-odeme-al="${e.id}">Ödeme al</button>
              ${isAdmin() ? `<button class="btn btn-ghost" type="button" data-indirim="${e.id}">İndirim</button>` : ''}
            </div>
          </div>
          <div class="section-title" style="margin-top:4px">Ödemeler</div>
          <div class="stack">${odemeler || '<div class="empty-state">Ödeme yok</div>'}</div>
        </div>
      </div>`;
    return shell(e.no || 'İş emri', content, 'board');
  }

  function viewMusteriler(data) {
    const q = (state.params && state.params.q) || '';
    const rows = (data.items || []).map((m) => `
      <button type="button" class="list-item" data-open-musteri="${m.id}">
        <div class="meta">
          <div class="title" style="letter-spacing:0">${escapeHtml(m.ad)}</div>
          <div class="sub">${escapeHtml(m.telefon || 'telefon yok')} · ${m.arac_sayisi} araç</div>
        </div>
        ${m.borc > 0 ? `<span class="chip chip-danger">Borç ${money(m.borc)}</span>` : ''}
      </button>`).join('');
    const content = `
      <div class="page-head">
        <div>
          <h2>Müşteriler</h2>
          <p>${data.total || 0} kayıt${(data.total || 0) > (data.items || []).length ? ' · ilk ' + data.items.length + ' gösteriliyor, aramayı kullanın' : ''}</p>
        </div>
      </div>
      <div class="price-toolbar stack">
        <div class="row">
          <input class="field" id="musteri-q" placeholder="Ad, telefon, e-posta veya plaka" value="${escapeHtml(q)}" autocomplete="off">
          <button class="btn btn-ghost" type="button" id="btn-musteri-ara" style="flex:0 0 auto">Ara</button>
        </div>
        <button class="btn btn-primary btn-block" type="button" id="btn-new-musteri">+ Müşteri ekle</button>
      </div>
      <div class="list">${rows || '<div class="empty-state">Müşteri bulunamadı</div>'}</div>`;
    return shell('Müşteriler', content, 'musteriler');
  }

  function viewMusteri(d) {
    const m = d.musteri;
    const oz = d.ozet;
    const araclar = d.araclar.map((a) => `
      <button type="button" class="list-item" data-open-arac="${a.id}">
        ${a.foto ? `<img class="thumb" src="${escapeHtml(mediaUrl(a.foto))}" alt="">` : '<div class="thumb"></div>'}
        <div class="meta">
          <div class="title">${plateHtml(a.plaka, 'sm')}</div>
          <div class="sub">${escapeHtml(a.marka_model || '—')}</div>
        </div>
      </button>`).join('');
    const emirler = d.isemirleri.map((e) => `
      <button type="button" class="list-item" data-open-isemri="${e.id}">
        <div class="meta">
          <div class="title" style="letter-spacing:0">${escapeHtml(e.no || '#' + e.id)} ${plateHtml(e.plaka, 'xs')}</div>
          <div class="sub">${formatDate(e.created_at)} · ${money(e.genel_toplam)}${e.kalan > 0.004 ? ' · kalan ' + money(e.kalan) : ''}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${durumChip(e.durum)} ${odemeChip(e)}</div>
      </button>`).join('');
    const content = `
      <div class="page-head">
        <div>
          <h2>${escapeHtml(m.ad)}</h2>
          <p>Müşteri kartı · kayıt ${formatDate(m.created_at)}</p>
        </div>
      </div>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-label">Araç</div><div class="stat-num">${d.araclar.length}</div></div>
        <div class="stat-card"><div class="stat-label">Toplam iş</div><div class="stat-num" style="font-size:1.2rem">${money(oz.ciro)}</div></div>
        <div class="stat-card"><div class="stat-label">Ödenen</div><div class="stat-num" style="font-size:1.2rem">${money(oz.odenen)}</div></div>
        <div class="stat-card"><div class="stat-label">Açık bakiye</div><div class="stat-num" style="font-size:1.2rem;color:${oz.borc > 0 ? 'var(--danger)' : 'var(--ok)'}">${money(oz.borc)}</div></div>
      </div>
      <div class="panel stack" style="margin-top:14px">
        <div><div class="label">Telefon</div>${m.telefon ? `<a href="tel:${escapeHtml(m.telefon)}">${escapeHtml(m.telefon)}</a>` : '—'}</div>
        ${m.email ? `<div><div class="label">E-posta</div>${escapeHtml(m.email)}</div>` : ''}
        ${m.vergi_no ? `<div><div class="label">Vergi / TC no</div>${escapeHtml(m.vergi_no)}</div>` : ''}
        ${m.adres ? `<div><div class="label">Adres</div>${escapeHtml(m.adres)}</div>` : ''}
        ${m.notlar ? `<div><div class="label">Not</div>${escapeHtml(m.notlar)}</div>` : ''}
        <div class="btn-row">
          ${m.telefon ? `<button class="btn btn-wa" type="button" data-wa-musteri data-tel="${escapeHtml(m.telefon)}" data-ad="${escapeHtml(m.ad)}" data-borc="${Number(oz.borc) || 0}">${ICON_WA} WhatsApp</button>` : ''}
          <button class="btn btn-ghost" type="button" id="btn-edit-musteri">Düzenle</button>
          <button class="btn btn-primary" type="button" id="btn-musteri-arac">+ Araç ekle</button>
        </div>
      </div>
      <div class="section-title">Araçlar</div>
      <div class="list">${araclar || '<div class="empty-state">Araç yok</div>'}</div>
      <div class="section-title">İş emirleri</div>
      <div class="list">${emirler || '<div class="empty-state">İş emri yok</div>'}</div>`;
    return shell(m.ad, content, 'musteriler');
  }

  function yedekPanelHtml(items) {
    const boyut = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
    const son = (items || []).find((x) => x.tur === 'Veritabanı');
    const satirlar = (items || []).slice(0, 6).map((x) =>
      `<div class="yedek-row"><span>${escapeHtml(x.tur)}</span><span>${escapeHtml(formatDateTime(x.tarih))}</span><span>${boyut(x.boyut)}</span></div>`
    ).join('');
    return `
      <div class="panel stack" style="margin-top:16px">
        <div>
          <div class="label">Yedekleme</div>
          <strong>${son ? 'Son otomatik yedek: ' + escapeHtml(formatDateTime(son.tarih)) : 'Henüz otomatik yedek yok'}</strong>
          <p class="hint">Sunucu her gece veritabanını, haftada bir fotoğrafları yedekler (14 gün saklanır). Sunucu dışında da bir kopya tutmak için aşağıdan indirin.</p>
        </div>
        ${satirlar ? `<div class="yedek-list">${satirlar}</div>` : ''}
        <a class="btn btn-ghost btn-block" href="${API}/yedek.php?action=indir" download>Veritabanı yedeğini şimdi indir (.sql.gz)</a>
      </div>`;
  }

  function viewAyarlar(a, yedekler) {
    const content = `
      <div class="page-head">
        <div>
          <h2>Firma ayarları</h2>
          <p>Servis fişinde görünen bilgiler ve KDV oranı</p>
        </div>
      </div>
      <form id="form-ayarlar" class="panel stack">
        <div><label class="label">Firma adı</label><input class="field" name="firma_adi" required maxlength="120" value="${escapeHtml(a.firma_adi)}"></div>
        <div><label class="label">Adres</label><input class="field" name="firma_adres" maxlength="255" value="${escapeHtml(a.firma_adres)}"></div>
        <div class="row">
          <div><label class="label">Telefon</label><input class="field" name="firma_telefon" maxlength="40" value="${escapeHtml(a.firma_telefon)}"></div>
          <div><label class="label">Vergi dairesi / no</label><input class="field" name="firma_vergi" maxlength="60" value="${escapeHtml(a.firma_vergi)}"></div>
        </div>
        <div><label class="label">KDV oranı (%) — fiyatlara dahil kabul edilir</label><input class="field" name="kdv_orani" type="number" min="0" max="100" step="0.01" value="${escapeHtml(a.kdv_orani)}"></div>
        <div><label class="label">Fiş alt notu</label><textarea class="field" name="fis_notu" maxlength="500">${escapeHtml(a.fis_notu)}</textarea></div>
        <input type="hidden" name="takip_fiyat" value="0">
        <label class="check-row"><input type="checkbox" name="takip_fiyat" value="1" ${String(a.takip_fiyat ?? '1') === '1' ? 'checked' : ''}> <span>Müşteri bilgilendirme sayfasında tutarları göster</span></label>
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
      </form>
      ${yedekPanelHtml(yedekler)}`;
    return shell('Firma ayarları', content, 'ayarlar');
  }

  function viewPrices() {
    const canEdit = isAdmin();
    const rows = state.fiyatlar.map((f) => `
      <button type="button" class="list-item" ${canEdit ? `data-edit-fiyat="${f.id}"` : 'style="cursor:default"'}>
        <div class="meta">
          <div class="title" style="letter-spacing:0">${escapeHtml(f.ad)}</div>
          <div class="sub">${money(f.fiyat)} / ${escapeHtml(f.birim)}${f.barkod ? ' · barkod: ' + escapeHtml(f.barkod) : ''}${Number(f.aktif) ? '' : ' · pasif'}</div>
        </div>
      </button>`).join('');

    const content = `
      <div class="page-head">
        <div>
          <h2>Birim fiyatlar</h2>
          <p>Fiyat listesi ve ürün barkodları</p>
        </div>
      </div>
      ${canEdit ? `<div class="price-toolbar">
        <button class="btn btn-primary btn-block" type="button" id="btn-new-fiyat">+ Birim fiyat ekle</button>
      </div>` : ''}
      <div class="list">${rows || '<div class="empty-state">Fiyat yok</div>'}</div>`;
    return shell('Birim fiyatlar', content, 'prices');
  }

  function viewRapor(data) {
    const maxAdet = Math.max(1, ...(data.top_islem || []).map((x) => Number(x.adet)));
    const bars = (data.top_islem || []).map((x) => `
      <div class="bar-row">
        <div class="bar-label">${escapeHtml(x.ad || '—')}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round((Number(x.adet) / maxAdet) * 100)}%"></div></div>
        <div class="bar-val">${x.adet} · ${money(x.tutar)}</div>
      </div>`).join('');

    const tips = (data.top_tip || []).map((x) => `
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(TIP_LABEL[x.tip] || x.tip)}</div>
        <div class="stat-num">${x.adet}</div>
        <div class="stat-sub">${money(x.tutar)}</div>
      </div>`).join('');

    const risk = (data.garanti_risk || []).map((i) => `
      <button type="button" class="list-item" data-open-arac="${i.arac_id}">
        <div class="meta">
          <div class="title">${plateHtml(i.plaka, 'sm')}</div>
          <div class="sub">${escapeHtml(TIP_LABEL[i.tip] || i.tip)} · ${formatDate(i.garanti_bitis)}</div>
        </div>
        <span class="chip ${i.risk === 'yuksek' ? 'chip-danger' : i.risk === 'orta' ? 'chip-warn' : 'chip-accent'}">
          ${i.risk === 'yuksek' ? 'Risk yüksek' : i.risk === 'orta' ? (i.kalan_gun + 'g') : (i.kalan_gun + 'g')}
        </span>
      </button>`).join('');

    const oz = data.risk_ozet || {};
    const fin = data.finans || { tahsilat: [], bugun: [], alacaklar: [], acik_toplam: 0, acik_adet: 0 };
    const sum = (arr) => arr.reduce((t, x) => t + Number(x.tutar), 0);
    const yontemRows = (arr) => arr.map((x) =>
      `<div class="kv"><span class="k">${escapeHtml(YONTEM_LABEL[x.yontem] || x.yontem)} (${x.adet})</span><span class="v">${money(x.tutar)}</span></div>`
    ).join('') || '<div class="hint">Tahsilat yok</div>';
    const alacak = (fin.alacaklar || []).map((e) => `
      <button type="button" class="list-item" data-open-isemri="${e.id}">
        <div class="meta">
          <div class="title" style="letter-spacing:0">${plateHtml(e.plaka, 'xs')} ${escapeHtml(e.no || '#' + e.id)}</div>
          <div class="sub">${escapeHtml(e.musteri_adi || 'Müşteri yok')} · ${formatDate(e.created_at)}</div>
        </div>
        <span class="chip chip-danger">${money(e.kalan)}</span>
      </button>`).join('');
    const content = `
      <div class="page-head">
        <div>
          <h2>Raporlar</h2>
          <p>Son ${data.gun || 30} gün — tahsilat, işlem yoğunluğu ve garanti riski</p>
        </div>
      </div>

      <div class="section-title">Tahsilat ve alacaklar</div>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-label">Bugünkü kasa</div><div class="stat-num" style="font-size:1.3rem">${money(sum(fin.bugun || []))}</div></div>
        <div class="stat-card"><div class="stat-label">Dönem tahsilatı</div><div class="stat-num" style="font-size:1.3rem">${money(sum(fin.tahsilat || []))}</div></div>
        <div class="stat-card"><div class="stat-label">Açık alacak</div><div class="stat-num" style="font-size:1.3rem;color:var(--danger)">${money(fin.acik_toplam)}</div><div class="stat-sub">${fin.acik_adet} iş emri</div></div>
      </div>
      <div class="detail-grid" style="margin-top:12px">
        <div class="panel"><div class="label">Bugün · yönteme göre</div>${yontemRows(fin.bugun || [])}</div>
        <div class="panel"><div class="label">Dönem · yönteme göre</div>${yontemRows(fin.tahsilat || [])}</div>
      </div>
      <div class="list" style="margin-top:10px">${alacak || '<div class="empty-state">Açık alacak yok</div>'}</div>

      <div class="section-title">İşlem tipleri</div>
      <div class="stat-grid">${tips || '<div class="empty-state">Veri yok</div>'}</div>

      <div class="section-title">En çok yapılan işlemler</div>
      <div class="panel">${bars || '<div class="empty-state">Veri yok</div>'}</div>

      <div class="section-title">Garanti risk listesi</div>
      <div class="risk-summary">
        <span class="chip chip-danger">Yüksek ${oz.yuksek || 0}</span>
        <span class="chip chip-warn">Orta ${oz.orta || 0}</span>
        <span class="chip chip-accent">Düşük ${oz.dusuk || 0}</span>
      </div>
      <div class="list" style="margin-top:10px">${risk || '<div class="empty-state">Risk kaydı yok</div>'}</div>`;
    return shell('Raporlar', content, 'rapor');
  }

  function viewScan() {
    const content = `
      <div class="page-head">
        <div>
          <h2>QR / Barkod tara</h2>
          <p>Araç etiketi veya ürün barkodu okutun</p>
        </div>
      </div>
      <div class="qr-layout">
        <div class="panel">
          <div id="qr-reader"></div>
        </div>
        <div class="panel stack">
          <label class="label">Kod (manuel)</label>
          <input class="field" id="manual-kod" placeholder="BAKIM:… veya barkod" autocomplete="off">
          <button class="btn btn-primary btn-block" type="button" id="btn-lookup-kod">Sorgula</button>
          <p class="hint">QR etiket → araç kartı · Ürün barkodu → fiyat bilgisi</p>
        </div>
      </div>`;
    return shell('QR / Barkod', content, 'scan');
  }

  function viewAccount() {
    const u = state.user || {};
    const adminLinks = `
      <div class="section-title">Menü</div>
      <div class="list">
        <button type="button" class="list-item" data-nav="bakim"><div class="meta"><div class="title" style="letter-spacing:0">Bakım takvimi</div><div class="sub">Bakım zamanı gelen araçlar ve hatırlatma</div></div></button>
        <button type="button" class="list-item" data-nav="prices"><div class="meta"><div class="title" style="letter-spacing:0">Birim fiyatlar</div><div class="sub">Fiyat listesi ve barkodlar</div></div></button>
      </div>` + (isAdmin() ? `
      <div class="section-title">Yönetim</div>
      <div class="list">
        <button type="button" class="list-item" data-nav="ayarlar"><div class="meta"><div class="title" style="letter-spacing:0">Firma ayarları</div><div class="sub">Fiş başlığı, KDV oranı</div></div></button>
        <button type="button" class="list-item" data-nav="rapor"><div class="meta"><div class="title" style="letter-spacing:0">Raporlar</div><div class="sub">İşlem yoğunluğu ve garanti riski</div></div></button>
        <button type="button" class="list-item" data-nav="users"><div class="meta"><div class="title" style="letter-spacing:0">Kullanıcılar</div><div class="sub">Personel ekle, rol ve şifre yönet</div></div></button>
        <button type="button" class="list-item" data-nav="audit"><div class="meta"><div class="title" style="letter-spacing:0">İşlem kayıtları</div><div class="sub">Kim, ne zaman, neyi değiştirdi</div></div></button>
      </div>` : '');
    const content = `
      <div class="page-head">
        <div>
          <h2>Hesabım</h2>
          <p>Profil ve güvenlik ayarları</p>
        </div>
      </div>
      <div class="panel stack">
        <div><div class="label">Ad</div><strong>${escapeHtml(u.ad || '—')}</strong></div>
        <div><div class="label">Kullanıcı adı</div><strong>${escapeHtml(u.kullanici_adi || '')}</strong></div>
        <div><div class="label">Rol</div><span class="chip ${isAdmin() ? 'chip-accent' : ''}">${isAdmin() ? 'Yönetici' : 'Personel'}</span></div>
        <button class="btn btn-primary btn-block" type="button" id="btn-change-pw">Şifre değiştir</button>
        <button class="btn btn-ghost btn-block" type="button" data-logout>Çıkış yap</button>
      </div>
      ${adminLinks}`;
    return shell('Hesabım', content, 'account');
  }

  function viewUsers(items) {
    const rows = items.map((u) => `
      <button type="button" class="list-item" data-edit-user="${u.id}">
        <div class="meta">
          <div class="title" style="letter-spacing:0">${escapeHtml(u.ad || u.kullanici_adi)}</div>
          <div class="sub">@${escapeHtml(u.kullanici_adi)} · Son giriş: ${u.son_giris_at ? formatDateTime(u.son_giris_at) : 'hiç girmedi'}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
          <span class="chip ${u.rol === 'admin' ? 'chip-accent' : ''}">${u.rol === 'admin' ? 'Yönetici' : 'Personel'}</span>
          ${Number(u.aktif) ? '' : '<span class="chip chip-danger">Pasif</span>'}
          ${Number(u.sifre_degistirmeli) ? '<span class="chip chip-warn">Şifre bekliyor</span>' : ''}
        </div>
      </button>`).join('');
    const content = `
      <div class="page-head">
        <div>
          <h2>Kullanıcılar</h2>
          <p>${items.length} kullanıcı · hesap silinmez, pasifleştirilir</p>
        </div>
      </div>
      <div class="price-toolbar">
        <button class="btn btn-primary btn-block" type="button" id="btn-new-user">+ Kullanıcı ekle</button>
      </div>
      <div class="list">${rows || '<div class="empty-state">Kullanıcı yok</div>'}</div>`;
    return shell('Kullanıcılar', content, 'users');
  }

  function viewAudit(data) {
    const p = state.params || {};
    const offset = data.offset || 0;
    const opts = ['<option value="">Tüm işlemler</option>']
      .concat((data.aksiyonlar || []).map((a) =>
        `<option value="${escapeHtml(a)}" ${a === (p.aksiyon || '') ? 'selected' : ''}>${escapeHtml(AKSIYON_LABEL[a] || a)}</option>`
      )).join('');
    const rows = (data.items || []).map((r) => {
      const d = detailText(r.detay);
      return `
      <div class="list-item" style="cursor:default">
        <div class="meta">
          <div class="title" style="letter-spacing:0">${escapeHtml(AKSIYON_LABEL[r.aksiyon] || r.aksiyon)}</div>
          <div class="sub">${escapeHtml(r.kullanici_adi || 'bilinmiyor')} · ${formatDateTime(r.created_at)} · ${escapeHtml(r.ip || '')}</div>
          ${d ? `<div class="sub" style="word-break:break-word">${escapeHtml(d)}</div>` : ''}
        </div>
      </div>`;
    }).join('');
    const content = `
      <div class="page-head">
        <div>
          <h2>İşlem kayıtları</h2>
          <p>${data.toplam || 0} kayıt</p>
        </div>
      </div>
      <div class="price-toolbar">
        <select class="field" id="audit-filter">${opts}</select>
      </div>
      <div class="list">${rows || '<div class="empty-state">Kayıt yok</div>'}</div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn-ghost" type="button" data-audit-page="${Math.max(0, offset - data.limit)}" ${offset <= 0 ? 'disabled' : ''}>← Yeni</button>
        <button class="btn btn-ghost" type="button" data-audit-page="${offset + data.limit}" ${offset + data.limit >= (data.toplam || 0) ? 'disabled' : ''}>Eski →</button>
      </div>`;
    return shell('İşlem kayıtları', content, 'audit');
  }

  // ——— Modals ———

  function modalPassword(forced = false) {
    state.modalLocked = forced;
    openModal(`
      <h2>${forced ? 'Yeni şifre belirleyin' : 'Şifre değiştir'}</h2>
      ${forced ? '<p class="hint" style="margin-bottom:14px">Güvenlik için devam etmeden önce kendi şifrenizi belirlemelisiniz.</p>' : ''}
      <form id="form-password" class="stack">
        <input type="text" name="kullanici_adi" value="${escapeHtml(state.user?.kullanici_adi || '')}" autocomplete="username" hidden>
        <div><label class="label">Mevcut şifre</label><input class="field" type="password" name="eski_sifre" autocomplete="current-password" required></div>
        <div><label class="label">Yeni şifre</label><input class="field" type="password" name="yeni_sifre" autocomplete="new-password" minlength="8" required></div>
        <div><label class="label">Yeni şifre (tekrar)</label><input class="field" type="password" name="yeni_sifre2" autocomplete="new-password" minlength="8" required></div>
        <p class="hint">En az 8 karakter; en az bir harf ve bir rakam içermeli.</p>
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
        ${forced
          ? '<button class="btn btn-ghost btn-block" type="button" id="btn-forced-logout">Çıkış yap</button>'
          : '<button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>'}
      </form>`);
  }

  function modalUser(item = null) {
    const self = item && state.user && Number(item.id) === Number(state.user.id);
    openModal(`
      <h2>${item ? 'Kullanıcı düzenle' : 'Yeni kullanıcı'}</h2>
      <form id="form-user" class="stack" data-id="${item ? item.id : ''}">
        ${item
          ? `<div><label class="label">Kullanıcı adı</label><input class="field" value="${escapeHtml(item.kullanici_adi)}" disabled></div>`
          : `<div><label class="label">Kullanıcı adı</label><input class="field" name="kullanici_adi" required pattern="[a-zA-Z0-9._-]{3,32}" autocapitalize="none" placeholder="ornek.kullanici"></div>`}
        <div><label class="label">Ad soyad</label><input class="field" name="ad" required value="${escapeHtml(item?.ad || '')}"></div>
        <div>
          <label class="label">Rol</label>
          <select class="field" name="rol" ${self ? 'disabled' : ''}>
            <option value="personel" ${item?.rol !== 'admin' ? 'selected' : ''}>Personel</option>
            <option value="admin" ${item?.rol === 'admin' ? 'selected' : ''}>Yönetici</option>
          </select>
        </div>
        ${item
          ? `<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" name="aktif" ${Number(item.aktif) ? 'checked' : ''} ${self ? 'disabled' : ''}> Aktif (giriş yapabilir)</label>
             ${self ? '<p class="hint">Kendi rolünüzü ve durumunuzu değiştiremezsiniz.</p>' : ''}`
          : `<div><label class="label">Geçici şifre</label><input class="field" type="text" name="sifre" required minlength="8" autocomplete="off"></div>
             <p class="hint">Kullanıcı ilk girişte kendi şifresini belirleyecek. En az 8 karakter, harf + rakam.</p>`}
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
        ${item ? '<button class="btn btn-ghost btn-block" type="button" id="btn-reset-pw">Şifre sıfırla</button>' : ''}
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);
  }

  function modalResetPw(item) {
    openModal(`
      <h2>Şifre sıfırla</h2>
      <p class="hint" style="margin-bottom:14px">${escapeHtml(item.ad || item.kullanici_adi)} için yeni geçici şifre belirleyin. İlk girişte değiştirmesi istenecek.</p>
      <form id="form-reset-pw" class="stack" data-id="${item.id}">
        <div><label class="label">Geçici şifre</label><input class="field" type="text" name="sifre" required minlength="8" autocomplete="off"></div>
        <button class="btn btn-primary btn-block" type="submit">Sıfırla</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);
  }

  // ——— Müşteri seçici (araç formlarında) ———

  function musteriPickerHtml(sel = null) {
    const id = sel && sel.id ? sel.id : '';
    const ad = sel && sel.ad ? sel.ad : '';
    return `
      <div class="mp" id="mp">
        <label class="label">Müşteri</label>
        <input type="hidden" name="musteri_id" id="mp-id" value="${escapeHtml(id)}">
        <input class="field" id="mp-q" placeholder="Ad veya telefonla ara; yoksa yeni ad yazın" autocomplete="off" value="${escapeHtml(ad)}">
        <div class="mp-list" id="mp-list"></div>
        <div class="hint mp-note" id="mp-note"></div>
        <div id="mp-new" hidden style="margin-top:8px">
          <label class="label">Telefon (yeni müşteri)</label>
          <input class="field" id="mp-tel" inputmode="tel" autocomplete="off">
        </div>
      </div>`;
  }

  function initMusteriPicker() {
    const q = document.getElementById('mp-q');
    if (!q) return;
    const idEl = document.getElementById('mp-id');
    const list = document.getElementById('mp-list');
    const note = document.getElementById('mp-note');
    const newBox = document.getElementById('mp-new');
    let timer = null;
    let seq = 0;

    const refresh = () => {
      const text = q.value.trim();
      if (idEl.value) {
        note.className = 'hint mp-note ok';
        note.textContent = '✓ Kayıtlı müşteri seçili (değiştirmek için yazın)';
        newBox.hidden = true;
      } else if (text) {
        note.className = 'hint mp-note';
        note.textContent = `Eşleşme seçilmezse “${text}” yeni müşteri olarak kaydedilir.`;
        newBox.hidden = false;
      } else {
        note.textContent = '';
        newBox.hidden = true;
      }
    };

    q.addEventListener('input', () => {
      idEl.value = '';
      refresh();
      clearTimeout(timer);
      const text = q.value.trim();
      if (text.length < 2) { list.innerHTML = ''; return; }
      timer = setTimeout(async () => {
        const my = ++seq;
        try {
          const res = await api('/musteri.php?action=search&q=' + encodeURIComponent(text));
          if (my !== seq || idEl.value) return;
          list.innerHTML = (res.items || []).map((m) => `
            <button type="button" class="mp-item" data-mp-pick="${m.id}" data-ad="${escapeHtml(m.ad)}">
              ${escapeHtml(m.ad)}<small>${escapeHtml(m.telefon || 'telefon yok')} · ${m.arac_sayisi} araç</small>
            </button>`).join('');
        } catch (_) { list.innerHTML = ''; }
      }, 250);
    });

    list.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-mp-pick]');
      if (!b) return;
      idEl.value = b.getAttribute('data-mp-pick');
      q.value = b.getAttribute('data-ad');
      list.innerHTML = '';
      refresh();
    });
    refresh();
  }

  /** Formdaki seçime göre müşteri id'sini döner; gerekirse yeni müşteri oluşturur. */
  async function resolveMusteriId(form) {
    const id = form.querySelector('#mp-id')?.value;
    if (id) return Number(id);
    const ad = (form.querySelector('#mp-q')?.value || '').trim();
    if (!ad) return null;
    const telefon = (form.querySelector('#mp-tel')?.value || '').trim();
    const create = (force) => api('/musteri.php?action=create', { method: 'POST', body: { ad, telefon, force } });
    try {
      const res = await create(false);
      return res.musteri.id;
    } catch (e) {
      if (e.kod === 'telefon_var' && confirm(e.message + '. Yine de yeni müşteri olarak eklensin mi?')) {
        const res = await create(true);
        return res.musteri.id;
      }
      throw e;
    }
  }

  function modalNewArac(plaka = '', musteri = null) {
    openModal(`
      <h2>Yeni araç</h2>
      <form id="form-new-arac" class="stack">
        <div><label class="label">Plaka</label>${plateInputHtml({ name: 'plaka', value: plaka, required: true })}</div>
        <div><label class="label">Marka / model</label><input class="field" name="marka_model" placeholder="Ford Transit"></div>
        ${musteriPickerHtml(musteri)}
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);
    initMusteriPicker();
  }

  function modalEditArac(arac) {
    openModal(`
      <h2>Araç düzenle</h2>
      <form id="form-edit-arac" class="stack">
        <input type="hidden" name="id" value="${arac.id}">
        <div><label class="label">Plaka</label>${plateHtml(arac.plaka, 'md')}</div>
        <div><label class="label">Marka / model</label><input class="field" name="marka_model" value="${escapeHtml(arac.marka_model || '')}"></div>
        ${musteriPickerHtml(arac.musteri_id ? { id: arac.musteri_id, ad: arac.musteri_adi } : (arac.musteri_adi ? { id: '', ad: arac.musteri_adi } : null))}
        <div><label class="label">Not</label><textarea class="field" name="notlar">${escapeHtml(arac.notlar || '')}</textarea></div>
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);
    initMusteriPicker();
  }

  function modalMusteri(item = null) {
    const m = item || {};
    openModal(`
      <h2>${item ? 'Müşteri düzenle' : 'Yeni müşteri'}</h2>
      <form id="form-musteri" class="stack" data-id="${item ? item.id : ''}">
        <div><label class="label">Ad soyad / unvan</label><input class="field" name="ad" required maxlength="120" value="${escapeHtml(m.ad || '')}"></div>
        <div class="row">
          <div><label class="label">Telefon</label><input class="field" name="telefon" inputmode="tel" maxlength="30" value="${escapeHtml(m.telefon || '')}"></div>
          <div><label class="label">E-posta</label><input class="field" name="email" type="email" maxlength="120" value="${escapeHtml(m.email || '')}"></div>
        </div>
        <div><label class="label">Vergi no / TC kimlik no</label><input class="field" name="vergi_no" inputmode="numeric" pattern="\\d{10,11}" maxlength="11" value="${escapeHtml(m.vergi_no || '')}" placeholder="Opsiyonel"></div>
        <div><label class="label">Adres</label><input class="field" name="adres" maxlength="255" value="${escapeHtml(m.adres || '')}"></div>
        <div><label class="label">Not</label><textarea class="field" name="notlar">${escapeHtml(m.notlar || '')}</textarea></div>
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);
  }

  function modalOdeme(emirId, kalan) {
    openModal(`
      <h2>Ödeme al</h2>
      <form id="form-odeme" class="stack" data-emir="${emirId}" data-kalan="${kalan}">
        <div class="panel"><div class="label">Kalan tutar</div><strong style="font-size:1.2rem">${money(Math.max(0, kalan))}</strong></div>
        <div><label class="label">Tutar (₺)</label><input class="field" name="tutar" type="number" step="0.01" min="0.01" required value="${kalan > 0 ? kalan.toFixed(2) : ''}" inputmode="decimal"></div>
        <div>
          <label class="label">Yöntem</label>
          <select class="field" name="yontem">
            <option value="nakit">Nakit</option>
            <option value="kart">Kart</option>
            <option value="havale">Havale / EFT</option>
            <option value="diger">Diğer</option>
          </select>
        </div>
        <div><label class="label">Açıklama</label><input class="field" name="aciklama" maxlength="255" placeholder="Opsiyonel (kapora, ara ödeme…)"></div>
        <button class="btn btn-primary btn-block" type="submit">Ödemeyi kaydet</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);
  }

  function modalIndirim(emirId, ozet) {
    openModal(`
      <h2>İndirim</h2>
      <form id="form-indirim" class="stack" data-emir="${emirId}">
        <p class="hint">Ara toplam ${money(ozet.ara_toplam)}. İndirim tutarını girin (kaldırmak için 0).</p>
        <div><label class="label">İndirim tutarı (₺)</label><input class="field" name="indirim" type="number" step="0.01" min="0" max="${ozet.ara_toplam}" required value="${ozet.indirim}"></div>
        <button class="btn btn-primary btn-block" type="submit">Uygula</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);
  }

  async function modalIslem(aracId, preselectFiyatId = null, emirId = null) {
    let fiyatlar = state.fiyatlar;
    if (!fiyatlar.length) {
      const res = await api('/fiyat.php?action=list');
      fiyatlar = res.items || [];
      state.fiyatlar = fiyatlar;
    }
    const opts = fiyatlar.filter((f) => Number(f.aktif)).map((f) =>
      `<option value="${f.id}" data-fiyat="${f.fiyat}" ${preselectFiyatId && Number(preselectFiyatId) === Number(f.id) ? 'selected' : ''}>${escapeHtml(f.ad)} — ${money(f.fiyat)}</option>`
    ).join('');

    fotoDraftReset();
    openModal(`
      <h2>İşlem ekle</h2>
      <form id="form-islem" class="stack" data-arac="${aracId}" data-emir="${emirId || ''}">
        <div>
          <label class="label">Tip</label>
          <select class="field" name="tip">
            <option value="yag_bakimi">Yağ bakımı</option>
            <option value="filtre">Filtre</option>
            <option value="genel">Genel bakım</option>
            <option value="diger">Diğer</option>
          </select>
        </div>
        <div>
          <label class="label">Birim fiyat</label>
          <select class="field" name="birim_fiyat_id" id="islem-fiyat">
            <option value="">— Manuel tutar —</option>
            ${opts}
          </select>
        </div>
        <div class="row">
          <div><label class="label">Miktar</label><input class="field" name="miktar" type="number" step="0.01" min="0.01" value="1" id="islem-miktar"></div>
          <div><label class="label">Tutar</label><input class="field" name="tutar" type="number" step="0.01" min="0" value="0" id="islem-tutar"></div>
        </div>
        <div><label class="label">Açıklama</label><input class="field" name="aciklama"></div>
        <div><label class="label">Garanti (gün)</label><input class="field" name="garanti_gun" type="number" min="0" placeholder="örn. 90"></div>
        ${fotoPickerHtml('İşlem fotoğrafları')}
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);

    const syncTutar = () => {
      const sel = document.getElementById('islem-fiyat');
      const opt = sel.options[sel.selectedIndex];
      const miktar = Number(document.getElementById('islem-miktar').value) || 1;
      const fiyat = opt?.dataset.fiyat ? Number(opt.dataset.fiyat) : null;
      const tutarEl = document.getElementById('islem-tutar');
      if (fiyat != null) {
        tutarEl.value = (fiyat * miktar).toFixed(2);
        tutarEl.readOnly = true;
      } else {
        tutarEl.readOnly = false;
      }
    };
    document.getElementById('islem-fiyat').addEventListener('change', syncTutar);
    document.getElementById('islem-miktar').addEventListener('input', syncTutar);
    syncTutar();
  }

  function modalFiyat(item = null) {
    openModal(`
      <h2>${item ? 'Fiyat düzenle' : 'Yeni fiyat'}</h2>
      <form id="form-fiyat" class="stack" data-id="${item ? item.id : ''}">
        <div><label class="label">Ad</label><input class="field" name="ad" required value="${escapeHtml(item?.ad || '')}"></div>
        <div class="row">
          <div><label class="label">Fiyat</label><input class="field" name="fiyat" type="number" step="0.01" min="0" required value="${item ? item.fiyat : ''}"></div>
          <div><label class="label">Birim</label><input class="field" name="birim" value="${escapeHtml(item?.birim || 'adet')}"></div>
        </div>
        <div><label class="label">Barkod</label><input class="field" name="barkod" value="${escapeHtml(item?.barkod || '')}" placeholder="Opsiyonel"></div>
        ${item ? `<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" name="aktif" ${Number(item.aktif) ? 'checked' : ''}> Aktif</label>` : ''}
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
        ${item ? `<button class="btn btn-danger btn-block" type="button" id="btn-del-fiyat">Pasifleştir</button>` : ''}
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);
  }

  function modalFiyatHit(item) {
    openModal(`
      <h2>Barkod bulundu</h2>
      <div class="stack">
        <div class="panel">
          <strong style="font-size:1.1rem">${escapeHtml(item.ad)}</strong>
          <div style="margin-top:6px;color:var(--accent);font-weight:700;font-size:1.2rem">${money(item.fiyat)}</div>
          <div style="color:var(--muted);margin-top:4px">${escapeHtml(item.birim)} · ${escapeHtml(item.barkod || '')}</div>
        </div>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>Kapat</button>
      </div>`);
  }

  function qrPayload(kod) {
    const k = String(kod || '').replace(/^BAKIM:/i, '').trim();
    return 'BAKIM:' + k;
  }

  function renderQr(kod, raw = false) {
    const host = document.getElementById('qr-host');
    if (!host) return;
    host.innerHTML = '';
    const text = raw ? String(kod) : qrPayload(kod);

    if (typeof QRCode === 'function') {
      try {
        // qrcodejs: div içine canvas/img üretir
        // eslint-disable-next-line no-new
        new QRCode(host, {
          text,
          width: 220,
          height: 220,
          colorDark: '#0f172a',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.H,
        });
        return;
      } catch (_) { /* fallback below */ }
    }

    const img = document.createElement('img');
    img.width = 220;
    img.height = 220;
    img.alt = 'QR kod';
    img.src = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=' + encodeURIComponent(text);
    host.appendChild(img);
  }

  function qrImageDataUrl() {
    const host = document.getElementById('qr-host');
    if (!host) return '';
    const canvas = host.querySelector('canvas');
    if (canvas) return canvas.toDataURL('image/png');
    const img = host.querySelector('img');
    return img ? img.src : '';
  }

  async function modalEtiket(arac) {
    const etiket = arac.etiket;
    openModal(`
      <h2>Araç etiketi</h2>
      <div class="stack" id="etiket-panel" data-arac="${arac.id}">
        ${etiket ? `
          <div class="qr-box">
            <div id="qr-host" class="qr-host"></div>
            <div class="qr-code-text">${escapeHtml(etiket.kod)}</div>
          </div>
          <button class="btn btn-ghost btn-block" type="button" id="btn-print-etiket">Yazdır</button>
          <button class="btn btn-danger btn-block" type="button" id="btn-remove-etiket" data-etiket="${etiket.id}">Etiketi çıkar</button>
        ` : `
          <p style="color:var(--muted);margin:0">Aktif etiket yok.</p>
          <button class="btn btn-primary btn-block" type="button" id="btn-create-etiket">Yeni QR etiket oluştur</button>
        `}
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>Kapat</button>
      </div>`);
    if (etiket) renderQr(etiket.kod);
  }

  async function showCreatedEtiket(etiket) {
    openModal(`
      <h2>Etiket hazır</h2>
      <div class="stack">
        <div class="qr-box">
          <div id="qr-host" class="qr-host"></div>
          <div class="qr-code-text">${escapeHtml(etiket.kod)}</div>
        </div>
        <button class="btn btn-ghost btn-block" type="button" id="btn-print-etiket">Yazdır</button>
        <button class="btn btn-primary btn-block" type="button" data-close-modal>Tamam</button>
      </div>`);
    renderQr(etiket.kod);
  }

  function printEtiket() {
    const code = document.querySelector('.qr-code-text')?.textContent || '';
    const src = qrImageDataUrl();
    if (!src) return toast('QR henüz hazır değil', 'error');
    const w = window.open('', '_blank');
    if (!w) return toast('Pop-up engellendi', 'error');
    w.document.write(`<!DOCTYPE html><html><head><title>Etiket ${code}</title>
      <style>body{font-family:sans-serif;text-align:center;padding:24px}img{width:240px}h1{letter-spacing:.15em}</style>
      </head><body><img src="${src}"><h1>${code}</h1><script>onload=()=>print()<\/script></body></html>`);
    w.document.close();
  }

  // ═══════════════════════════════════════════════════════════════
  // Fotoğraf seçme (galeri / kamera), kamera ekranı, plaka OCR
  // ═══════════════════════════════════════════════════════════════

  const ICON_CAMERA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.6-2h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/></svg>';
  const ICON_IMAGE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9"/></svg>';

  const ICON_WA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.5A9.9 9.9 0 1 0 12.04 2zm0 1.8a8.1 8.1 0 1 1-4.3 15l-.3-.2-3.1.9.9-3-.2-.3A8.1 8.1 0 0 1 12.04 3.8zM8.6 7.6c-.2 0-.5.1-.7.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 2.4 1 2.9.8 3.4.7.5-.1 1.7-.7 1.9-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.4l-1.8-.9c-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.6.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.5-1.4-1.8-.2-.3 0-.4.1-.6l.4-.5c.1-.1.2-.3.3-.4.1-.2 0-.3 0-.5l-.8-2c-.2-.5-.4-.4-.6-.4z"/></svg>';

  const isTouchDevice = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const canLiveCamera = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext);

  /** Dosya seçtirir. camera=true mobilde doğrudan kamerayı açar; false ise galeri/dosya (çoklu). */
  function pickFiles({ camera = false, multiple = true } = {}) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (camera) input.setAttribute('capture', 'environment');
      else input.multiple = multiple;
      input.style.display = 'none';
      document.body.appendChild(input);
      let done = false;
      const finish = (files) => {
        if (done) return;
        done = true;
        setTimeout(() => input.remove(), 0);
        resolve(files);
      };
      input.addEventListener('change', () => finish(Array.from(input.files || [])));
      input.addEventListener('cancel', () => finish([]));
      input.click();
    });
  }

  /** Kamera ile fotoğraf: bilgisayarda canlı kamera ekranı, telefonda yerel kamera uygulaması. */
  async function takePhotos() {
    if (!isTouchDevice() && canLiveCamera()) {
      try {
        return await openCameraOverlay({ mode: 'photo' });
      } catch (e) {
        toast(cameraErrorText(e) + ' Dosya seçebilirsiniz.', 'error');
        return pickFiles({ camera: false, multiple: true });
      }
    }
    return pickFiles({ camera: true, multiple: false });
  }

  function cameraErrorText(e) {
    const n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Kamera izni verilmedi.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Kamera bulunamadı.';
    if (n === 'NotReadableError') return 'Kamera başka bir uygulama tarafından kullanılıyor.';
    return 'Kamera açılamadı.';
  }

  /**
   * Tam ekran canlı kamera. mode='photo': çoklu çekim, "Bitti" ile File[] döner.
   * mode='plate': plaka çerçevesi gösterir, tek çekimde çerçeveye kırpılmış File[] döner.
   * Kamera açılamazsa reddeder (çağıran yedek yönteme geçer).
   */
  function openCameraOverlay({ mode = 'photo' } = {}) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('div');
      el.className = 'cam cam-' + mode;
      el.innerHTML = `
        <video class="cam-video" playsinline muted autoplay></video>
        ${mode === 'plate' ? '<div class="cam-frame"></div><p class="cam-hint">Plakayı çerçeveye sığdırın ve çekin</p>' : '<p class="cam-hint" id="cam-hint">Fotoğraf çekin</p>'}
        <div class="cam-flash"></div>
        <div class="cam-bar">
          <button type="button" class="cam-btn" data-cam="close" aria-label="Vazgeç">✕</button>
          <button type="button" class="cam-shutter" data-cam="shot" aria-label="Fotoğraf çek"></button>
          ${mode === 'photo'
            ? '<button type="button" class="cam-btn cam-done" data-cam="done" aria-label="Bitti" hidden>Bitti</button>'
            : '<button type="button" class="cam-btn" data-cam="flip" aria-label="Kamerayı çevir" hidden>⟲</button>'}
        </div>
        ${mode === 'photo' ? '<button type="button" class="cam-flip" data-cam="flip" aria-label="Kamerayı çevir" hidden>⟲</button>' : ''}`;
      document.body.appendChild(el);

      const video = el.querySelector('video');
      let stream = null;
      let facing = 'environment';
      let finished = false;
      const shots = [];

      const stop = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; };
      const end = (files) => {
        if (finished) return;
        finished = true;
        document.removeEventListener('keydown', onKey, true);
        stop();
        el.remove();
        resolve(files);
      };
      const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); end([]); } };
      document.addEventListener('keydown', onKey, true);

      const start = async () => {
        stop();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        video.srcObject = stream;
        await video.play().catch(() => {});
      };

      const capture = () => new Promise((res) => {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) return res(null);
        let sx = 0; let sy = 0; let sw = vw; let sh = vh;
        if (mode === 'plate') {
          const vr = video.getBoundingClientRect();
          const fr = el.querySelector('.cam-frame').getBoundingClientRect();
          const s = Math.max(vr.width / vw, vr.height / vh);
          const ox = (vw * s - vr.width) / 2;
          const oy = (vh * s - vr.height) / 2;
          const padX = fr.width * 0.04;
          const padY = fr.height * 0.12;
          sx = Math.max(0, (fr.left - padX - vr.left + ox) / s);
          sy = Math.max(0, (fr.top - padY - vr.top + oy) / s);
          sw = Math.min(vw - sx, (fr.width + padX * 2) / s);
          sh = Math.min(vh - sy, (fr.height + padY * 2) / s);
        }
        const maxSide = mode === 'plate' ? 2400 : 1920;
        const k = Math.min(1, maxSide / Math.max(sw, sh));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(sw * k);
        canvas.height = Math.round(sh * k);
        canvas.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          res(blob ? new File([blob], mode === 'plate' ? 'plaka.jpg' : 'foto.jpg', { type: 'image/jpeg' }) : null);
        }, 'image/jpeg', 0.9);
      });

      el.addEventListener('click', async (ev) => {
        const btn = ev.target instanceof Element ? ev.target.closest('[data-cam]') : null;
        if (!btn) return;
        const act = btn.getAttribute('data-cam');
        if (act === 'close') return end([]);
        if (act === 'done') return end(shots);
        if (act === 'flip') {
          facing = facing === 'environment' ? 'user' : 'environment';
          try { await start(); } catch (_) { facing = facing === 'environment' ? 'user' : 'environment'; }
          return;
        }
        if (act === 'shot') {
          el.classList.add('flash');
          setTimeout(() => el.classList.remove('flash'), 160);
          const file = await capture();
          if (!file) return toast('Görüntü alınamadı, tekrar deneyin', 'error');
          if (mode === 'plate') return end([file]);
          shots.push(file);
          const done = el.querySelector('[data-cam="done"]');
          done.hidden = false;
          done.textContent = `Bitti (${shots.length})`;
          const hint = el.querySelector('#cam-hint');
          if (hint) hint.textContent = `${shots.length} fotoğraf çekildi — devam edin veya "Bitti"ye basın`;
        }
      });

      start().then(async () => {
        try {
          const devs = await navigator.mediaDevices.enumerateDevices();
          if (devs.filter((d) => d.kind === 'videoinput').length > 1) {
            el.querySelectorAll('[data-cam="flip"]').forEach((b) => { b.hidden = false; });
          }
        } catch (_) { /* önemli değil */ }
      }).catch((e) => {
        finished = true;
        document.removeEventListener('keydown', onKey, true);
        stop();
        el.remove();
        reject(e);
      });
    });
  }

  // ——— Fotoğraf taslağı (yüklemeden önce önizleme + isteğe bağlı açıklama) ———

  const fotoDraft = { items: [], seq: 0 };
  const fotoReg = new Map(); // id → foto kaydı (görüntüleyici için)

  function fotoDraftReset() {
    fotoDraft.items.forEach((it) => URL.revokeObjectURL(it.url));
    fotoDraft.items = [];
  }

  async function fotoDraftAdd(files) {
    const list = Array.from(files || []).filter((f) => f && /^image\//.test(f.type || 'image/jpeg'));
    for (const f of list) {
      try {
        const small = await resizeImageFile(f, 1600);
        fotoDraft.items.push({ id: ++fotoDraft.seq, file: small, url: URL.createObjectURL(small), aciklama: '' });
      } catch (e) {
        toast(e.message, 'error');
      }
    }
    fotoDraftRender();
  }

  function fotoPickerHtml(label = 'Fotoğraflar') {
    return `
      <div class="fp">
        <label class="label">${escapeHtml(label)} <span class="opt">(isteğe bağlı)</span></label>
        <div class="fp-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-fp="camera">${ICON_CAMERA} Kamera</button>
          <button type="button" class="btn btn-ghost btn-sm" data-fp="gallery">${ICON_IMAGE} Galeri</button>
        </div>
        <div class="fp-list" id="fp-list"></div>
      </div>`;
  }

  function fotoDraftRender() {
    const host = document.getElementById('fp-list');
    if (!host) return;
    host.innerHTML = fotoDraft.items.map((it) => `
      <div class="fp-item" data-fp-item="${it.id}">
        <img src="${it.url}" alt="">
        <input class="field fp-cap" data-fp-cap="${it.id}" maxlength="255" placeholder="Açıklama yazın (isteğe bağlı)" value="${escapeHtml(it.aciklama)}">
        <button type="button" class="fp-del" data-fp-del="${it.id}" aria-label="Fotoğrafı kaldır">✕</button>
      </div>`).join('');
  }

  /** Taslaktaki fotoğrafları sırayla yükler. Başarısız sayısını döner. */
  async function fotoDraftUpload(aracId, islemId = null) {
    const items = fotoDraft.items.slice();
    let fail = 0;
    for (let n = 0; n < items.length; n++) {
      const it = items[n];
      toast(`Fotoğraf yükleniyor ${n + 1}/${items.length}…`, '', 20000);
      try {
        const fd = new FormData();
        fd.append('arac_id', String(aracId));
        if (islemId) fd.append('islem_id', String(islemId));
        if (it.aciklama.trim()) fd.append('aciklama', it.aciklama.trim());
        fd.append('foto', it.file);
        await api('/upload.php', { method: 'POST', body: fd });
      } catch (e) {
        fail++;
        if (e.status === undefined) { fail += items.length - n - 1; break; }
      }
    }
    return fail;
  }

  document.addEventListener('click', async (ev) => {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t) return;
    const fp = t.closest('[data-fp]');
    if (fp) {
      const kind = fp.getAttribute('data-fp');
      const files = kind === 'camera' ? await takePhotos() : await pickFiles({ camera: false, multiple: true });
      if (files && files.length) await fotoDraftAdd(files);
      return;
    }
    const del = t.closest('[data-fp-del]');
    if (del) {
      const id = Number(del.getAttribute('data-fp-del'));
      const it = fotoDraft.items.find((x) => x.id === id);
      if (it) URL.revokeObjectURL(it.url);
      fotoDraft.items = fotoDraft.items.filter((x) => x.id !== id);
      fotoDraftRender();
    }
  });

  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t instanceof HTMLInputElement && t.hasAttribute('data-fp-cap')) {
      const it = fotoDraft.items.find((x) => x.id === Number(t.getAttribute('data-fp-cap')));
      if (it) it.aciklama = t.value;
    }
  });

  // ——— Kayıtlı fotoğrafları gösterme / düzenleme ———

  /** Açıklamalı küçük resim ızgarası (tıklanınca büyütme/düzenleme penceresi açılır). */
  function fotoGridHtml(list) {
    if (!list || !list.length) return '';
    return `<div class="foto-grid">${list.map((f) => {
      fotoReg.set(Number(f.id), f);
      return `
      <figure class="foto-fig">
        <button type="button" class="foto-btn" data-foto-view="${f.id}" aria-label="Fotoğrafı aç"><img loading="lazy" src="${escapeHtml(mediaUrl(f.dosya_yolu))}" alt="${escapeHtml(f.aciklama || 'Fotoğraf')}"></button>
        ${f.aciklama ? `<figcaption>${escapeHtml(f.aciklama)}</figcaption>` : ''}
      </figure>`;
    }).join('')}</div>`;
  }

  function modalFotoGoruntule(id) {
    const f = fotoReg.get(Number(id));
    if (!f) return;
    const yetki = isAdmin() || (f.user_id != null && Number(f.user_id) === Number(state.user?.id));
    openModal(`
      <h2>Fotoğraf</h2>
      <div class="stack" data-foto-id="${f.id}">
        <img class="foto-big" src="${escapeHtml(mediaUrl(f.dosya_yolu))}" alt="">
        <div class="hint">${formatDateTime(f.created_at)}</div>
        <div>
          <label class="label">Açıklama <span class="opt">(isteğe bağlı)</span></label>
          <input class="field" id="foto-aciklama" maxlength="255" value="${escapeHtml(f.aciklama || '')}" placeholder="Fotoğraf için açıklama">
        </div>
        <button class="btn btn-primary btn-block" type="button" data-foto-save="${f.id}">Açıklamayı kaydet</button>
        ${yetki ? `<button class="btn btn-danger btn-block" type="button" data-foto-delete="${f.id}">Fotoğrafı sil</button>` : ''}
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>Kapat</button>
      </div>`);
  }

  /** Araca (ve istenirse bir işleme) fotoğraf ekleme penceresi. */
  function modalFotoEkle(aracId, islemId = null) {
    fotoDraftReset();
    openModal(`
      <h2>Fotoğraf ekle</h2>
      <form id="form-foto-ekle" class="stack" data-arac="${aracId}" data-islem="${islemId || ''}">
        ${fotoPickerHtml('Fotoğraflar')}
        <button class="btn btn-primary btn-block" type="submit">Yükle</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </form>`);
  }

  document.addEventListener('click', async (ev) => {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t) return;

    const view = t.closest('[data-foto-view]');
    if (view) { modalFotoGoruntule(view.getAttribute('data-foto-view')); return; }

    const add = t.closest('[data-islem-foto]');
    if (add) {
      ev.stopPropagation();
      modalFotoEkle(Number(add.getAttribute('data-arac')), Number(add.getAttribute('data-islem-foto')));
      return;
    }

    const save = t.closest('[data-foto-save]');
    if (save) {
      try {
        await api('/foto.php?action=update', { method: 'POST', body: { id: Number(save.getAttribute('data-foto-save')), aciklama: document.getElementById('foto-aciklama').value } });
        toast('Açıklama kaydedildi', 'ok');
        closeModal();
        render();
      } catch (e) { toast(e.message, 'error'); }
      return;
    }

    const del = t.closest('[data-foto-delete]');
    if (del) {
      if (!confirm('Bu fotoğraf silinsin mi?')) return;
      try {
        await api('/foto.php?action=delete', { method: 'POST', body: { id: Number(del.getAttribute('data-foto-delete')) } });
        toast('Fotoğraf silindi', 'ok');
        closeModal();
        render();
      } catch (e) { toast(e.message, 'error'); }
    }
  });

  // ——— Müşteri takip bağlantısı ———

  function takipUrl(token) {
    return new URL('../api/takip.php?t=' + token, window.location.href).href;
  }

  function waNumber(tel) {
    let d = String(tel || '').replace(/\D+/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (d.length === 11 && d.startsWith('0')) d = '9' + d;
    else if (d.length === 10) d = '90' + d;
    return d.length >= 11 ? d : '';
  }

  function takipMesaj(arac, durum, url) {
    const ad = arac.musteri_adi ? ' ' + arac.musteri_adi : '';
    const pl = formatPlaka(arac.plaka);
    if (durum === 'hazir') return `Merhaba${ad}, ${pl} plakalı aracınız hazır, teslim alabilirsiniz. Yapılan işlemleri buradan görebilirsiniz: ${url}`;
    return `Merhaba${ad}, ${pl} plakalı aracınızın durumunu ve yapılan işlemleri buradan takip edebilirsiniz: ${url}`;
  }

  async function modalTakip(arac, durum = null, yenile = false) {
    let res;
    try {
      res = await api('/arac.php?action=takip', { method: 'POST', body: { arac_id: Number(arac.id), yenile } });
    } catch (e) { return toast(e.message, 'error'); }
    const url = takipUrl(res.token);
    const msg = takipMesaj(arac, durum, url);
    const wa = waNumber(arac.telefon);
    const yerel = /^(localhost|127\.|\[::1\])/.test(window.location.hostname);
    openModal(`
      <h2>${durum === 'hazir' ? 'Araç hazır — müşteriye bildir' : 'Müşteri bilgilendirme'}</h2>
      <div class="stack">
        <p class="hint">Bu bağlantıyı alan kişi aracın durumunu, yapılan işlemleri ve fotoğrafları görür. Giriş gerekmez, yalnızca okuma yapılır.</p>
        ${yerel ? '<p class="hint" style="color:var(--warn-ink,#b45309)">Uygulamayı şu an "localhost" ile açtınız; bu bağlantı yalnızca bu bilgisayarda çalışır. Müşterinin açabilmesi için uygulamayı sunucunun dış adresiyle (alan adı veya IP) açıp bağlantıyı oradan oluşturun.</p>' : ''}
        <div class="qr-box"><div id="qr-host" class="qr-host"></div></div>
        <input class="field" id="takip-url" readonly value="${escapeHtml(url)}">
        <div class="btn-row">
          <button class="btn btn-ghost" type="button" data-takip-copy>Kopyala</button>
          <a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}">WhatsApp</a>
          ${arac.telefon ? `<a class="btn btn-ghost" href="sms:${escapeHtml(String(arac.telefon).replace(/[^\d+]/g, ''))}?&body=${encodeURIComponent(msg)}">SMS</a>` : ''}
          <a class="btn btn-ghost" target="_blank" rel="noopener" href="${escapeHtml(url)}">Önizle</a>
        </div>
        <button class="btn btn-danger btn-block" type="button" data-takip-yenile>Bağlantıyı yenile (eskisi geçersiz olur)</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>Kapat</button>
      </div>`);
    modalSheet.dataset.takipArac = JSON.stringify({ id: arac.id, plaka: arac.plaka, telefon: arac.telefon || '', musteri_adi: arac.musteri_adi || '' });
    renderQr(url, true);
  }

  document.addEventListener('click', async (ev) => {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t) return;
    if (t.closest('[data-takip-copy]')) {
      const v = document.getElementById('takip-url')?.value || '';
      try { await navigator.clipboard.writeText(v); toast('Bağlantı kopyalandı', 'ok'); }
      catch (_) { const i = document.getElementById('takip-url'); i?.select(); document.execCommand?.('copy'); toast('Bağlantı kopyalandı', 'ok'); }
      return;
    }
    if (t.closest('[data-takip-yenile]')) {
      if (!confirm('Eski bağlantı çalışmaz hale gelecek. Yeni bağlantı oluşturulsun mu?')) return;
      let arac = null;
      try { arac = JSON.parse(modalSheet.dataset.takipArac || 'null'); } catch (_) { /* yok */ }
      if (arac) modalTakip(arac, null, true);
    }
  });

  // ——— WhatsApp ile müşteriye mesaj ———

  const BRAND_ADI = 'M&A OTO TAMİR';
  let waCtx = null;

  function waSablonlar(c) {
    const ad = c.ad ? ' ' + c.ad : '';
    const pl = c.plaka ? formatPlaka(c.plaka) + ' plakalı aracınız' : 'aracınız';
    const imza = `\n\n${BRAND_ADI}`;
    return {
      teslim: { etiket: 'Teslim alındı', metin: `Merhaba${ad}, ${pl} servisimize teslim alındı. İşlemlere başlayınca sizi bilgilendireceğiz.${imza}` },
      islemde: { etiket: 'İşlem başladı', metin: `Merhaba${ad}, ${pl} için bakım/onarım işlemlerine başladık. Gelişmeleri size ileteceğiz.${imza}` },
      hazir: { etiket: 'Araç hazır', metin: `Merhaba${ad}, ${pl} hazır, teslim alabilirsiniz.${imza}` },
      odeme: { etiket: 'Ödeme hatırlatma', metin: `Merhaba${ad}, ${c.plaka ? formatPlaka(c.plaka) + ' plakalı araç için ' : ''}${money(c.kalan || 0)} ödeme bakiyeniz bulunmaktadır. Uygun olduğunuzda bilgi verirseniz seviniriz.${imza}`, kapali: !(c.kalan > 0.004) },
      bakim: { etiket: 'Bakım hatırlatma', gizli: !c.bakim, metin: waBakimMetin(c, ad, pl, imza) },
      ozel: { etiket: 'Serbest mesaj', metin: `Merhaba${ad}, ` },
    };
  }

  function waBakimMetin(c, ad, pl, imza) {
    const b = c.bakim || {};
    const ne = b.not ? String(b.not).toLocaleLowerCase('tr-TR') : 'periyodik bakım';
    const zaman = [
      b.tarih ? formatDate(b.tarih) + ' tarihinde' : '',
      b.km ? Number(b.km).toLocaleString('tr-TR') + " km'de" : '',
    ].filter(Boolean).join(' / ');
    return `Merhaba${ad}, ${pl} için ${ne} zamanı ${b.gecikmis ? 'geldi' : 'yaklaşıyor'}${zaman ? ' (' + zaman + ')' : ''}. Uygun olduğunuzda randevu için bize ulaşabilirsiniz.${imza}`;
  }

  /**
   * opts: { arac?, telefon, ad, plaka?, kalan?, sablon? }
   * arac verilirse müşteri takip bağlantısı da mesaja eklenebilir.
   */
  // ---------- Bakım hatırlatma ----------
  const nfKm = (n) => Number(n).toLocaleString('tr-TR');

  function bakimHesapla(tarih, km, sonrakiKm) {
    let gun = null;
    if (tarih) {
      const t = new Date(String(tarih).slice(0, 10) + 'T00:00:00');
      const b = new Date(); b.setHours(0, 0, 0, 0);
      gun = Math.round((t - b) / 86400000);
    }
    const kalanKm = (sonrakiKm != null && sonrakiKm !== '' && km != null && km !== '') ? Number(sonrakiKm) - Number(km) : null;
    let durum = 'planli';
    if ((gun !== null && gun < 0) || (kalanKm !== null && kalanKm <= 0)) durum = 'gecikmis';
    else if ((gun !== null && gun <= 30) || (kalanKm !== null && kalanKm <= 1000)) durum = 'yaklasiyor';
    return { gun, kalanKm, durum };
  }

  function bakimChip(durum) {
    if (durum === 'gecikmis') return '<span class="chip chip-danger">Gecikmiş</span>';
    if (durum === 'yaklasiyor') return '<span class="chip chip-warn">Yaklaşıyor</span>';
    return '<span class="chip chip-ok">Planlı</span>';
  }

  function bakimZamanMetni(r) {
    const p = [];
    if (r.tarih) {
      const g = r.gun;
      p.push(`${formatDate(r.tarih)} (${g === null ? '' : g < 0 ? `${-g} gün geçti` : g === 0 ? 'bugün' : `${g} gün kaldı`})`);
    }
    if (r.sonrakiKm) {
      p.push(`${nfKm(r.sonrakiKm)} km` + (r.kalanKm !== null && r.kalanKm !== undefined
        ? ` (${r.kalanKm <= 0 ? nfKm(-r.kalanKm) + ' km geçti' : nfKm(r.kalanKm) + ' km kaldı'})` : ''));
    }
    return p.join(' · ');
  }

  function bakimBoxHtml(arac) {
    const var_ = arac.sonraki_bakim_tarihi || arac.sonraki_bakim_km;
    const h = bakimHesapla(arac.sonraki_bakim_tarihi, arac.km, arac.sonraki_bakim_km);
    const bilgi = var_
      ? `<div class="bakim-title">${escapeHtml(arac.bakim_notu || 'Sonraki bakım')} ${bakimChip(h.durum)}</div>
         <div class="bakim-sub">${escapeHtml(bakimZamanMetni({ tarih: arac.sonraki_bakim_tarihi, gun: h.gun, sonrakiKm: arac.sonraki_bakim_km, kalanKm: h.kalanKm }))}</div>`
      : `<div class="bakim-title">Sonraki bakım</div><div class="bakim-sub">Planlanmadı</div>`;
    const hat = arac.hatirlatma_at ? `<div class="bakim-sub">Hatırlatıldı: ${escapeHtml(formatDate(arac.hatirlatma_at))}</div>` : '';
    return `
      <div class="bakim-box">
        <div class="bakim-ico">${ICONS.bakim}</div>
        <div class="bakim-meta">${bilgi}${arac.km ? `<div class="bakim-sub">Güncel km: ${nfKm(arac.km)}</div>` : ''}${hat}</div>
        <div class="bakim-actions">
          <button class="btn btn-ghost btn-sm" type="button" id="btn-bakim-plan">${var_ ? 'Düzenle' : 'Planla'}</button>
          ${var_ && arac.telefon ? '<button class="btn btn-wa btn-sm" type="button" id="btn-bakim-wa">Hatırlat</button>' : ''}
        </div>
      </div>`;
  }

  function bakimWa(r) {
    const h = bakimHesapla(r.sonraki_bakim_tarihi, r.km, r.sonraki_bakim_km);
    modalWhatsapp({
      telefon: r.telefon || '',
      ad: r.musteri_adi || '',
      plaka: r.plaka || '',
      sablon: 'bakim',
      hatirId: r.id,
      bakim: { tarih: r.sonraki_bakim_tarihi, km: r.sonraki_bakim_km, not: r.bakim_notu, gecikmis: h.durum === 'gecikmis' },
    });
  }

  function modalBakim(arac, { teslim = false } = {}) {
    const var_ = arac.sonraki_bakim_tarihi || arac.sonraki_bakim_km;
    const notlar = ['Yağ ve filtre bakımı', 'Periyodik bakım', 'Triger seti', 'Fren bakımı', 'Lastik / rot balans', 'Muayene', 'Akü kontrolü']
      .map((n) => `<option value="${escapeHtml(n)}"></option>`).join('');
    openModal(`
      <h2>${teslim ? 'Teslim edildi — sonraki bakımı planla' : 'Bakım planı'}</h2>
      <form id="form-bakim" class="stack" data-arac="${arac.id}">
        <div>${plateHtml(arac.plaka, 'sm')}</div>
        <div class="row">
          <div><label class="label">Güncel km</label><input class="field" id="bakim-km" name="km" type="number" inputmode="numeric" min="0" value="${arac.km ?? ''}" placeholder="Örn. 85000"></div>
          <div><label class="label">Sonraki bakım km</label><input class="field" id="bakim-skm" name="sonraki_bakim_km" type="number" inputmode="numeric" min="0" value="${arac.sonraki_bakim_km ?? ''}" placeholder="Örn. 95000"></div>
        </div>
        <div class="wa-chips">
          ${[5000, 10000, 15000].map((n) => `<button type="button" class="chip chip-btn" data-bakim-km="${n}">+${nfKm(n)} km</button>`).join('')}
        </div>
        <div><label class="label">Sonraki bakım tarihi</label><input class="field" id="bakim-tarih" name="sonraki_bakim_tarihi" type="date" value="${escapeHtml(arac.sonraki_bakim_tarihi || '')}"></div>
        <div class="wa-chips">
          ${[3, 6, 12].map((n) => `<button type="button" class="chip chip-btn" data-bakim-ay="${n}">${n} ay sonra</button>`).join('')}
        </div>
        <div><label class="label">Bakım türü / not</label><input class="field" name="bakim_notu" maxlength="120" list="bakim-notlar" value="${escapeHtml(arac.bakim_notu || '')}" placeholder="Opsiyonel"><datalist id="bakim-notlar">${notlar}</datalist></div>
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
        ${var_ ? '<button class="btn btn-ghost btn-block" type="button" data-bakim-temizle>Planı temizle</button>' : ''}
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>${teslim ? 'Şimdi değil' : 'İptal'}</button>
      </form>`);
  }

  function viewBakim(items, aralik) {
    const tabs = [['gecikmis', 'Gecikmiş'], ['hafta', '7 gün'], ['ay', '30 gün'], ['hepsi', 'Tümü']]
      .map(([k, l]) => `<button type="button" class="chip chip-btn${k === aralik ? ' active' : ''}" data-bakim-aralik="${k}">${l}</button>`).join('');
    const rows = items.map((r) => `
      <div class="list-item bakim-row">
        <button type="button" class="bakim-main" data-open-arac="${r.id}">
          <span class="bakim-main-top">${plateHtml(r.plaka, 'sm')} ${bakimChip(r.durum)}</span>
          <span class="sub">${escapeHtml([r.musteri_adi, r.bakim_notu].filter(Boolean).join(' · ') || r.marka_model || '')}</span>
          <span class="sub">${escapeHtml(bakimZamanMetni({ tarih: r.sonraki_bakim_tarihi, gun: r.gun, sonrakiKm: r.sonraki_bakim_km, kalanKm: r.kalan_km }))}</span>
          ${r.hatirlatma_at ? `<span class="sub" style="color:var(--ok)">✓ Hatırlatıldı ${escapeHtml(formatDate(r.hatirlatma_at))}</span>` : ''}
        </button>
        ${r.telefon ? `<button type="button" class="btn btn-wa btn-sm" data-bakim-wa="${r.id}">Hatırlat</button>` : '<span class="chip">Tel yok</span>'}
      </div>`).join('');
    const content = `
      <div class="page-head">
        <div>
          <h2>Bakım takvimi</h2>
          <p>Bakım zamanı gelen araçlar · tek dokunuşla WhatsApp hatırlatması</p>
        </div>
      </div>
      <div class="pill-tabs">${tabs}</div>
      <div class="list">${rows || '<div class="empty-state">Bu aralıkta bakım yok. Araç sayfasından "Bakım planı" ekleyin.</div>'}</div>`;
    return shell('Bakım takvimi', content, 'bakim');
  }

  document.addEventListener('click', async (ev) => {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t) return;
    const ay = t.closest('[data-bakim-ay]');
    if (ay) {
      const d = new Date();
      d.setMonth(d.getMonth() + Number(ay.getAttribute('data-bakim-ay')));
      const pad = (n) => String(n).padStart(2, '0');
      document.getElementById('bakim-tarih').value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      return;
    }
    const kmBtn = t.closest('[data-bakim-km]');
    if (kmBtn) {
      const km = Number(document.getElementById('bakim-km').value);
      if (!km) return toast('Önce güncel km girin', 'error');
      document.getElementById('bakim-skm').value = String(km + Number(kmBtn.getAttribute('data-bakim-km')));
      return;
    }
    if (t.closest('[data-bakim-temizle]')) {
      const form = document.getElementById('form-bakim');
      try {
        await api('/bakim.php?action=plan', { method: 'POST', body: { arac_id: Number(form.dataset.arac), km: document.getElementById('bakim-km').value } });
        closeModal();
        toast('Plan temizlendi', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); }
      return;
    }
    const aralik = t.closest('[data-bakim-aralik]');
    if (aralik) {
      navigate('bakim', { aralik: aralik.getAttribute('data-bakim-aralik') }, { replace: true });
      return;
    }
    const wa = t.closest('[data-bakim-wa]');
    if (wa) {
      const r = (state.bakimItems || []).find((x) => String(x.id) === wa.getAttribute('data-bakim-wa'));
      if (r) bakimWa(r);
      return;
    }
    if (t.closest('#btn-bakim-plan') && cacheArac) return modalBakim(cacheArac);
    if (t.closest('#btn-bakim-wa') && cacheArac) return bakimWa(cacheArac);
  });

  document.addEventListener('submit', async (ev) => {
    const form = ev.target;
    if (!(form instanceof HTMLFormElement) || form.id !== 'form-bakim') return;
    ev.preventDefault();
    const fd = new FormData(form);
    try {
      await api('/bakim.php?action=plan', {
        method: 'POST',
        body: {
          arac_id: Number(form.dataset.arac),
          km: fd.get('km'),
          sonraki_bakim_km: fd.get('sonraki_bakim_km'),
          sonraki_bakim_tarihi: fd.get('sonraki_bakim_tarihi'),
          bakim_notu: fd.get('bakim_notu'),
        },
      });
      closeModal();
      toast('Bakım planı kaydedildi', 'ok');
      render();
    } catch (e) { toast(e.message, 'error'); }
  });

  async function modalWhatsapp(opts) {
    const c = { ...opts };
    c.plaka = c.plaka || c.arac?.plaka || '';
    c.telefon = c.telefon || c.arac?.telefon || '';
    c.ad = c.ad || c.arac?.musteri_adi || '';
    let url = '';
    if (c.arac?.id) {
      try {
        const res = await api('/arac.php?action=takip', { method: 'POST', body: { arac_id: Number(c.arac.id), yenile: false } });
        url = takipUrl(res.token);
      } catch (_) { /* bağlantı olmadan da gönderilebilir */ }
    }
    const yerel = /^(localhost|127\.|\[::1\])/.test(window.location.hostname);
    waCtx = { c, url, sablonlar: waSablonlar(c) };
    const sab = waCtx.sablonlar;
    const secili = sab[c.sablon] && !sab[c.sablon].kapali ? c.sablon : 'ozel';
    const chips = Object.entries(sab).filter(([, v]) => !v.gizli).map(([k, v]) =>
      `<button type="button" class="chip chip-btn${k === secili ? ' active' : ''}" data-wa-tpl="${k}"${v.kapali ? ' disabled' : ''}>${escapeHtml(v.etiket)}</button>`
    ).join('');
    openModal(`
      <h2>WhatsApp ile mesaj gönder</h2>
      <div class="stack">
        <div>
          <label class="label">Telefon${c.ad ? ' — ' + escapeHtml(c.ad) : ''}</label>
          <input class="field" id="wa-tel" inputmode="tel" placeholder="05xx xxx xx xx" value="${escapeHtml(c.telefon)}">
        </div>
        <div class="wa-chips">${chips}</div>
        <div>
          <label class="label">Mesaj</label>
          <textarea class="field" id="wa-msg" rows="7"></textarea>
        </div>
        ${url ? `<label class="check-row"><input type="checkbox" id="wa-link"${secili === 'bakim' ? '' : ' checked'}> Araç takip bağlantısını mesaja ekle</label>` : ''}
        ${url && yerel ? '<p class="hint" style="color:var(--warn-ink,#b45309)">Uygulamayı "localhost" ile açtınız; takip bağlantısı müşteride açılmaz. Sunucunun dış adresiyle açıp gönderin.</p>' : ''}
        <button class="btn btn-wa btn-block" type="button" data-wa-send>WhatsApp'ta gönder</button>
        ${url ? '<button class="btn btn-ghost btn-block" type="button" data-wa-qr>Bağlantı / QR göster</button>' : ''}
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>Kapat</button>
      </div>`);
    document.getElementById('wa-msg').value = sab[secili].metin;
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t || !waCtx) return;
    const tpl = t.closest('[data-wa-tpl]');
    if (tpl && !tpl.disabled) {
      const k = tpl.getAttribute('data-wa-tpl');
      document.querySelectorAll('[data-wa-tpl]').forEach((b) => b.classList.toggle('active', b === tpl));
      const ta = document.getElementById('wa-msg');
      if (ta) { ta.value = waCtx.sablonlar[k].metin; ta.focus(); }
      const lk = document.getElementById('wa-link');
      if (lk) lk.checked = k !== 'bakim';
      return;
    }
    if (t.closest('[data-wa-send]')) {
      const num = waNumber(document.getElementById('wa-tel')?.value || '');
      if (!num) return toast('Geçerli bir telefon numarası girin (ör. 0532 123 45 67)', 'error');
      let text = (document.getElementById('wa-msg')?.value || '').trim();
      if (!text) return toast('Mesaj boş olamaz', 'error');
      if (waCtx.url && document.getElementById('wa-link')?.checked) {
        text += `\n\nAracınızın durumunu ve yapılan işlemleri buradan görebilirsiniz:\n${waCtx.url}`;
      }
      window.open(`https://wa.me/${num}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      if (waCtx.c.hatirId) {
        api('/bakim.php?action=hatirlatildi', { method: 'POST', body: { arac_id: Number(waCtx.c.hatirId) } })
          .then(() => { toast('Hatırlatma işaretlendi', 'ok'); })
          .catch(() => {});
        waCtx.c.hatirId = null;
      }
      return;
    }
    if (t.closest('[data-wa-qr]') && waCtx.c.arac) {
      modalTakip(waCtx.c.arac);
    }
  });

  // ——— Plaka okuma (OCR) ———

  const OCR_BASE = new URL('assets/vendor/tesseract/', document.baseURI).href;
  let ocrWorkerPromise = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('yüklenemedi: ' + src));
      document.head.appendChild(s);
    });
  }

  async function loadTesseract() {
    if (window.Tesseract) return window.Tesseract;
    try {
      await loadScript(OCR_BASE + 'tesseract.min.js');
    } catch (_) {
      await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
    }
    if (!window.Tesseract) throw new Error('OCR kütüphanesi yüklenemedi');
    return window.Tesseract;
  }

  function getOcrWorker() {
    if (!ocrWorkerPromise) {
      ocrWorkerPromise = (async () => {
        const T = await loadTesseract();
        let worker;
        try {
          worker = await T.createWorker('eng', 1, {
            workerPath: OCR_BASE + 'worker.min.js',
            corePath: OCR_BASE,
            langPath: OCR_BASE.replace(/\/$/, ''),
            gzip: true,
          });
        } catch (_) {
          worker = await T.createWorker('eng'); // yerel dosyalar yoksa CDN
        }
        await worker.setParameters({
          tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPRSTUVYZ0123456789',
          preserve_interword_spaces: '1',
          user_defined_dpi: '300',
        });
        return worker;
      })().catch((e) => { ocrWorkerPromise = null; throw e; });
    }
    return ocrWorkerPromise;
  }

  async function ocrLoadImage(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (_) { /* aşağıdaki yöntem */ }
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => reject(new Error('Görsel okunamadı'));
      img.src = url;
    });
  }

  /** Bölgeyi kırpar, büyütür, gri tonlar, kontrastı açar; isteğe bağlı eşikler (siyah-beyaz). */
  function ocrVariant(img, region, targetW, binarize) {
    const iw = img.width; const ih = img.height;
    const sx = Math.round(region.x * iw); const sy = Math.round(region.y * ih);
    const sw = Math.max(8, Math.round(region.w * iw)); const sh = Math.max(8, Math.round(region.h * ih));
    const scale = Math.min(3, Math.max(0.5, targetW / sw));
    const pad = 24;
    const w = Math.round(sw * scale); const h = Math.round(sh * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w + pad * 2;
    canvas.height = h + pad * 2;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, pad, pad, w, h);

    const data = ctx.getImageData(pad, pad, w, h);
    const px = data.data;
    const hist = new Uint32Array(256);
    for (let i = 0; i < px.length; i += 4) {
      const g = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
      px[i] = g;
      hist[g]++;
    }
    const total = w * h;
    let acc = 0; let lo = 0; let hi = 255;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.01) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= total * 0.01) { hi = v; break; } }
    const range = Math.max(1, hi - lo);
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) lut[v] = Math.max(0, Math.min(255, Math.round(((v - lo) * 255) / range)));

    const stretched = new Uint32Array(256);
    for (let i = 0; i < px.length; i += 4) { px[i] = lut[px[i]]; stretched[px[i]]++; }

    let thr = -1;
    if (binarize) {
      // Otsu eşiği
      let sum = 0;
      for (let v = 0; v < 256; v++) sum += v * stretched[v];
      let wB = 0; let sumB = 0; let best = 0;
      for (let v = 0; v < 256; v++) {
        wB += stretched[v];
        if (!wB) continue;
        const wF = total - wB;
        if (!wF) break;
        sumB += v * stretched[v];
        const mB = sumB / wB; const mF = (sum - sumB) / wF;
        const between = wB * wF * (mB - mF) * (mB - mF);
        if (between > best) { best = between; thr = v; }
      }
      let dark = 0;
      for (let v = 0; v <= thr; v++) dark += stretched[v];
      const invert = dark > total * 0.6; // zemin koyuysa tersle
      for (let i = 0; i < px.length; i += 4) {
        let o = px[i] > thr ? 255 : 0;
        if (invert) o = 255 - o;
        px[i] = o;
      }
    }
    for (let i = 0; i < px.length; i += 4) { px[i + 1] = px[i]; px[i + 2] = px[i]; px[i + 3] = 255; }
    ctx.putImageData(data, pad, pad);
    return canvas;
  }

  // Türkiye plaka kuralları
  const TR_L2D = { O: '0', Q: '0', D: '0', I: '1', L: '1', J: '1', Z: '2', S: '5', G: '6', B: '8', T: '7', A: '4' };
  const TR_D2L = { 0: 'O', 1: 'I', 2: 'Z', 4: 'A', 5: 'S', 6: 'G', 7: 'T', 8: 'B' };
  const TR_FORMATS = { 1: [4, 3], 2: [4, 3], 3: [3, 2] };

  /** Plaka kutusunda yazarken "34ABC123" → "34 ABC 123" biçimine getirir (sunucu boşlukları zaten temizler). */
  function plakaGrupla(el) {
    const ham = el.value.toUpperCase().replace(/\s+/g, '');
    const yeni = /^\d{2}[A-ZÇĞİÖŞÜ]{1,3}\d{2,4}$/.test(ham) ? formatPlaka(ham) : ham;
    if (yeni === el.value) return;
    const sonda = el.selectionStart === null || el.selectionStart >= el.value.length;
    el.value = yeni;
    if (sonda) el.setSelectionRange(yeni.length, yeni.length);
  }

  function formatPlaka(p) {
    return plateParts(p).join(' ');
  }

  /** Metindeki en olası plakaları (puanlı) çıkarır. */
  function ocrCandidates(text) {
    const out = new Map();
    const chunks = String(text || '').toUpperCase().split(/\n+/).map((l) => l.replace(/[^A-Z0-9]/g, '')).filter(Boolean);
    const all = chunks.join('');
    if (all && chunks.length > 1) chunks.push(all);
    for (const s of chunks) {
      for (let i = 0; i < s.length; i++) {
        for (const L of [1, 2, 3]) {
          for (const D of TR_FORMATS[L]) {
            const len = 2 + L + D;
            if (i + len > s.length) continue;
            const w = s.substr(i, len);
            let cost = 0; let ok = true; let plaka = '';
            for (let k = 0; k < len && ok; k++) {
              const c = w[k];
              const wantDigit = k < 2 || k >= 2 + L;
              if (wantDigit) {
                if (/\d/.test(c)) plaka += c;
                else if (TR_L2D[c]) { plaka += TR_L2D[c]; cost++; } else ok = false;
              } else if (/[A-Z]/.test(c)) {
                if ('QWX'.includes(c)) ok = false; else plaka += c;
              } else if (TR_D2L[c]) { plaka += TR_D2L[c]; cost++; } else ok = false;
            }
            if (!ok) continue;
            const il = Number(plaka.slice(0, 2));
            if (il < 1 || il > 81) continue;
            let score = 100 - cost * 14;
            if (D === TR_FORMATS[L][1]) score -= 3 * (L === 1 ? 3 : 0); // 1 harfte 3 hane nadir
            const next = s[i + len];
            const prev = s[i - 1];
            if (next && /\d/.test(next)) score -= 8; // sondaki rakam kesilmiş olabilir
            if (prev && /\d/.test(prev) && L !== 3) score -= 2;
            const prevScore = out.get(plaka);
            if (!prevScore || prevScore.score < score) out.set(plaka, { plaka, score, cost });
          }
        }
      }
    }
    return Array.from(out.values());
  }

  /** Görüntüden plakayı okur. { plaka, kesin } veya null. */
  async function ocrPlate(file, { frame = false } = {}) {
    const worker = await getOcrWorker();
    const img = await ocrLoadImage(file);

    const R = {
      full: { x: 0, y: 0, w: 1, h: 1 },
      band: { x: 0, y: 0.28, w: 1, h: 0.44 },
      mid: { x: 0.08, y: 0.18, w: 0.84, h: 0.64 },
      lower: { x: 0.05, y: 0.45, w: 0.9, h: 0.5 },
    };
    const plan = frame
      ? [[R.full, 1100, false, '7'], [R.full, 1100, true, '7'], [R.full, 1400, false, '6'], [R.full, 1400, true, '13']]
      : [[R.mid, 1600, false, '11'], [R.band, 1600, true, '7'], [R.full, 1800, false, '11'], [R.lower, 1600, true, '11'], [R.band, 1600, false, '6'], [R.full, 1800, true, '11']];

    const votes = new Map();
    let result = null;
    for (let n = 0; n < plan.length; n++) {
      const [region, w, bin, psm] = plan[n];
      toast(`Plaka okunuyor… (${n + 1}/${plan.length})`, '', 30000);
      const canvas = ocrVariant(img, region, w, bin);
      await worker.setParameters({ tessedit_pageseg_mode: psm });
      const { data } = await worker.recognize(canvas);
      const conf = Number(data.confidence) || 0;
      for (const c of ocrCandidates(data.text)) {
        const v = votes.get(c.plaka) || { plaka: c.plaka, best: 0, count: 0, cost: 9, conf: 0 };
        const s = c.score + conf * 0.15;
        v.best = Math.max(v.best, s);
        v.count += 1;
        v.cost = Math.min(v.cost, c.cost);
        v.conf = Math.max(v.conf, conf);
        votes.set(c.plaka, v);
      }
      const ranked = Array.from(votes.values()).map((v) => ({ ...v, total: v.best + (v.count - 1) * 10 })).sort((a, b) => b.total - a.total);
      result = ranked[0] || null;
      if (result && (result.count >= 2 || (result.cost === 0 && result.conf >= 60)) && result.total >= 100) break;
    }
    if (typeof img.close === 'function') img.close();
    if (!result) return null;
    // Otomatik sorgu yalnızca iki farklı okuma aynı sonucu verdiyse veya güven çok yüksekse
    return { plaka: result.plaka, kesin: result.cost === 0 && (result.count >= 2 || result.conf >= 85) };
  }

  async function runPlakaOcr(file, opts = {}) {
    toast('Plaka okunuyor…', '', 30000);
    let res;
    try {
      res = await ocrPlate(file, opts);
    } catch (e) {
      toast('Plaka okuma başlatılamadı: ' + (e.message || e), 'error');
      return;
    }
    if (!res) {
      toast('Plaka okunamadı. Plakayı yakından, düz ve aydınlık çekin ya da elle girin.', 'error', 4500);
      return;
    }
    const input = document.getElementById('plaka-input');
    if (input) input.value = res.plaka;
    if (res.kesin) {
      toast('Plaka okundu: ' + formatPlaka(res.plaka), 'ok');
      searchPlaka(res.plaka);
    } else {
      toast('Okunan plaka: ' + formatPlaka(res.plaka) + ' — kontrol edip Sorgula\'ya basın', 'ok', 4500);
    }
  }

  /**
   * Canlı plaka okuma: kamera açılır, fotoğraf çekilmez. Çerçevedeki görüntü
   * sürekli okunur; aynı plaka iki kez çıkınca kendiliğinden biter.
   * Plaka (string) döner; vazgeçilirse null; kamera açılamazsa reddeder.
   */
  function openPlateScanner() {
    return new Promise((resolve, reject) => {
      const el = document.createElement('div');
      el.className = 'cam cam-plate cam-live';
      el.innerHTML = `
        <video class="cam-video" playsinline muted autoplay></video>
        <div class="cam-frame"></div>
        <p class="cam-hint" id="scan-hint">Plakayı çerçevenin içine getirin — otomatik okunur</p>
        <div class="scan-live" id="scan-live">Kamera hazırlanıyor…</div>
        <div class="cam-bar">
          <button type="button" class="cam-btn" data-scan="close" aria-label="Vazgeç">✕</button>
          <span></span>
          <button type="button" class="cam-btn" data-scan="torch" aria-label="Flaş" hidden>Flaş</button>
        </div>`;
      document.body.appendChild(el);
      const video = el.querySelector('video');
      const live = el.querySelector('#scan-live');
      const hint = el.querySelector('#scan-hint');
      let stream = null;
      let finished = false;
      let torchOn = false;

      const stop = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; };
      const end = (val) => {
        if (finished) return;
        finished = true;
        document.removeEventListener('keydown', onKey, true);
        stop();
        el.remove();
        resolve(val);
      };
      const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); end(null); } };
      document.addEventListener('keydown', onKey, true);

      el.addEventListener('click', async (ev) => {
        const b = ev.target instanceof Element ? ev.target.closest('[data-scan]') : null;
        if (!b) return;
        if (b.getAttribute('data-scan') === 'close') return end(null);
        if (b.getAttribute('data-scan') === 'torch') {
          const track = stream && stream.getVideoTracks()[0];
          if (!track) return;
          torchOn = !torchOn;
          try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); } catch (_) { torchOn = false; }
          b.classList.toggle('on', torchOn);
        }
      });

      // Çerçevenin içini küçük bir tuvale alır (okuma hızlı olsun diye ~640px genişlik)
      const grab = () => {
        const vw = video.videoWidth; const vh = video.videoHeight;
        if (!vw || !vh) return null;
        const vr = video.getBoundingClientRect();
        const fr = el.querySelector('.cam-frame').getBoundingClientRect();
        const s = Math.max(vr.width / vw, vr.height / vh);
        const ox = (vw * s - vr.width) / 2; const oy = (vh * s - vr.height) / 2;
        const padX = fr.width * 0.03; const padY = fr.height * 0.1;
        const sx = Math.max(0, (fr.left - padX - vr.left + ox) / s);
        const sy = Math.max(0, (fr.top - padY - vr.top + oy) / s);
        const sw = Math.min(vw - sx, (fr.width + padX * 2) / s);
        const sh = Math.min(vh - sy, (fr.height + padY * 2) / s);
        const w = Math.min(640, Math.round(sw));
        const h = Math.max(8, Math.round(sh * (w / sw)));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
        return c;
      };

      const loop = async () => {
        let worker;
        try { worker = await getOcrWorker(); } catch (e) { finished = true; stop(); el.remove(); document.removeEventListener('keydown', onKey, true); return reject(e); }
        if (finished) return;
        live.textContent = 'Plakayı çerçeveye getirin…';
        const WIN = 6;
        const recent = []; // son okumalardaki plaka adayları
        const t0 = Date.now();
        let n = 0;
        await worker.setParameters({ tessedit_pageseg_mode: '7' });
        while (!finished) {
          const src = grab();
          if (!src) { await new Promise((r) => setTimeout(r, 120)); continue; }
          const canvas = ocrVariant(src, { x: 0, y: 0, w: 1, h: 1 }, 640, n % 2 === 1);
          n++;
          let data;
          try { ({ data } = await worker.recognize(canvas)); } catch (_) { continue; }
          if (finished) return;
          const conf = Number(data.confidence) || 0;
          const cands = ocrCandidates(data.text).sort((a, b) => b.score - a.score);
          const top = cands[0];
          recent.push(top ? { plaka: top.plaka, cost: top.cost, conf } : null);
          if (recent.length > WIN) recent.shift();
          if (top) live.textContent = formatPlaka(top.plaka);
          const tally = new Map();
          recent.forEach((r) => { if (r) tally.set(r.plaka, (tally.get(r.plaka) || 0) + 1); });
          const best = Array.from(tally.entries()).sort((a, b) => b[1] - a[1])[0];
          const strong = top && top.cost === 0 && conf >= 88;
          if ((best && best[1] >= 2) || strong) {
            const plaka = best && best[1] >= 2 ? best[0] : top.plaka;
            el.classList.add('found');
            live.textContent = '✓ ' + formatPlaka(plaka);
            if (navigator.vibrate) { try { navigator.vibrate(60); } catch (_) { /* yok */ } }
            await new Promise((r) => setTimeout(r, 350));
            return end(plaka);
          }
          if (Date.now() - t0 > 20000) hint.textContent = 'Okunamıyor — plakaya yaklaşın, ışığı artırın veya Flaş\'ı deneyin';
        }
      };

      navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      }).then(async (s) => {
        stream = s;
        video.srcObject = s;
        await video.play().catch(() => {});
        try {
          const caps = s.getVideoTracks()[0].getCapabilities?.() || {};
          if (caps.torch) el.querySelector('[data-scan="torch"]').hidden = false;
          // Sürekli odak (destekleyen cihazlarda)
          if (caps.focusMode && caps.focusMode.includes('continuous')) {
            await s.getVideoTracks()[0].applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
          }
        } catch (_) { /* isteğe bağlı özellikler */ }
        loop();
      }).catch((e) => {
        finished = true;
        document.removeEventListener('keydown', onKey, true);
        stop();
        el.remove();
        reject(e);
      });
    });
  }

  function modalOcr() {
    getOcrWorker().catch(() => {}); // okuma motorunu önceden hazırla
    const canLive = canLiveCamera();
    const httpsUrl = window.location.protocol === 'http:' ? 'https://' + window.location.host + window.location.pathname : '';
    openModal(`
      <h2>Plakayı oku</h2>
      <div class="stack">
        <p class="hint">${canLive
          ? 'Kamerayı plakaya tutun; fotoğraf çekmeden otomatik okunur.'
          : 'Canlı okuma için sayfanın HTTPS ile açılması gerekir. Şimdilik fotoğraf çekilerek okunur.'}</p>
        ${!canLive && httpsUrl ? `<p class="hint">Canlı okuma için telefonda şu adresi açın (sertifika uyarısında "devam et" deyin):<br><strong style="word-break:break-all">${escapeHtml(httpsUrl)}</strong></p>` : ''}
        <button class="btn btn-primary btn-block" type="button" data-ocr="camera">${ICON_CAMERA} ${canLive ? 'Canlı oku' : 'Kamerayı aç'}</button>
        <button class="btn btn-ghost btn-block" type="button" data-ocr="gallery">${ICON_IMAGE} Galeriden seç</button>
        <button class="btn btn-ghost btn-block" type="button" data-close-modal>İptal</button>
      </div>`);
  }

  document.addEventListener('click', async (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('[data-ocr]') : null;
    if (!b) return;
    const kind = b.getAttribute('data-ocr');
    closeModal();
    let file = null; let frame = false;
    if (kind === 'camera') {
      if (canLiveCamera()) {
        try {
          const plaka = await openPlateScanner();
          if (!plaka) return;
          const input = document.getElementById('plaka-input');
          if (input) input.value = plaka;
          toast('Plaka okundu: ' + formatPlaka(plaka), 'ok');
          searchPlaka(plaka);
          return;
        } catch (e) {
          toast(cameraErrorText(e), 'error');
          [file] = await pickFiles({ camera: true, multiple: false });
        }
      } else {
        [file] = await pickFiles({ camera: true, multiple: false });
      }
    } else {
      [file] = await pickFiles({ camera: false, multiple: false });
    }
    if (file) await runPlakaOcr(file, { frame });
  });

  // ——— Scan / data ———

  async function loadRecent() {
    const res = await api('/arac.php?action=recent&limit=20');
    state.recent = res.items || [];
  }

  async function loadPrices() {
    const res = await api('/fiyat.php?action=list&all=1');
    state.fiyatlar = res.items || [];
  }

  function openArac(id) {
    navigate('vehicle', { id });
  }

  async function searchPlaka(plaka) {
    plaka = String(plaka || '').trim();
    if (!plaka) return toast('Plaka girin', 'error');
    try {
      const res = await api('/arac.php?action=search&plaka=' + encodeURIComponent(plaka));
      if (res.found) navigate('vehicle', { id: res.arac.id });
      else modalNewArac(res.plaka);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function handleScanCode(raw) {
    const kod = String(raw || '').trim();
    if (!kod || state.scanBusy) return;
    state.scanBusy = true;
    try {
      const res = await api('/tara.php?kod=' + encodeURIComponent(kod));
      if (res.tur === 'etiket' && res.arac_id) {
        await stopScanner();
        navigate('vehicle', { id: res.arac_id });
        toast('Araç bulundu', 'ok');
      } else if (res.tur === 'fiyat' && res.item) {
        modalFiyatHit(res.item);
        toast('Ürün barkodu', 'ok');
      }
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setTimeout(() => { state.scanBusy = false; }, 1200);
    }
  }

  async function startScanner() {
    await stopScanner();
    if (!window.Html5Qrcode) return toast('Tarayıcı kütüphanesi yok', 'error');
    if (!document.getElementById('qr-reader')) return;

    const formats = window.Html5QrcodeSupportedFormats
      ? [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
        ]
      : undefined;

    const scanner = new Html5Qrcode('qr-reader', formats ? { formatsToSupport: formats } : undefined);
    state.scanner = scanner;
    try {
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 8, qrbox: { width: 260, height: 160 } },
        (decoded) => { handleScanCode(decoded); },
        () => {}
      );
    } catch (e) {
      toast('Kamera açılamadı', 'error');
    }
  }

  async function advanceIsemri(id, next) {
    try {
      if (next === 'teslim') {
        const d = await api('/isemri.php?action=get&id=' + Number(id));
        const kalan = d.ozet?.kalan ?? 0;
        if (kalan > 0.004 && !confirm(`Bu iş emrinde ${money(kalan)} ödenmemiş bakiye var. Yine de teslim edilsin mi?`)) { await render(); return false; }
      }
      await api('/isemri.php?action=update', { method: 'POST', body: { id: Number(id), durum: next } });
      toast('Durum: ' + (DURUM_LABEL[next] || next), 'ok');
      await render();
      if (next === 'hazir') {
        // Araç hazır: müşteriye haber vermek için paylaşım penceresini aç
        try {
          const d = await api('/isemri.php?action=get&id=' + Number(id));
          if (d.arac) modalWhatsapp({ arac: d.arac, sablon: 'hazir', kalan: d.ozet?.kalan || 0 });
        } catch (_) { /* bildirim penceresi isteğe bağlı */ }
      }
      if (next === 'teslim') {
        // Teslim sonrası: sonraki bakımı planlatıp hatırlatmayı otomatik besle
        try {
          const d = await api('/isemri.php?action=get&id=' + Number(id));
          if (d.arac?.id) {
            const a = await api('/arac.php?action=get&id=' + Number(d.arac.id));
            if (a.arac) modalBakim(a.arac, { teslim: true });
          }
        } catch (_) { /* plan isteğe bağlı */ }
      }
      return true;
    } catch (e) {
      toast(e.message, 'error');
      await render();
      return false;
    }
  }

  /** İş emri durumunu doğrudan seçtiren liste. Teslim edilmiş işi yalnızca yönetici geri açabilir. */
  function durumSelect(id, durum, cls = '') {
    const kilit = durum === 'teslim' && !isAdmin();
    const opts = Object.keys(DURUM_LABEL).map((k) =>
      `<option value="${k}"${k === durum ? ' selected' : ''}>${escapeHtml(DURUM_LABEL[k])}</option>`
    ).join('');
    return `<select class="field durum-select ${cls}" data-isemri-durum="${id}" data-current="${escapeHtml(durum)}" aria-label="İş emri durumu"${kilit ? ' disabled title="Teslim edilmiş işi yalnızca yönetici değiştirebilir"' : ''}>${opts}</select>`;
  }

  document.addEventListener('change', async (ev) => {
    const el = ev.target instanceof Element ? ev.target.closest('[data-isemri-durum]') : null;
    if (!el || el.value === el.getAttribute('data-current')) return;
    const id = el.getAttribute('data-isemri-durum');
    const yeni = el.value;
    el.disabled = true;
    await advanceIsemri(id, yeni);
  });

  let cacheArac = null;

  async function render() {
    if (!state.user) {
      app.innerHTML = viewLogin();
      bind();
      return;
    }

    // İlk giriş / sıfırlanmış şifre: şifre belirlenmeden başka veri çekilmez
    if (state.user.sifre_degistirmeli) {
      app.innerHTML = shell('Hesabım', '<div class="empty-state">Devam etmek için yeni şifrenizi belirleyin.</div>', 'account');
      bind();
      modalPassword(true);
      return;
    }

    if (['rapor', 'users', 'audit', 'ayarlar'].includes(state.route) && !isAdmin()) {
      state.route = 'home';
    }

    try {
      if (state.route === 'account') {
        app.innerHTML = viewAccount();
      } else if (state.route === 'ayarlar') {
        const res = await api('/ayarlar.php?action=get');
        state.ayarlar = res.ayarlar;
        let yedekler = [];
        try { yedekler = (await api('/yedek.php?action=durum')).items || []; } catch (_) { /* liste isteğe bağlı */ }
        app.innerHTML = viewAyarlar(res.ayarlar, yedekler);
      } else if (state.route === 'isemri') {
        const res = await api('/isemri.php?action=get&id=' + state.params.id);
        state.isemri = res;
        app.innerHTML = viewIsemri(res);
      } else if (state.route === 'musteriler') {
        const q = (state.params && state.params.q) || '';
        const res = await api('/musteri.php?action=list&limit=50&q=' + encodeURIComponent(q));
        app.innerHTML = viewMusteriler(res);
      } else if (state.route === 'musteri') {
        const res = await api('/musteri.php?action=get&id=' + state.params.id);
        state.musteri = res.musteri;
        app.innerHTML = viewMusteri(res);
      } else if (state.route === 'users') {
        const res = await api('/users.php?action=list');
        state.users = res.items || [];
        app.innerHTML = viewUsers(state.users);
      } else if (state.route === 'audit') {
        const p = state.params || {};
        const q = new URLSearchParams({ limit: '50', offset: String(p.offset || 0) });
        if (p.aksiyon) q.set('aksiyon', p.aksiyon);
        const res = await api('/audit.php?' + q.toString());
        app.innerHTML = viewAudit(res);
      } else if (state.route === 'bakim') {
        const aralik = (state.params && state.params.aralik) || 'ay';
        const res = await api('/bakim.php?action=list&aralik=' + aralik);
        state.bakimItems = res.items || [];
        app.innerHTML = viewBakim(state.bakimItems, aralik);
      } else if (state.route === 'home') {
        await loadHome();
        app.innerHTML = viewHome();
      } else if (state.route === 'vehicle') {
        const res = await api('/arac.php?action=get&id=' + state.params.id);
        cacheArac = res.arac;
        app.innerHTML = viewVehicle(res.arac);
      } else if (state.route === 'board') {
        const res = await api('/isemri.php?action=board');
        app.innerHTML = viewBoard(res.board || { bekliyor: [], islemde: [], hazir: [] });
      } else if (state.route === 'prices') {
        await loadPrices();
        app.innerHTML = viewPrices();
      } else if (state.route === 'rapor') {
        const res = await api('/rapor.php?action=ozet&gun=30');
        app.innerHTML = viewRapor(res);
      } else if (state.route === 'scan') {
        app.innerHTML = viewScan();
        bind();
        updateOfflineBanner();
        startScanner();
        return;
      } else if (state.route === 'garanti') {
        state.route = 'rapor';
        return render();
      } else {
        state.route = 'home';
        await loadHome();
        app.innerHTML = viewHome();
      }
    } catch (e) {
      app.innerHTML = shell('Hata', `<div class="empty-state">${escapeHtml(e.message)}</div>`, 'home');
    }
    bind();
    updateOfflineBanner();
  }

  function bind() {
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fd = new FormData(loginForm);
        try {
          const res = await api('/auth.php?action=login', {
            method: 'POST',
            body: { kullanici_adi: fd.get('kullanici_adi'), sifre: fd.get('sifre') },
          });
          state.user = res.user;
          state.csrf = res.csrf || '';
          state.route = 'home';
          toast('Hoş geldin', 'ok');
          flushQueue();
          render();
        } catch (e) {
          toast(e.message, 'error');
        }
      });
      return;
    }

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.getAttribute('data-nav'), {}, { top: true }));
    });
    document.querySelector('[data-back]')?.addEventListener('click', goBack);

    document.querySelectorAll('[data-open-isemri]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        navigate('isemri', { id: Number(el.getAttribute('data-open-isemri')) });
      });
    });
    document.querySelectorAll('[data-open-musteri]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        navigate('musteri', { id: Number(el.getAttribute('data-open-musteri')) });
      });
    });
    document.querySelectorAll('[data-add-kalem]').forEach((el) => {
      el.addEventListener('click', () => modalIslem(Number(el.getAttribute('data-arac')), null, Number(el.getAttribute('data-add-kalem'))));
    });
    document.querySelectorAll('[data-odeme-al]').forEach((el) => {
      el.addEventListener('click', () => modalOdeme(Number(el.getAttribute('data-odeme-al')), state.isemri?.ozet?.kalan ?? 0));
    });
    document.querySelectorAll('[data-indirim]').forEach((el) => {
      el.addEventListener('click', () => modalIndirim(Number(el.getAttribute('data-indirim')), state.isemri.ozet));
    });
    document.querySelectorAll('[data-iptal-odeme]').forEach((el) => {
      el.addEventListener('click', async () => {
        const neden = prompt('Ödeme iptal nedeni (zorunlu):');
        if (neden === null) return;
        if (!neden.trim()) return toast('İptal nedeni gerekli', 'error');
        try {
          await api('/odeme.php?action=cancel', { method: 'POST', body: { id: Number(el.getAttribute('data-iptal-odeme')), neden: neden.trim() } });
          toast('Ödeme iptal edildi', 'ok');
          render();
        } catch (e) { toast(e.message, 'error'); }
      });
    });

    document.getElementById('btn-new-musteri')?.addEventListener('click', () => modalMusteri());
    document.getElementById('btn-edit-musteri')?.addEventListener('click', () => modalMusteri(state.musteri));
    document.getElementById('btn-musteri-arac')?.addEventListener('click', () => modalNewArac('', state.musteri));
    const mq = document.getElementById('musteri-q');
    if (mq) {
      const go = () => navigate('musteriler', { q: mq.value.trim() }, { replace: true });
      mq.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      document.getElementById('btn-musteri-ara')?.addEventListener('click', go);
    }
    document.querySelectorAll('[data-logout]').forEach((btn) => {
      btn.addEventListener('click', doLogout);
    });

    document.getElementById('btn-change-pw')?.addEventListener('click', () => modalPassword(false));
    document.getElementById('btn-new-user')?.addEventListener('click', () => modalUser());
    document.querySelectorAll('[data-edit-user]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = Number(el.getAttribute('data-edit-user'));
        const item = state.users.find((u) => Number(u.id) === id);
        if (item) modalUser(item);
      });
    });
    document.getElementById('audit-filter')?.addEventListener('change', (ev) => {
      navigate('audit', { aksiyon: ev.target.value, offset: 0 });
    });
    document.querySelectorAll('[data-audit-page]').forEach((el) => {
      el.addEventListener('click', () => {
        navigate('audit', { aksiyon: state.params?.aksiyon || '', offset: Number(el.getAttribute('data-audit-page')) });
      });
    });
    document.querySelectorAll('[data-del-islem]').forEach((el) => {
      el.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (!confirm('Bu işlem kaydı silinsin mi? (Kayıt denetim geçmişinde saklanır)')) return;
        try {
          await api('/islem.php?action=delete', { method: 'POST', body: { id: Number(el.getAttribute('data-del-islem')) } });
          toast('İşlem silindi', 'ok');
          render();
        } catch (e) { toast(e.message, 'error'); }
      });
    });

    const plakaInput = document.getElementById('plaka-input');
    if (plakaInput) {
      plakaInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') searchPlaka(plakaInput.value);
      });
      document.getElementById('btn-search')?.addEventListener('click', () => searchPlaka(plakaInput.value));
      document.getElementById('btn-new-arac')?.addEventListener('click', () => modalNewArac(plakaInput.value));
      document.getElementById('btn-ocr')?.addEventListener('click', () => modalOcr());
    }

    document.querySelectorAll('[data-open-arac]').forEach((el) => {
      el.addEventListener('click', () => openArac(el.getAttribute('data-open-arac')));
    });


    document.getElementById('btn-open-isemri')?.addEventListener('click', async () => {
      try {
        await api('/isemri.php?action=create', { method: 'POST', body: { arac_id: cacheArac.id } });
        toast('İş emri açıldı', 'ok');
        render();
      } catch (e) {
        toast(e.message, 'error');
      }
    });

    document.getElementById('btn-add-islem')?.addEventListener('click', () => modalIslem(cacheArac.id));
    document.getElementById('btn-edit-arac')?.addEventListener('click', () => modalEditArac(cacheArac));
    document.getElementById('btn-etiket')?.addEventListener('click', () => modalEtiket(cacheArac));
    document.getElementById('btn-add-foto')?.addEventListener('click', () => modalFotoEkle(cacheArac.id));
    document.getElementById('btn-takip')?.addEventListener('click', () => modalTakip(cacheArac));
    document.getElementById('btn-wa')?.addEventListener('click', () => {
      const emir = cacheArac.isemri;
      const sablon = emir ? ({ bekliyor: 'teslim', islemde: 'islemde', hazir: 'hazir' }[emir.durum] || 'ozel') : 'ozel';
      modalWhatsapp({ arac: cacheArac, sablon, kalan: emir?.ozet?.kalan || 0 });
    });
    document.querySelectorAll('[data-wa-musteri]').forEach((el) => {
      el.addEventListener('click', () => modalWhatsapp({
        telefon: el.getAttribute('data-tel') || '',
        ad: el.getAttribute('data-ad') || '',
        kalan: Number(el.getAttribute('data-borc')) || 0,
        sablon: Number(el.getAttribute('data-borc')) > 0.004 ? 'odeme' : 'ozel',
      }));
    });

    document.getElementById('btn-new-fiyat')?.addEventListener('click', () => modalFiyat());
    document.querySelectorAll('[data-edit-fiyat]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = Number(el.getAttribute('data-edit-fiyat'));
        const item = state.fiyatlar.find((f) => Number(f.id) === id);
        if (item) modalFiyat(item);
      });
    });

    document.getElementById('btn-lookup-kod')?.addEventListener('click', () => {
      handleScanCode(document.getElementById('manual-kod').value);
    });
  }

  function resizeImageFile(file, max = 1280) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width > max || height > max) {
          const ratio = Math.min(max / width, max / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          if (!blob) return reject(new Error('Sıkıştırma başarısız'));
          resolve(new File([blob], 'foto.jpg', { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.82);
      };
      img.onerror = () => reject(new Error('Görsel okunamadı'));
      img.src = url;
    });
  }

  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t instanceof HTMLInputElement && t.classList.contains('plate-in')) {
      plakaGrupla(t);
    }
  });

  document.addEventListener('click', async (ev) => {
    const t = ev.target;
    if (!(t instanceof Element)) return;
    if (t.matches('[data-close-modal]') || t.classList.contains('modal-backdrop')) {
      closeModal();
      return;
    }
    if (t.id === 'btn-forced-logout') { doLogout(); return; }
    if (t.id === 'btn-reset-pw') {
      const id = Number(document.getElementById('form-user')?.dataset.id);
      const item = state.users.find((u) => Number(u.id) === id);
      if (item) modalResetPw(item);
      return;
    }
    if (t.id === 'btn-create-etiket') {
      const aracId = Number(document.getElementById('etiket-panel')?.dataset.arac);
      try {
        const res = await api('/etiket.php?action=create', { method: 'POST', body: { arac_id: aracId } });
        toast('Etiket oluşturuldu', 'ok');
        await render();
        await showCreatedEtiket(res.etiket);
      } catch (e) { toast(e.message, 'error'); }
      return;
    }
    if (t.id === 'btn-remove-etiket') {
      if (!confirm('Etiketi çıkarmak istiyor musunuz?')) return;
      try {
        await api('/etiket.php?action=remove', { method: 'POST', body: { etiket_id: Number(t.getAttribute('data-etiket')) } });
        toast('Etiket çıkarıldı', 'ok');
        closeModal();
        render();
      } catch (e) { toast(e.message, 'error'); }
      return;
    }
    if (t.id === 'btn-print-etiket') { printEtiket(); return; }
    if (t.id === 'btn-del-fiyat') {
      const form = document.getElementById('form-fiyat');
      try {
        await api('/fiyat.php?action=delete', { method: 'POST', body: { id: Number(form?.dataset.id) } });
        toast('Pasifleştirildi', 'ok');
        closeModal();
        render();
      } catch (e) { toast(e.message, 'error'); }
    }
  });

  document.addEventListener('submit', async (ev) => {
    const form = ev.target;
    if (!(form instanceof HTMLFormElement)) return;

    if (form.id === 'form-password') {
      ev.preventDefault();
      const fd = new FormData(form);
      if (fd.get('yeni_sifre') !== fd.get('yeni_sifre2')) {
        return toast('Yeni şifreler eşleşmiyor', 'error');
      }
      try {
        const res = await api('/auth.php?action=change_password', {
          method: 'POST',
          body: { eski_sifre: fd.get('eski_sifre'), yeni_sifre: fd.get('yeni_sifre') },
        });
        state.user = res.user;
        state.csrf = res.csrf || state.csrf;
        closeModal(true);
        toast('Şifre güncellendi', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); }
      return;
    }

    if (form.id === 'form-user') {
      ev.preventDefault();
      const fd = new FormData(form);
      const id = form.dataset.id;
      try {
        if (id) {
          const item = state.users.find((u) => Number(u.id) === Number(id));
          await api('/users.php?action=update', {
            method: 'POST',
            body: {
              id: Number(id),
              ad: fd.get('ad'),
              rol: form.querySelector('[name=rol]').disabled ? item.rol : fd.get('rol'),
              aktif: form.querySelector('[name=aktif]').disabled ? Number(item.aktif) : (form.querySelector('[name=aktif]').checked ? 1 : 0),
            },
          });
        } else {
          await api('/users.php?action=create', {
            method: 'POST',
            body: {
              kullanici_adi: fd.get('kullanici_adi'),
              ad: fd.get('ad'),
              rol: fd.get('rol'),
              sifre: fd.get('sifre'),
            },
          });
        }
        closeModal();
        toast('Kaydedildi', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); }
      return;
    }

    if (form.id === 'form-reset-pw') {
      ev.preventDefault();
      const fd = new FormData(form);
      try {
        await api('/users.php?action=reset_password', {
          method: 'POST',
          body: { id: Number(form.dataset.id), sifre: fd.get('sifre') },
        });
        closeModal();
        toast('Şifre sıfırlandı', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); }
      return;
    }

    if (form.id === 'form-new-arac') {
      ev.preventDefault();
      const fd = new FormData(form);
      try {
        const musteriId = await resolveMusteriId(form);
        const body = { plaka: fd.get('plaka'), marka_model: fd.get('marka_model') };
        if (musteriId) body.musteri_id = musteriId;
        const res = await api('/arac.php?action=create', { method: 'POST', body });
        closeModal();
        toast('Araç kaydedildi', 'ok');
        if (res.arac) navigate('vehicle', { id: res.arac.id });
        else render();
      } catch (e) { toast(e.message, 'error'); }
    }

    if (form.id === 'form-edit-arac') {
      ev.preventDefault();
      const fd = new FormData(form);
      try {
        const musteriId = await resolveMusteriId(form);
        await api('/arac.php?action=update', {
          method: 'POST',
          body: { id: Number(fd.get('id')), marka_model: fd.get('marka_model'), notlar: fd.get('notlar'), musteri_id: musteriId },
        });
        closeModal();
        toast('Güncellendi', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); }
    }

    if (form.id === 'form-musteri') {
      ev.preventDefault();
      const fd = new FormData(form);
      const id = form.dataset.id;
      const body = Object.fromEntries(fd.entries());
      try {
        if (id) {
          body.id = Number(id);
          await api('/musteri.php?action=update', { method: 'POST', body });
        } else {
          let res;
          try {
            res = await api('/musteri.php?action=create', { method: 'POST', body });
          } catch (e) {
            if (e.kod === 'telefon_var' && confirm(e.message + '. Yine de yeni müşteri olarak eklensin mi?')) {
              res = await api('/musteri.php?action=create', { method: 'POST', body: { ...body, force: true } });
            } else throw e;
          }
          closeModal();
          toast('Müşteri eklendi', 'ok');
          navigate('musteri', { id: res.musteri.id });
          return;
        }
        closeModal();
        toast('Kaydedildi', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); }
      return;
    }

    if (form.id === 'form-odeme') {
      ev.preventDefault();
      const fd = new FormData(form);
      const tutar = Number(fd.get('tutar'));
      const kalan = Number(form.dataset.kalan);
      if (tutar > kalan + 0.004 && !confirm(`Girilen tutar kalan tutardan (${money(Math.max(0, kalan))}) fazla. Yine de kaydedilsin mi?`)) return;
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        await api('/odeme.php?action=create', {
          method: 'POST',
          body: { is_emri_id: Number(form.dataset.emir), tutar, yontem: fd.get('yontem'), aciklama: fd.get('aciklama') },
        });
        closeModal();
        toast('Ödeme kaydedildi', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); btn.disabled = false; }
      return;
    }

    if (form.id === 'form-indirim') {
      ev.preventDefault();
      const fd = new FormData(form);
      try {
        await api('/isemri.php?action=indirim', {
          method: 'POST',
          body: { id: Number(form.dataset.emir), indirim: Number(fd.get('indirim')) },
        });
        closeModal();
        toast('İndirim uygulandı', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); }
      return;
    }

    if (form.id === 'form-ayarlar') {
      ev.preventDefault();
      const fd = new FormData(form);
      try {
        await api('/ayarlar.php?action=update', { method: 'POST', body: Object.fromEntries(fd.entries()) });
        toast('Ayarlar kaydedildi', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); }
      return;
    }

    if (form.id === 'form-islem') {
      ev.preventDefault();
      const fd = new FormData(form);
      const birim = fd.get('birim_fiyat_id');
      const body = {
        arac_id: Number(form.dataset.arac),
        tip: fd.get('tip'),
        aciklama: fd.get('aciklama'),
        miktar: Number(fd.get('miktar') || 1),
        garanti_gun: fd.get('garanti_gun') || null,
      };
      if (form.dataset.emir) body.is_emri_id = Number(form.dataset.emir);
      if (birim) body.birim_fiyat_id = Number(birim);
      else body.tutar = Number(fd.get('tutar') || 0);
      const submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await api('/islem.php?action=create', { method: 'POST', body });
        let fail = 0;
        const adet = fotoDraft.items.length;
        if (adet && res.islem?.id) fail = await fotoDraftUpload(body.arac_id, res.islem.id);
        else if (adet && res.queued) fail = adet;
        closeModal();
        if (fail) toast(`İşlem eklendi ama ${fail} fotoğraf yüklenemedi (bağlantıyı kontrol edip işleme tekrar ekleyin)`, 'error', 4500);
        else toast(adet ? `İşlem ve ${adet} fotoğraf eklendi` : 'İşlem eklendi', 'ok');
        render();
      } catch (e) {
        if (submitBtn) submitBtn.disabled = false;
        toast(e.message, 'error');
      }
    }

    if (form.id === 'form-foto-ekle') {
      ev.preventDefault();
      if (!fotoDraft.items.length) return toast('Önce kamera veya galeriden fotoğraf seçin', 'error');
      const submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      const fail = await fotoDraftUpload(Number(form.dataset.arac), form.dataset.islem ? Number(form.dataset.islem) : null);
      const adet = fotoDraft.items.length;
      closeModal();
      if (fail) toast(`${fail} fotoğraf yüklenemedi`, 'error', 4000);
      else toast(adet > 1 ? `${adet} fotoğraf eklendi` : 'Fotoğraf eklendi', 'ok');
      render();
    }

    if (form.id === 'form-fiyat') {
      ev.preventDefault();
      const fd = new FormData(form);
      const id = form.dataset.id;
      const body = {
        ad: fd.get('ad'),
        fiyat: Number(fd.get('fiyat')),
        birim: fd.get('birim'),
        barkod: fd.get('barkod'),
      };
      try {
        if (id) {
          body.id = Number(id);
          body.aktif = form.querySelector('[name=aktif]')?.checked ? 1 : 0;
          await api('/fiyat.php?action=update', { method: 'POST', body });
        } else {
          await api('/fiyat.php?action=create', { method: 'POST', body });
        }
        closeModal();
        toast('Kaydedildi', 'ok');
        render();
      } catch (e) { toast(e.message, 'error'); }
    }
  });

  window.addEventListener('online', () => {
    state.online = true;
    updateOfflineBanner();
    flushQueue();
  });
  window.addEventListener('offline', () => {
    state.online = false;
    updateOfflineBanner();
    toast('Çevrimdışı moda geçildi', 'error');
  });

  async function boot() {
    try {
      const res = await api('/auth.php?action=me');
      state.user = res.user;
      state.csrf = res.csrf || '';
    } catch (_) {
      state.user = null;
    }
    await render();
    flushQueue();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js?v=9').catch(() => {});
    }
  }

  boot();
})();
