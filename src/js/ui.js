'use strict';
/* Ortak arayüz yardımcıları */

(function (global) {

  function el(tag, attrs, ...cocuklar) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
        else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (k === 'data' && typeof v === 'object') { for (const d in v) e.dataset[d] = v[d]; }
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    cocuklar.flat(3).forEach(c => {
      if (c == null || c === false) return;
      e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
    });
    return e;
  }

  const $ = (sel, kok) => (kok || document).querySelector(sel);
  const $$ = (sel, kok) => Array.from((kok || document).querySelectorAll(sel));

  function temizle(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

  function bildirimKabiAl() {
    let kap = document.getElementById('bildirimKap');
    if (!kap) {
      kap = el('div', { id: 'bildirimKap', class: 'bildirim-kap', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(kap);
    }
    return kap;
  }

  function bildir(mesaj, tip, sure) {
    const kap = bildirimKabiAl();
    const b = el('div', { class: 'bildirim ' + (tip || ''), text: mesaj });
    kap.appendChild(b);
    const ms = sure || 3200;
    setTimeout(() => { b.style.opacity = '0'; b.style.transition = 'opacity .3s'; }, Math.max(200, ms - 300));
    setTimeout(() => b.remove(), ms);
  }

  function modal(baslik, govdeNode, butonlar, genislik) {
    const oncekiOdak = document.activeElement;
    const ortu = el('div', { class: 'ortu' });
    const m = el('div', {
      class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': baslik || 'Pencere',
      style: genislik ? { maxWidth: genislik } : null,
    });

    let kapandi = false;
    const kapat = () => {
      if (kapandi) return;
      kapandi = true;
      document.removeEventListener('keydown', tusDinle);
      ortu.remove();
      if (oncekiOdak && typeof oncekiOdak.focus === 'function' && document.contains(oncekiOdak)) {
        oncekiOdak.focus();
      }
    };

    const tusDinle = (e) => {
      if (e.key === 'Escape') {
        const tumOrtuler = document.querySelectorAll('.ortu');
        if (tumOrtuler[tumOrtuler.length - 1] === ortu) {
          e.preventDefault();
          kapat();
        }
      }
    };
    document.addEventListener('keydown', tusDinle);

    m.appendChild(el('header', {}, baslik, el('button', { class: 'kapat', onclick: kapat, title: 'Kapat (Esc)', 'aria-label': 'Kapat' }, '✕')));
    m.appendChild(el('div', { class: 'govde' }, govdeNode));
    const f = el('footer');
    (butonlar || [{ text: 'Kapat' }]).forEach(b => {
      f.appendChild(el('button', {
        class: 'btn ' + (b.sinif || ''),
        onclick: () => {
          const sonuc = b.onclick ? b.onclick(kapat) : undefined;
          if (sonuc !== false && b.kapat !== false) kapat();
        },
      }, b.text));
    });
    m.appendChild(f);
    ortu.appendChild(m);
    ortu.addEventListener('mousedown', e => { if (e.target === ortu) kapat(); });
    document.body.appendChild(ortu);
    return { kapat, kok: m };
  }

  function onay(mesaj, onEvet, baslik) {
    modal(baslik || 'Onay', el('div', { style: { fontSize: '13.5px', lineHeight: '1.6' }, html: mesaj }), [
      { text: 'Vazgeç' },
      { text: 'Evet', sinif: 'ana', onclick: () => { onEvet(); } },
    ], '460px');
  }

  function metinSor(baslik, etiket, varsayilan, onTamam, cokSatir) {
    const inp = cokSatir ? el('textarea', { rows: 8 }) : el('input', { type: 'text' });
    inp.value = varsayilan || '';
    const g = el('div', {}, el('div', { class: 'alan' }, el('label', { text: etiket }), inp));
    const m = modal(baslik, g, [
      { text: 'Vazgeç' },
      { text: 'Tamam', sinif: 'ana', onclick: () => onTamam(inp.value) },
    ], '560px');
    if (!cokSatir) {
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onTamam(inp.value);
          m.kapat();
        }
      });
    }
    setTimeout(() => inp.focus(), 60);
  }

  function alan(etiket, girdi, ipucu, sinif) {
    return el('div', { class: 'alan ' + (sinif || '') },
      etiket ? el('label', { text: etiket }) : null,
      girdi,
      ipucu ? el('div', { class: 'ipucu', text: ipucu }) : null);
  }

  function girdi(tip, deger, onDegisim, ekstra) {
    const e = el('input', Object.assign({ type: tip }, ekstra || {}));
    e.value = deger == null ? '' : deger;
    let son=e.value;
    e.addEventListener('change', () => {
      let v=e.value;
      if (tip==='number') {
        const {min=0,max=9999,step=1}=ekstra||{};
        v=v===''?null:Number(v);
        if ((v!==null && (!Number.isFinite(v)||v<min||v>max||
             (step===1 && !Number.isInteger(v)))) || e.validity?.badInput) {
          e.value=son;
          bildir('Değer '+min+' ile '+max+' arasında olmalı.'+(step===1?' Tam sayı girin.':''),'hata');
          return;
        }
      }
      if(tip==='time'&&!v){e.value=son;bildir('Başlangıç saati boş kalamaz.','hata');return;}
      if (onDegisim(v)===false) e.value=son; else son=e.value;
    });
    return e;
  }

  function secim(secenekler, deger, onDegisim, ekstra) {
    const s = el('select', ekstra || {});
    secenekler.forEach(o => {
      const opt = el('option', { value: o.deger }, o.ad);
      s.appendChild(opt);
    });
    s.value = deger == null ? '' : String(deger);
    s.addEventListener('change', () => onDegisim(s.value));
    return s;
  }

  function onayKutu(etiket, deger, onDegisim) {
    const c = el('input', { type: 'checkbox' });
    c.checked = !!deger;
    c.addEventListener('change', () => onDegisim(c.checked));
    return el('label', { class: 'onay' }, c, etiket);
  }

  function kart(baslik, govde, sagButonlar, sikisik) {
    const h = el('h2', {}, baslik);
    if (sagButonlar && sagButonlar.length) h.appendChild(el('div', { class: 'sag' }, sagButonlar));
    return el('div', { class: 'kart' }, baslik ? h : null,
      el('div', { class: 'govde' + (sikisik ? ' sikisik' : '') }, govde));
  }

  function tablo(basliklar, satirlar) {
    const t = el('table', { class: 'tbl' });
    const thead = el('thead', {}, el('tr', {}, basliklar.map(b =>
      typeof b === 'string' ? el('th', {}, b) : el('th', { class: b.sinif, style: b.genislik ? { width: b.genislik } : null }, b.ad))));
    t.appendChild(thead);
    t.appendChild(el('tbody', {}, satirlar));
    return el('div', { class: 'tablo-sar' }, t);
  }

  function bosDurum(mesaj) { return el('div', { class: 'bos', text: mesaj }); }

  function yonlendirUyari(htmlMesaj, butonMetni, hedefEkran) {
    return el('div', { class: 'uyari dikkat uyari-eylem' },
      el('div', { html: htmlMesaj }),
      el('button', { class: 'btn ana kucuk', onclick: () => global.App && global.App.goster(hedefEkran) }, butonMetni));
  }

  function aramaKutusu(placeholder, onSorgu) {
    const inp = el('input', { type: 'search', class: 'arama-kutu', placeholder: placeholder || 'Ara...' });
    inp.addEventListener('input', () => onSorgu(inp.value.trim().toLocaleLowerCase('tr')));
    return inp;
  }

  function sonSatiraOdaklan(kap) {
    requestAnimationFrame(() => {
      const satirlar = kap.querySelectorAll('table.tbl tbody tr');
      const son = satirlar[satirlar.length - 1];
      if (!son) return;
      son.scrollIntoView({ block: 'nearest' });
      const inp = son.querySelector('input[type=text], input:not([type=checkbox])');
      if (inp) { inp.focus(); if (typeof inp.select === 'function') inp.select(); }
    });
  }

  function yenileyici(kap, ciz) {
    return function () {
      const y = kap.scrollTop;
      if (global.App && global.App.temizleCalistir) global.App.temizleCalistir();
      ciz(temizle(kap));
      requestAnimationFrame(() => { kap.scrollTop = y; });
    };
  }

  function aciklama(html, acikMi) {
    let acik = !!acikMi;
    const bas = el('div', { class: 'aciklama-bas', role: 'button', tabindex: '0' });
    const ic = el('div', { class: 'aciklama-ic', html: html });
    const kok = el('div', { class: 'aciklama' }, bas, ic);
    const ciz = () => {
      bas.textContent = 'ⓘ Nasıl çalışır?' + (acik ? ' ▲' : '');
      ic.style.display = acik ? '' : 'none';
      bas.setAttribute('aria-expanded', acik ? 'true' : 'false');
    };
    bas.addEventListener('click', () => { acik = !acik; ciz(); });
    bas.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); acik = !acik; ciz(); }
    });
    ciz();
    return kok;
  }

  function uyariListesi(liste) {
    const kutu = el('div', { class: 'uyari dikkat' }, el('b', {}, 'Uyarılar:'));
    const ul = el('ul', {});
    const li = h => el('li', { html: esc(h) });
    kutu.appendChild(ul);
    if (liste.length <= 4) { liste.forEach(h => ul.appendChild(li(h))); return kutu; }
    liste.slice(0, 3).forEach(h => ul.appendChild(li(h)));
    const kalan = liste.slice(3).map(li);
    const bas = el('div', { class: 'uyari-ac', role: 'button', tabindex: '0' });
    let acik = false;
    const ciz = () => {
      kalan.forEach(x => { if (acik) ul.appendChild(x); else if (x.parentNode) x.remove(); });
      bas.textContent = acik ? '▾ Daha az göster' : '▸ ' + liste.length + ' uyarının tamamını göster';
      bas.setAttribute('aria-expanded', acik ? 'true' : 'false');
    };
    bas.addEventListener('click', () => { acik = !acik; ciz(); });
    bas.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); acik = !acik; ciz(); }
    });
    ciz();
    kutu.appendChild(bas);
    return kutu;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  global.UI = {
    el, $, $$, temizle, bildir, modal, onay, metinSor, alan, girdi, secim, onayKutu,
    kart, tablo, bosDurum, yonlendirUyari, aramaKutusu, sonSatiraOdaklan,
    yenileyici, esc, aciklama, uyariListesi,
  };

})(window);
