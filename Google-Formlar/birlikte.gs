// Google Apps Script • Bir kez formOlustur işlevini çalıştırın.
function formOlustur() {
  const baslik = "Okul • Ders programı istekleri";
  const form = FormApp.create(baslik, false);
  form.setDescription('İdarenin verdiği öğretmen kodunu girin. Tercihler programın uygunluğuna bağlıdır. Boş gün ile saat tercihini birlikte veya ayrı ayrı seçebilirsiniz.');
  form.setConfirmationMessage('İsteğiniz alındı. Değişiklik için okul idaresine başvurun.');
  form.addTextItem().setTitle('Öğretmen kodu').setRequired(true);
  form.addTextItem().setTitle('Ad soyad').setRequired(true);
  const sorular = [["Boş gün tercihi",["Boş gün istemiyorum","Pazartesi","Salı","Çarşamba","Perşembe","Cuma"]],["Saat tercihi",["İstek yok","Sabah ilk dersler dolu","Son dersler dolu"]]];
  sorular.forEach(([ad, secenekler]) => form.addMultipleChoiceItem().setTitle(ad).setChoiceValues(secenekler).setRequired(true));
  const tablo = SpreadsheetApp.create(baslik + ' • Yanıtlar');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, tablo.getId());
  console.log('Düzenle ve yayınla • ' + form.getEditUrl());
  console.log('Yanıt tablosu • ' + tablo.getUrl());
  return form.getEditUrl();
}
