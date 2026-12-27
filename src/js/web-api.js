'use strict';
/* Tarayıcı önizleme köprüsü — Electron dışında (Chrome/Safari) doğrudan açıldığında devreye girer */

(function (global) {
  if (global.api) return; // Electron preload zaten yüklüyse dokunma

  const KEY_AUTO = 'dp_web_autosave_v1';
  const KEY_YEDEK = 'dp_web_backup_v1';

  function indir(icerik, dosyaAdi, mime) {
    const blob = new Blob([icerik], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = dosyaAdi;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function dosyaSec(uzantilar) {
    return new Promise(resolve => {
      const inp = document.createElement('input');
      inp.type = 'file';
      if (uzantilar && uzantilar.length) inp.accept = uzantilar.map(u => '.' + u).join(',');
      inp.onchange = () => {
        const f = inp.files && inp.files[0];
        if (!f) return resolve({ ok: false, canceled: true });
        const fr = new FileReader();
        fr.onload = () => resolve({ ok: true, text: String(fr.result || ''), name: f.name });
        fr.onerror = () => resolve({ ok: false, error: 'Dosya okunamadı.' });
        fr.readAsText(f, 'utf-8');
      };
      inp.oncancel = () => resolve({ ok: false, canceled: true });
      inp.click();
    });
  }

  function yazdirPencere(html) {
    const w = global.open('', '_blank');
    if (!w) return { ok: false, error: 'Tarayıcı açılır pencereyi engelledi. İzin verip tekrar deneyin.' };
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 250);
    return { ok: true };
  }

  global.api = {
    on: () => () => {},
    shellOpen: () => {},
    shellShow: () => {},
    project: {
      autosave: async (data) => {
        try { localStorage.setItem(KEY_AUTO, JSON.stringify(data)); return { ok: true }; }
        catch (e) { return { ok: false, error: e.message }; }
      },
      loadAutosave: async () => {
        try {
          const raw = localStorage.getItem(KEY_AUTO);
          const parsed = raw ? JSON.parse(raw) : null;
          if (parsed && ((parsed.siniflar && parsed.siniflar.length) || (parsed.ogretmenler && parsed.ogretmenler.length))) {
            return { ok: true, data: parsed };
          }
          try {
            const resp = await fetch('ornek-28sube.json');
            if (resp && resp.ok) {
              const ornek = await resp.json();
              localStorage.setItem(KEY_AUTO, JSON.stringify(ornek));
              return { ok: true, data: ornek };
            }
          } catch (_) {}
          return { ok: true, data: parsed };
        } catch (e) { return { ok: false, data: null, error: e.message }; }
      },
      backup: async (data, not) => {
        try {
          const json = JSON.stringify(data);
          localStorage.setItem(KEY_YEDEK, json);
          const listKey = 'dp_web_backups_v1';
          const list = JSON.parse(localStorage.getItem(listKey) || '[]');
          const id = 'yedek-' + Date.now() + '.dpj';
          const label = (not && String(not).trim()) || ((data?.meta?.okulAdi || 'Proje') + ' · ' + (data?.meta?.donem || ''));
          list.unshift({ name: id, date: Date.now(), size: json.length, label, data: json });
          while (list.length > 10) list.pop();
          try { localStorage.setItem(listKey, JSON.stringify(list)); } catch (_) {}
          return { ok: true, name: id };
        } catch (e) { return { ok: false, error: e.message }; }
      },
      listBackups: async () => {
        try {
          const list = JSON.parse(localStorage.getItem('dp_web_backups_v1') || '[]');
          return { ok: true, list: list.map(x => ({ name: x.name, date: x.date, size: x.size, label: x.label })) };
        } catch (e) { return { ok: false, list: [], error: e.message }; }
      },
      loadBackup: async (name) => {
        try {
          const list = JSON.parse(localStorage.getItem('dp_web_backups_v1') || '[]');
          const item = list.find(x => x.name === name);
          if (!item) return { ok: false, error: 'Yedek bulunamadı.' };
          return { ok: true, data: JSON.parse(item.data) };
        } catch (e) { return { ok: false, error: e.message }; }
      },
      deleteBackup: async (name) => {
        try {
          const list = JSON.parse(localStorage.getItem('dp_web_backups_v1') || '[]').filter(x => x.name !== name);
          localStorage.setItem('dp_web_backups_v1', JSON.stringify(list));
          return { ok: true };
        } catch (e) { return { ok: false, error: e.message }; }
      },
      saveAs: async (data, ad) => {
        const isim = (ad || 'ders-programi').replace(/\.dpj$/i, '') + '.dpj';
        indir(JSON.stringify(data, null, 2), isim, 'application/json;charset=utf-8');
        return { ok: true, path: isim };
      },
      open: async (yedekten) => {
        if (yedekten) {
          const raw = localStorage.getItem(KEY_YEDEK);
          if (!raw) return { ok: false, error: 'Tarayıcıda kayıtlı yedek bulunamadı.' };
          try { return { ok: true, data: JSON.parse(raw) }; } catch (e) { return { ok: false, error: e.message }; }
        }
        const r = await dosyaSec(['dpj', 'json']);
        if (!r.ok) return r;
        try { return { ok: true, data: JSON.parse(r.text) }; }
        catch (e) { return { ok: false, error: 'Geçersiz proje dosyası: ' + e.message }; }
      },
    },
    file: {
      openText: async (_baslik, uzantilar) => dosyaSec(uzantilar || ['csv', 'txt', 'tsv']),
      saveText: async (text, ad, ext) => {
        const uz = ext || 'txt';
        const isim = (ad || 'cikti') + '.' + uz;
        indir(text, isim, uz === 'xls' ? 'application/vnd.ms-excel;charset=utf-8' : 'text/csv;charset=utf-8');
        return { ok: true, path: isim };
      },
    },
    pdf: {
      saveSingle: async (html) => yazdirPencere(html),
      saveMany: async (items) => yazdirPencere((items || []).map(x => x.html).join('')),
      toTemp: async () => ({ ok: false, error: 'Toplu geçici PDF yalnız masaüstü (Electron) sürümünde çalışır.' }),
      discard: async () => ({ ok: true }),
    },
    print: {
      html: async (html) => yazdirPencere(html),
    },
    wa: {
      status: async () => ({ loggedIn: false, open: false }),
      open: async () => ({ ok: false, error: 'WhatsApp gönderimi masaüstü (Electron) uygulamasında çalışır.' }),
      logout: async () => ({ ok: true }),
      cancel: () => {},
      phones: async (arr) => arr || [],
      send: async () => ({ ok: false, error: 'WhatsApp gönderimi masaüstü (Electron) uygulamasında çalışır.' }),
    },
  };
})(window);
