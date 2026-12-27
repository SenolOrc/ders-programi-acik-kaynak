'use strict';
/* Uygulama yönlendirme ve genel davranışlar */

(function (global) {
  const { el, bildir, onay } = UI;
  const V = global.Views;

  const BASLIKLAR = {
    formlar: 'Google Formlar', yayin: 'Kontrol ve Onay',
    ayarlar: 'Okul Ayarları',
    dersler: 'Dersler',
    derslikler: 'Derslikler',
    cizelgeler: 'Ders Çizelgeleri',
    siniflar: 'Sınıflar',
    ogretmenler: 'Öğretmenler ve İdareciler',
    ogrDagitim: 'Öğretmen Bazlı Dağıtım',
    dagitim: 'Sınıf Bazlı Ders Dağıtımı',
    istekler: 'Öğretmen İstekleri',
    olustur: 'Program Oluştur',
    oneri: 'Danışman / Öneriler',
    program: 'Program / Düzenle',
    vekalet: 'Günlük Vekâlet Çizelgesi',
    nobet: 'Nöbet Çizelgesi',
    cikti: 'PDF ve Yazdırma',
    whatsapp: 'WhatsApp Gönderim',
    yardim: 'Kullanım Kılavuzu',
  };

  let aktif = 'ayarlar';
  const ekranTemizleyiciler = [];
  function temizleEkle(fn) { if (typeof fn === 'function') ekranTemizleyiciler.push(fn); }
  function temizleCalistir() { while (ekranTemizleyiciler.length) { try { ekranTemizleyiciler.pop()(); } catch (e) { console.error(e); } } }

  function goster(ad) {
    if (!V[ad]) return;
    temizleCalistir();
    aktif = ad;
    document.querySelectorAll('#yan a').forEach(a => {
      const seciliMi = a.dataset.goster === ad;
      a.classList.toggle('aktif', seciliMi);
      a.setAttribute('aria-current', seciliMi ? 'page' : 'false');
    });
    document.getElementById('baslik').textContent = BASLIKLAR[ad] || '';
    const kap = UI.temizle(document.getElementById('icerik'));
    kap.scrollTop = 0;
    try { V[ad](kap); } catch (err) {
      console.error(err);
      kap.appendChild(el('div', { class: 'uyari hata' }, 'Ekran yüklenirken hata: ' + UI.esc(err.message)));
    }
    rozetleriGuncelle();
  }

  function rozetleriGuncelle() {
    const s = Store.get();
    const say = {
      dersler: s.dersler.length, derslikler: s.derslikler.length,
      cizelgeler: s.cizelgeler.length, siniflar: s.siniflar.length,
      ogretmenler: s.ogretmenler.length, dagitim: s.dagitim.length,
      nobet: Object.keys(s.nobet.atama || {}).length,
    };
    document.querySelectorAll('#yan a').forEach(a => {
      const k = a.dataset.goster;
      const eski = a.querySelector('.rozet');
      if (eski) eski.remove();
      if (say[k]) a.appendChild(el('span', { class: 'rozet', text: String(say[k]) }));
    });
    document.getElementById('markaAlt').textContent =
      (s.meta.okulAdi || 'İsimsiz okul') + ' · ' + s.meta.egitimYili;
    const dagitimSaat = s.dagitim.reduce((t, a) => t + (+a.haftalikSaat || 0), 0);
    document.getElementById('altBilgi').textContent =
      s.program ? (global.Yayin?.izin() ? 'Onaylı · ' : 'Taslak · ') + dagitimSaat + ' ders saati' : 'Program oluşturulmadı';
    const btnGeri = document.getElementById('btnGeriAl');
    const btnIleri = document.getElementById('btnYinele');
    if (btnGeri) btnGeri.disabled = !Store.geriAlabilirMi();
    if (btnIleri) btnIleri.disabled = !Store.yineleyebilirMi();
  }

  /* ---------------- Olay bağlama ---------------- */
  document.querySelectorAll('#yan a').forEach(a => {
    a.addEventListener('click', () => goster(a.dataset.goster));
    a.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goster(a.dataset.goster); } });
  });
  const geriAlCalistir = () => { if (!Store.geriAl()) return; goster(aktif); bildir('Son işlem geri alındı.', 'iyi', 2000); };
  const yineleCalistir = () => { if (!Store.yinele()) return; goster(aktif); bildir('İşlem yinelendi.', 'iyi', 2000); };
  document.getElementById('btnGeriAl').addEventListener('click', geriAlCalistir);
  document.getElementById('btnYinele').addEventListener('click', yineleCalistir);
  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.querySelector('.ortu')) return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); geriAlCalistir(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); yineleCalistir(); }
  });

  document.getElementById('btnKaydet').addEventListener('click', async () => {
    const r = await Store.kaydetFarkli();
    if (r.ok) bildir('Proje kaydedildi.', 'iyi');
    else if (!r.canceled) bildir(r.error || 'Kaydedilemedi', 'hata');
  });

  document.getElementById('btnAc').addEventListener('click', async () => {
    const r = await Store.ac();
    if (r.ok) { bildir('Proje açıldı.', 'iyi'); goster(aktif); }
    else if (!r.canceled) bildir(r.error || 'Açılamadı', 'hata');
  });

  document.getElementById('btnYedek').addEventListener('click', () => yedekGecmisiModal());
  const btnSifirla = document.getElementById('btnSifirla');
  if (btnSifirla) btnSifirla.addEventListener('click', () => sifirlaModal());

  function sifirlaModal() {
    const s = Store.get();
    let otoYedek = true;
    let mRef = null;
    const ozetMetin = (s.siniflar || []).length + ' şube · ' + (s.ogretmenler || []).length + ' öğretmen · ' +
      (s.dagitim || []).length + ' dağıtım' + (s.program ? ' · Program kurulu' : ' · Program yok');

    const yedekAl = async (etiket) => {
      if (!otoYedek || !window.api?.project?.backup) return true;
      const r = await window.api.project.backup(Store.get(), etiket);
      if (!r || !r.ok) {
        bildir((r && r.error) || 'Otomatik yedek alınamadığı için sıfırlama durduruldu.', 'hata', 6000);
        return false;
      }
      return true;
    };

    const programiTemizle = () => {
      UI.modal('⚠️ Kesinlikle emin misiniz?', el('div', { style: { fontSize: '13.5px', lineHeight: '1.6' }, html:
        'Yerleşmiş ders programı, kilitler, nöbet atamaları ve günlük vekâlet kayıtları silinecektir.<br>' +
        'Okul ayarları, dersler, sınıflar, öğretmenler ve ders dağıtımı <b>korunur</b>.' +
        (otoYedek ? '<br><br>Öncesinde Yedek Geçmişine otomatik yedek alınacaktır.' : '') }), [
        { text: 'Vazgeç' },
        {
          text: 'Evet, Kesinlikle Eminim — Temizle', sinif: 'kirmizi',
          onclick: async () => {
            if (!(await yedekAl('Program temizleme öncesi otomatik yedek'))) return;
            Store.guncelle(st => {
              st.program = null;
              st.kilitler = [];
              if (st.nobet) st.nobet.atama = {};
              (st.ogretmenler || []).forEach(o => { o.nobetGunu = null; o.nobetYeriId = null; });
              st.vekalet = [];
              delete st.yayin;
            });
            await Store.flush();
            if (mRef) mRef.kapat();
            bildir('Program, nöbet ve kilitler temizlendi.' + (otoYedek ? ' Önceki durum Yedek Geçmişine kaydedildi.' : ''), 'iyi', 5500);
            goster('olustur');
          },
        },
      ], '500px');
    };

    const herSeyiSifirla = () => {
      UI.modal('⚠️ Kesinlikle emin misiniz?', el('div', { style: { fontSize: '13.5px', lineHeight: '1.6' }, html:
        '<b>TÜM veriler tamamen silinecektir:</b> ' + UI.esc(ozetMetin) + '.<br>' +
        'Uygulama yeni boş bir okul projesi olarak sıfırlanacaktır.' +
        (otoYedek ? '<br><br>Sıfırlamadan hemen önce Yedek Geçmişine otomatik yedek alınacaktır.' : '<br><br>⚠️ Otomatik yedek kapalı — silinen veriler geri alınamaz!') }), [
        { text: 'Vazgeç' },
        {
          text: 'Evet, Kesinlikle Eminim — Her Şeyi Sıfırla', sinif: 'kirmizi',
          onclick: async () => {
            if (!(await yedekAl('Tam sıfırlama öncesi otomatik yedek'))) return;
            Store.set(Store.bosProje());
            await Store.flush();
            if (mRef) mRef.kapat();
            bildir('Tüm veriler sıfırlandı ve yeni boş proje açıldı.' + (otoYedek ? ' Eski proje Yedek Geçmişinden geri yüklenebilir.' : ''), 'iyi', 6000);
            goster('ayarlar');
          },
        },
      ], '520px');
    };

    const govde = el('div', {},
      el('div', { class: 'uyari dikkat' },
        el('b', {}, 'Mevcut proje: '), ozetMetin),
      el('div', { style: { marginBottom: '12px' } },
        UI.onayKutu('Sıfırlamadan önce Yedek Geçmişine otomatik yedek al (önerilir)', otoYedek, v => { otoYedek = v; })),
      el('div', { class: 'form-grid-2' },
        el('div', { style: { border: '1px solid var(--line)', borderRadius: '8px', padding: '12px', background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '8px' } },
          el('div', { style: { fontWeight: '700', fontSize: '13.5px' } }, '1) Sadece Programı Temizle'),
          el('div', { style: { fontSize: '12px', color: 'var(--muted)', flex: '1' } },
            'Yerleşmiş ders programı, kilitler, nöbet atamaları ve vekâletler silinir. Öğretmenler, sınıflar, dersler ve dağıtım korunur.'),
          el('button', { class: 'btn', onclick: programiTemizle }, '🧼 Programı ve Nöbeti Temizle')),
        el('div', { style: { border: '1px solid #fecaca', borderRadius: '8px', padding: '12px', background: '#fef2f2', display: 'flex', flexDirection: 'column', gap: '8px' } },
          el('div', { style: { fontWeight: '700', fontSize: '13.5px', color: '#991b1b' } }, '2) Her Şeyi Sıfırla (Yeni Boş Okul)'),
          el('div', { style: { fontSize: '12px', color: '#7f1d1d', flex: '1' } },
            'Tüm okul bilgileri, dersler, sınıflar, öğretmenler, dağıtım, nöbet ve program silinir. Tertemiz boş proje açılır.'),
          el('button', { class: 'btn kirmizi', onclick: herSeyiSifirla }, '🗑️ Her Şeyi Sıfırla'))),
      el('div', { class: 'ipucu', style: { marginTop: '10px' } },
        'İpucu: Bir daha kullanmak için üst çubuktaki "💾 Farklı Kaydet (.dpj)" ile projenizi bilgisayarınıza ayrı dosya olarak da kaydedebilirsiniz.'));

    mRef = UI.modal('🧹 Sıfırla / Yeni Boş Proje', govde, [{ text: 'Vazgeç' }], '720px');
  }

  async function yedekGecmisiModal() {
    const kaps = el('div');
    const notInp = UI.girdi('text', '', () => {}, { placeholder: 'Örn. 1. Dönem 2. Hafta Düzenlemesi', style: 'flex:1' });
    const listeKutu = el('div');

    const tarihFmt = (ms) => {
      const d = new Date(ms);
      const p = n => String(n).padStart(2, '0');
      return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    };

    const listeyiCiz = async () => {
      UI.temizle(listeKutu);
      if (!window.api?.project?.listBackups) {
        listeKutu.appendChild(el('div', { class: 'bos' }, 'Yedek listesi bu ortamda desteklenmiyor.'));
        return;
      }
      const r = await window.api.project.listBackups();
      const list = (r && r.list) || [];
      if (!list.length) {
        listeKutu.appendChild(el('div', { class: 'bos' }, 'Henüz alınmış yedek yok. Yukarıdan açıklama yazıp ilk yedeğinizi alabilirsiniz.'));
        return;
      }
      listeKutu.appendChild(el('div', { style: { maxHeight: '46vh', overflowY: 'auto' } },
        UI.tablo([
          { ad: 'Tarih', genislik: '135px' },
          'Açıklama / Yedek Adı',
          { ad: '', genislik: '185px', sinif: 'sag' },
        ], list.map(item => el('tr', {},
          el('td', { style: { fontSize: '12px', whiteSpace: 'nowrap' } }, tarihFmt(item.date)),
          el('td', {}, el('b', {}, item.label || item.name),
            el('div', { style: { fontSize: '11px', color: 'var(--muted)' } }, item.name)),
          el('td', { class: 'sag', style: { whiteSpace: 'nowrap' } },
            el('button', {
              class: 'btn kucuk ana',
              onclick: () => onay('<b>' + UI.esc(item.label || item.name) + '</b> yedeği geri yüklenecek. Önce mevcut durum otomatik yedeklenir. Devam edilsin mi?', async () => {
                await window.api.project.backup(Store.get(), 'Geri yükleme öncesi otomatik yedek');
                const lr = await window.api.project.loadBackup(item.name);
                if (!lr || !lr.ok) return bildir((lr && lr.error) || 'Yedek okunamadı.', 'hata');
                const ok = Store.projeOku(lr.data);
                if (!ok) return bildir('Yedek dosyası geçersiz.', 'hata');
                Store.set(ok);
                bildir('Yedek geri yüklendi: ' + (item.label || item.name), 'iyi', 4500);
                goster(aktif);
                listeyiCiz();
              }, 'Yedekten Geri Yükle'),
            }, '↩️ Geri Yükle'), ' ',
            el('button', {
              class: 'btn kirmizi kucuk',
              onclick: () => onay('<b>' + UI.esc(item.label || item.name) + '</b> yedeği silinsin mi?', async () => {
                await window.api.project.deleteBackup(item.name);
                bildir('Yedek silindi.', 'bilgi');
                listeyiCiz();
              }, 'Yedeği Sil'),
            }, 'Sil')))))));
    };

    const yeniAlBar = el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' } },
      notInp,
      el('button', {
        class: 'btn ana',
        onclick: async () => {
          const not = notInp.value.trim();
          const r = await window.api.project.backup(Store.get(), not || undefined);
          if (r && r.ok) {
            notInp.value = '';
            bildir('Yedek alındı' + (not ? ': ' + not : '.'), 'iyi');
            listeyiCiz();
          } else bildir((r && r.error) || 'Yedeklenemedi.', 'hata');
        },
      }, '💾 Yeni Yedek Al'));

    kaps.appendChild(el('div', { class: 'uyari bilgi' }, 'İstediğiniz aşamada açıklamalı yedek alıp (örn. "1. Dönem 2. Hafta") tek tıkla o ana geri dönebilirsiniz.'));
    kaps.appendChild(yeniAlBar);
    kaps.appendChild(listeKutu);
    listeyiCiz();
    UI.modal('🗄️ Yedek Geçmişi ve Anlık Yedekleme', kaps, [{ text: 'Kapat' }], '780px');
  }

  window.api.on('menu:restore', async () => {
    const r = await Store.ac(true);
    if (r.ok) { bildir('Yedek geri yüklendi.', 'iyi'); goster('ayarlar'); }
    else if (!r.canceled) bildir(r.error || 'Yedek açılamadı.', 'hata');
  });
  window.api.on('menu:reload', async () => {
    if ((await kapatmadanKaydet()).ok) window.location.reload();
  });
  window.api.on('menu:new', () => sifirlaModal());
  window.api.on('menu:open', () => document.getElementById('btnAc').click());
  window.api.on('menu:save', () => document.getElementById('btnKaydet').click());
  window.api.on('menu:help', () => goster('yardim'));

  Store.abone(rozetleriGuncelle);
  // Başarılı otomatik kayıtlarda, değişiklik varsa en çok on dakikada bir ayrı kopya.
  let sonYedek = 0, yedekSuruyor = false;
  async function donemselYedek() {
    if (yedekSuruyor || Date.now()-sonYedek < 600000) return;
    yedekSuruyor = true;
    try {
      const r = await Store.yedekle();
      if (!r.ok) throw Error(r.error || 'Yedekleme başarısız.');
      sonYedek = Date.now();
    } catch (e) {
      bildir('Otomatik yedek alınamadı. ' + e.message, 'hata', 7000);
    } finally { yedekSuruyor = false; }
  }
  Store.kayitAbone((metin, hata) => {
    const d = document.getElementById('kayitDurum');
    d.textContent = metin;
    d.style.color = hata ? 'var(--err)' : '';
    d.setAttribute('aria-live','polite');
    d.title = metin;
    if (!hata && metin.startsWith('Otomatik kaydedildi')) donemselYedek();
  });
  async function kapatmadanKaydet() {
    document.activeElement?.blur();
    const r = await Store.bekleyenKaydet();
    if (!r.ok) bildir(r.error || 'Kaydedilemedi.', 'hata');
    return r;
  }

  /* ---------------- Kullanım kılavuzu ---------------- */
  V.yardim = function (kap) {
    kap.appendChild(UI.kart('Kullanım Kılavuzu', el('div', { class: 'yardim', html: KILAVUZ })));
  };

  const KILAVUZ = `
<h3>1. Sıra ile ilerleyin</h3>
<p>Sol menü yukarıdan aşağıya doğru çalışma sırasını gösterir:
<b>Okul Ayarları → Dersler → Ders Çizelgeleri → Sınıflar → Öğretmenler → Ders Dağıtımı →
Program Oluştur → Nöbet → Kontrol ve Onay → Çıktı</b>.</p>

<h3>2. Okul Ayarları</h3>
<p>Ders süresi, teneffüs, günlük en az/en çok ders saati ve öğle arasının kaçıncı dersten sonra olduğunu buradan girersiniz.
<b>Öğle arası bilgisi çok önemlidir</b>: "sabahçı öğretmen öğleden sonraya sarkmasın" kuralı bu saate göre çalışır.
İkili öğretim seçerseniz sabah ve öğle grupları ayrı ayrı tanımlanır ve her sınıfı bir gruba atarsınız.</p>

<h3>3. Ders Çizelgeleri — her sınıf türü için bir kez</h3>
<p>Bir okulda her sınıfın ders listesi aynı değildir: 9. sınıf ile 11. sınıf, sözel ile eşit ağırlık,
hazırlık ile normal sınıf farklı dersler ve farklı saatler okur. Her tür için <b>bir çizelge</b> hazırlarsınız
— içine dersleri ve haftalık saatlerini yazarsınız — sonra o çizelgeyi ilgili şubelere uygularsınız.</p>
<p><b>Hızlı Kurulum</b> düğmesine sınıf türlerinizi virgülle yazarak
(<code>9. Sınıf, 10. Sayısal, 10. Sözel, 11. Eşit Ağırlık, Hazırlık</code>) hepsini tek seferde oluşturabilirsiniz.
Benzer bir çizelgeyi <b>Kopyala</b> ile çoğaltıp üzerinde birkaç dersi değiştirmek en hızlı yoldur.</p>
<p>Öğretmen ataması çizelgede yapılmaz. Böylece aynı çizelgeyi kullanan 9-A ve 9-B şubelerine
farklı öğretmenler girebilir.</p>

<h3>4. Sınıflar ve günlük ders saati</h3>
<p>Toplu Ekle ile <code>9,10,11,12</code> ve <code>A,B,C</code> yazarak tüm şubeleri tek seferde oluşturabilirsiniz.
Her sınıfın gün gün kaç saat okuyacağını tablodan değiştirebilirsiniz — meslek liselerinde sınıflar farklı olabilir.
Boş bırakırsanız haftalık toplam ders saatine göre otomatik dengelenir.
<b>Durum sütunu yeşil olmalıdır</b>; değilse ders saatleri ile gün planı uyuşmuyordur ve program oluşturulamaz.</p>

<h3>5. Öğretmenler ve istekler</h3>
<p>Google Formlar bölümünde tek veya birleşik istek seçin. Birleşik istekle öğretmen bir boş gün ve bir saat tercihi bildirebilir. Kesin kısıtlar korunur.</p>
<p>Her öğretmenin "Kısıtlar" düğmesinden:</p>
<ul>
<li><b>Okulda olmadığı günler</b> — başka okulda görevli olduğu günler. Kesinlikle kullanılmaz.</li>
<li><b>Boş gün isteği</b> — haftada bir gün tamamen boş. "Kesin" veya "tercih" seçebilirsiniz.</li>
<li><b>Sabah / öğleden sonra tercihi</b></li>
<li><b>Kapalı saatler</b> — ızgarada tıklayarak belirli gün-saatleri kapatabilirsiniz.</li>
<li><b>Öncelik (1-5)</b> — program sıkışırsa düşük öncelikli istekler önce feda edilir.</li>
</ul>
<p>İstekleri Google Form ile toplayıp CSV olarak da aktarabilirsiniz (Google Formlar).</p>

<h3>6. Ders Dağıtımı</h3>
<p>Çizelgeyi uyguladıysanız dersler ve saatler zaten yazılmıştır; burada yalnızca <b>öğretmenleri</b>
seçersiniz. <b>Branşa Göre Öğretmen Ata</b> düğmesi, ders adıyla öğretmen branşını eşleştirip yükü
en az olana vererek boşlukları doldurur; sonra tek tek düzeltebilirsiniz.
Bir sınıfın dağıtımını diğer şubelere kopyalayabilirsiniz. <b>Dağılım</b> sütunu dersin haftaya nasıl bölüneceğini gösterir:
2 saatlik ders bölünmez, 4 saat 2+2, 5 saat 2+2+1 olur. İsterseniz "Özel Bölünme" sütununa <code>2,1,1</code> gibi kendi dağılımınızı yazabilirsiniz.</p>

<h3>7. Program Oluşturma</h3>
<p><b>Büyük okullarda süreyi küçültmeyin.</b> Hesaplama Ayarları'ndaki <b>Azami toplam süre</b>,
<b>deneme sayısı</b> ve <b>kurma süresi</b> okulunuzun büyüklüğüne göre otomatik hesaplanır
(40 şubelik bir okulda yaklaşık 5-6 dakika). Bu süre dolarsa uygulama "en az kaç istekten
feragat edilmeli" sorusunu sonuna kadar araştıramaz ve <b>gereğinden çok istek feda edilmiş
görünür</b>. Böyle bir durumda raporun başına bir uyarı yazılır; süreyi artırıp yeniden
çalıştırdığınızda sonuç değişebilir. Alanları elle değiştirdiyseniz boşaltarak
otomatik değere dönebilirsiniz.</p>
<p>Program şu kuralları <b>asla</b> çiğnemez:</p>
<ul>
<li>Öğretmen aynı saatte iki sınıfta olamaz</li>
<li>Sınıf aynı saatte iki ders alamaz</li>
<li>Özel derslikte çakışma olmaz</li>
<li>Öğretmenin kapalı gün/saatleri kullanılmaz</li>
<li>Sınıfın günü boşluksuz doldurulur</li>
<li>Aynı ders art arda en çok iki saat sürer.</li>
</ul>
<p>Şu kurallar ise <b>puanlanır</b> ve en iyi sonuç aranır: öğretmenin gün içinde boşluğu olmaması (nöbet gününde serbest),
sabahçının öğleden sonraya sarkmaması, boş gün isteği, zaman tercihi.</p>
<p>Tüm istekler aynı anda karşılanamazsa program, en düşük öncelikli istekten başlayarak feragat eder ve
<b>hangi istekten neden vazgeçildiğini, karşılığında hangi kolaylığın sağlanabileceğini</b> raporda gösterir.</p>

<h3>8. Elle Düzenleme ve Kilit</h3>
<p>Program / Düzenle sayfasında sınıf görünümünde dersleri <b>sürükleyip bırakarak</b> yer değiştirebilirsiniz.
Kesin kural ihlali işlemi durdurur. Dağıtım öncesinde Kontrol ve Onay ekranını kullanın.</p>
<p>Bir hücreye <b>çift tıklayarak kilitleyebilirsiniz</b>. Kilit artık yalnızca sürüklemeyi değil,
<b>programı yeniden kurmayı da</b> engeller: programı baştan oluştursanız bile kilitli hücreler
olduğu gibi kalır, algoritma geri kalanı bunların etrafına yerleştirir. Böylece elinizle
düzelttiğiniz bir şubeyi ya da bir günü kaybetmeden yeniden deneme yapabilirsiniz.
Bir sınıfın tamamını veya tek bir günü kilitleyip "yeniden oluştur" demek en çok kullanılan yöntemdir.</p>

<h3>8b. Seçmeli Ders Havuzları</h3>
<p>Birkaç şubenin <b>aynı saatte</b> seçmeli derse girmesi gerekiyorsa artık elle kilitlemeye gerek yok.
Sınıf Bazlı Dağıtım sayfasındaki <b>Seçmeli Havuz</b> sütunundan ilgili derslere aynı havuz adını verin
(örn. "9. Sınıf Seçmeli"). Program o dersleri mutlaka aynı gün ve aynı saate koyar; öğrenciler
şubeler arasında geçebilir.</p>
<p>Üç şart vardır: havuzdaki bütün derslerin <b>haftalık saati eşit</b> olmalı, <b>aynı sınıftan iki ders</b>
aynı havuza konmamalı ve her derse <b>farklı bir öğretmen</b> atanmalıdır. Sayfanın altındaki
"Seçmeli Ders Havuzları" tablosu bu üç şartı sürekli denetler ve sorunu size yazar.</p>

<h3>8c. Ders Bazlı Saat Sınırı</h3>
<p><b>Dikkat — saat sınırı derslik kapasitesini de daraltır.</b> Beden Eğitimi'ne "En Erken 3"
yazarsanız ders günün yalnızca 6 saatine konulabilir; iki spor salonunuz varsa haftada
2 × 5 × 6 = 60 saat yer kalır, 40 şubenin 80 saatlik beden dersi sığmaz. Uygulama bunu
program kurmadan önce hesaplar ve kaç saatin açıkta kalacağını söyler.</p>
<p>Dersler sayfasındaki <b>En Erken</b> ve <b>En Geç</b> sütunları bir dersin günün hangi saat aralığına
konulabileceğini belirler. Beden Eğitimi için "En Erken 3" yazarsanız ders ilk iki saate hiç konmaz;
Matematik için "En Geç 5" yazarsanız 5. saatten sonraya düşmez. Boş bırakırsanız sınır yoktur.
Çok fazla dersi sınırlarsanız program sıkışır — Danışman ekranı bunu size bildirir.</p>

<h3>9. Nöbet — ve nöbetten sonra programı bir kez daha kurun</h3>
<p><b>Sıralama önemlidir.</b> Uygulamanın en sıkı kuralı, nöbet hariç öğretmenin dersleri
arasında boşluk olmamasıdır. Nöbet gününde boşluğa izin verilir, çünkü öğretmen zaten okuldadır.
Ama programı ilk kurduğunuzda nöbet günleri henüz belli değildir; bu yüzden en iyi sonuç için
<b>program → nöbet ata → programı yeniden oluştur</b> sırasını izleyin. İkinci kurulumda program
kaçınılmaz boşlukları nöbet günlerine toplar, diğer günler boşluksuz kalır.
Elle düzelttiğiniz dersler varsa yeniden kurmadan önce o hücreleri çift tıklayıp kilitleyin.</p>
<p>Nöbet yerlerini girin, ardından her öğretmen için gün belirleme kuralını seçin:
en az dersi olan gün, en çok dersi olan gün, boşluğu olan gün, elle seçim veya adil otomatik dağıtım.
Nöbet tutamayacak öğretmenleri işaretleyin. Nöbet günlerinde öğretmenin programında boşluk olmasına izin verilir.</p>

<h3>9b. Günlük Vekâlet</h3>
<p>Bir öğretmen rapor aldığında ya da göreve gittiğinde <b>Günlük Vekâlet</b> sayfasını açın,
tarihi seçin ve okulda olmayan öğretmenleri işaretleyin. Uygulama o gün boşalan bütün dersleri
saat saat listeler ve her ders için <b>o saatte gerçekten müsait olan</b> öğretmenleri sıralar.</p>
<p>Sıralama şu mantıkla yapılır: önce dersin branşına uyan öğretmenler (★ işaretli), sonra
<b>o gün zaten okulda olanlar</b> (fazladan kimseyi okula çağırmamak için), sonra o gün en az
vekâlet almış ve en az dersi olan öğretmen. <b>Boşları Otomatik Doldur</b> düğmesi en sıkışık
dersten başlayarak hepsini bu sıraya göre doldurur; bir öğretmene aynı saatte iki görev vermez.</p>
<p>Çizelgeyi imza sütunlu olarak yazdırabilirsiniz. Geçmiş günlerin kayıtları saklanır,
istediğiniz zaman açıp yeniden yazdırabilirsiniz.</p>

<h3>10. Çıktılar</h3>
<p>PDF ve Yazdırma sayfasından: her öğretmen ayrı dosya, hepsi tek PDF (toplu yazdırma için),
sınıf programları, nöbet çizelgesi ve gün bazlı toplu görünüm alınabilir.</p>

<h3>10b. Ek Ders Puantajı</h3>
<p>PDF ve Yazdırma sayfasının altındaki <b>Ek Ders Puantajı</b> kartı, dağıtımdaki ders saatlerinden
her öğretmenin ek ders saatini hesaplar: <b>ek ders = haftalık ders − maaş karşılığı ders saati</b>.
Maaş karşılığı her öğretmenin kartından ayrı girilir (girilmemişse 15 kabul edilir).
Nöbet karşılığı ve hazırlık-planlama ek dersi kartın üstündeki alanlardan ayarlanır.</p>
<p>Çizelgeyi PDF olarak alabilir, yazıcıya gönderebilir, ekranda önizleyebilir veya
<b>CSV olarak kaydedip Excel'de</b> açabilirsiniz. Fiilî ödeme ayın gün sayısına ve izin/rapor
durumlarına göre değişeceği için bu çizelge planlama amaçlıdır.</p>

<h3>10c. İmza / Onay Bloğu</h3>
<p>Okul Ayarları sayfasındaki <b>Çıktı İmza / Onay Bloğu</b> kartından unvan ve isimleri girin
(örn. Müdür Yardımcısı, Okul Müdürü). Bu blok öğretmen programı, sınıf programı, nöbet çizelgesi,
vekâlet çizelgesi ve puantaj sayfalarının altına otomatik eklenir. İstediğiniz kadar imza alanı
ekleyebilir, tek anahtarla hepsini kapatabilirsiniz.</p>

<h3>11. WhatsApp Gönderim</h3>
<p>WhatsApp Web'i açıp QR kodu bir kez okutun. Mesaj şablonunu düzenleyin, alıcıları seçin ve gönderin.
Her öğretmene kendi programı PDF olarak gider. Gönderim aralığını 6-10 saniyeden az yapmayın.</p>

<h3>Veri Güvenliği</h3>
<p>Yerel kayıt durumunu kontrol edin. Değişiklikler kaydedildiğinde uygulama en çok on dakikada bir yedek alır. Son 40 yedek saklanır. Geri alma sınırı 30 işlemdir. Dosya menüsünden yedekleri geri yükleyebilirsiniz. Google Formlar ve WhatsApp kullandığınızda veriler ilgili hizmetlere aktarılır.
Dosya → Projeyi Kaydet ile ayrı bir dosyaya (.dpj) yedekleyebilir, başka bilgisayara taşıyabilirsiniz.</p>
`;

  /* ---------------- Başlangıç ---------------- */
  (async function baslat() {
    await Store.otoYukle();
    goster('ayarlar');
    rozetleriGuncelle();
  })();

  global.App = { kapatmadanKaydet, goster, temizleEkle, temizleCalistir, yedekGecmisiModal, sifirlaModal };

})(window);
