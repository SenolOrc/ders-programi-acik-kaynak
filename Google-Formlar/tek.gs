// Google Apps Script • Bir kez formOlustur işlevini çalıştırın.
function formOlustur() {
  const baslik = "Okul • Ders programı istekleri";
  const form = FormApp.create(baslik, false);
  form.setDescription('İdarenin verdiği öğretmen kodunu girin. Tercihler programın uygunluğuna bağlıdır. Tek bir seçenek işaretleyin.');
  form.setConfirmationMessage('İsteğiniz alındı. Değişiklik için okul idaresine başvurun.');
  form.addTextItem().setTitle('Öğretmen kodu').setRequired(true);
  form.addTextItem().setTitle('Ad soyad').setRequired(true);
  const sorular = [["Tek tercih",["İstek yok","Sabah ilk dersler dolu","Son dersler dolu","Boş gün — Pazartesi","Boş gün — Salı","Boş gün — Çarşamba","Boş gün — Perşembe","Boş gün — Cuma"]]];
  sorular.forEach(([ad, secenekler]) => form.addMultipleChoiceItem().setTitle(ad).setChoiceValues(secenekler).setRequired(true));
  const tablo = SpreadsheetApp.create(baslik + ' • Yanıtlar');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, tablo.getId());
  console.log('Düzenle ve yayınla • ' + form.getEditUrl());
  console.log('Yanıt tablosu • ' + tablo.getUrl());
  return form.getEditUrl();
}
