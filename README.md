# Ders Programı

Okullar için ders, öğretmen ve nöbet çizelgeleri hazırlayan masaüstü uygulaması. Sürüm 1.8.0.

## Kurulum

Node.js ve npm kurulu olmalıdır. Kaynak klasöründe şu komutları çalıştırın.

```bash
npm ci
npm start
```

İlk kurulum internet bağlantısı gerektirir.

## Kullanım

Saatleri, şubeleri, dersleri ve kadroyu tanımlayın. Ders yüklerini ve bağlayıcı kısıtları kontrol ettikten sonra programı oluşturun. Program oluşturma, öğretmen isteklerini, derssiz günleri ve ara boşlukları değerlendirir. Sonuçlar giriş verisine ve arama süresine bağlıdır.

Varsayılan olarak üç tur çalışır. Bir ile beş arasında tur seçebilirsiniz. Toplam süre turlar arasında paylaşılır. Uygulama geçerli mevcut çizelgeyi de karşılaştırmaya alır.

Önce öğretmenlerin bir günü aşan derssiz günlerini azaltır. Sonra istek uyumu en yüksek adayı seçer. Kısmen karşılanan tercihler orantılı puan alır. Eşitlik durumunda önce tam karşılanan istek sayısına, sonra ara boşluklara bakar. Sonuçları kontrol edip onayladıktan sonra çıktı alın.

## Google Formlar

Öğretmen isteklerini toplamak için `Google-Formlar` klasöründeki kılavuzu ve betikleri kullanabilirsiniz. Kurulum ve kullanım ayrıntıları [kılavuzda](Google-Formlar/KILAVUZ.md) yer alır.

## Testler

```bash
npm test
```

Testler Google hesabı gerektirmez. Depoda gerçek okul veya örnek proje dosyaları bulunmaz.

## Veri gizliliği

Öğretmen bilgileri, telefon numaraları ve okul çizelgeleri kişisel veri içerebilir. Proje dosyalarını, dışa aktarımları ve hesap bilgilerini herkese açık depolara yüklemeyin. Yedekleri erişimi sınırlı kurumsal bir konumda saklayın.

## Lisans

MIT. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
