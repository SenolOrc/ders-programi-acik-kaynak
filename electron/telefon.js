'use strict';
module.exports = function normalizePhone(raw, defaultCountry) {
  const cc = String(defaultCountry || '90').trim().replace(/^\+/, '');
  if (!/^[1-9]\d{0,2}$/.test(cc)) return null;
  let s = String(raw || '').replace(/[\s().-]/g, '');
  const explicit = /^(\+|00)/.test(s);
  s = s.replace(/^(\+|00)/, '');
  if (!/^\d+$/.test(s)) return null;
  if (!explicit) {
    if (s.length === 11 && s.startsWith('0')) s = s.slice(1);
    if (s.length === 10) s = cc + s;
  }
  if (!s.startsWith(cc) || !/^[1-9]\d{7,14}$/.test(s)) return null;
  if (cc === '90' && !/^905\d{9}$/.test(s)) return null;
  return s;
};
