# Ders Programı

Okullar için ders, öğretmen ve nöbet çizelgeleri hazırlayan masaüstü uygulaması. Sürüm 1.10.1.

[Kurulum dosyaları](#indir-ve-kur) · [Kullanım rehberi (PDF)](#kullanım-rehberi) · [Ekran görüntüleri](#ekran-görüntüleri) · [Google Formlar](Google-Formlar/KILAVUZ.md)

![Örnek okulda haftalık sınıf ders programı](docs/gorseller/01-cizelge.png)

## İndir ve kur

[1.10.1 sürümünün tüm dosyaları](https://github.com/SenolOrc/ders-programi-acik-kaynak/releases/tag/v1.10.1)

| Sistem | Kurulum dosyası | Kurulum |
| --- | --- | --- |
| macOS · Apple Silicon | [DMG indir](https://github.com/SenolOrc/ders-programi-acik-kaynak/releases/download/v1.10.1/Ders-Programi-1.10.1-Mac-arm64.dmg) | Disk görüntüsünü açın. Ders Programı uygulamasını Applications klasörüne sürükleyin. |
| Windows · x64 (Kurulum) | [EXE indir](https://github.com/SenolOrc/ders-programi-acik-kaynak/releases/download/v1.10.1/DersProgrami-Kurulum-1.10.1-x64.exe) | Kurulum dosyasını çalıştırın ve sihirbazdaki adımları izleyin. |
| Windows · x64 (Taşınabilir) | [Portable EXE indir](https://github.com/SenolOrc/ders-programi-acik-kaynak/releases/download/v1.10.1/DersProgrami-Tasinabilir-1.10.1-x64.exe) | Kurulum gerektirmeden doğrudan çalıştırın. |

Kurulum paketleri Node.js gerektirmez. Güncelleme öncesinde **Farklı Kaydet** ile projenizin bir kopyasını alın.

Mac paketi yerel olarak imzalandı ve Apple tarafından noter onayından geçmedi. Windows paketinde yayıncı imzası yoktur. İşletim sisteminiz uyarı gösterebilir. İndirdiğiniz dosyanın SHA-256 değerini sürüm sayfasındaki `SHA256SUMS.txt` ile karşılaştırabilirsiniz.

## Kaynak koddan çalıştırma

Node.js ve npm kurulu olmalıdır. Kaynak klasöründe şu komutları çalıştırın.

```bash
npm ci
npm start
```

İlk kurulum internet bağlantısı gerektirir.

## Kullanım rehberi

Sıfırdan kurulum, ilk resmî MEB PDF çıktısı, süt izni, özel teneffüs, dönem içi kadro devri, nöbet, yedekleme ve sıfırlama adımlarını kırmızı işaretli ekran görüntüleriyle anlatan Türkçe kullanım rehberi:

- **[Tek Parça Görselli Kullanım Rehberi (PDF · 26 Sayfa)](docs/DERS_PROGRAMI_KULLANIM_REHBERI_v1_10_1.pdf)** — Yazdırmaya ve çevrimdışı incelemeye uygun tam kılavuz.
- **[Kitapçık 1: Hızlı Başlangıç (8 Adımda İlk Program)](docs/KITAPCIK_1_HIZLI_BASLANGIC.md)** — İlk kez kurulum yapan idareciler için 13 görselli temel adımlar (çizelgeye ders ekleme ve şubelere toplu yazma dâhil).
- **[Kitapçık 2: İleri İşlemler Başvuru Rehberi](docs/KITAPCIK_2_ILERI_ISLEMLER.md)** — Mevzuat, düzenleme, öğretmenler arası canlı ders aktarma, dönem içi devir, nöbet, yedekleme ve sıfırlama.

Tüm rehber ekran görüntüleri kurgusal okul (`ÖRNEK ANADOLU LİSESİ`) ve numaralandırılmış personel adlarıyla (`Öğretmen 1`, `Müdür Yardımcısı 1`, `Okul Müdürü 1`) hazırlandı.

## Kullanım

Saatleri, şubeleri, dersleri ve kadroyu tanımlayın. Ders yüklerini ve bağlayıcı kısıtları kontrol ettikten sonra programı oluşturun. Program oluşturma, öğretmen isteklerini, derssiz günleri ve ara boşlukları değerlendirir. Sonuçlar giriş verisine ve arama süresine bağlıdır.

Varsayılan olarak üç tur çalışır. Bir ile beş arasında tur seçebilirsiniz. Toplam süre turlar arasında paylaşılır. Uygulama geçerli mevcut çizelgeyi de karşılaştırmaya alır.

Önce öğretmenlerin bir günü aşan derssiz günlerini azaltır. Sonra istek uyumu en yüksek adayı seçer. Kısmen karşılanan tercihler orantılı puan alır. Eşitlik durumunda önce tam karşılanan istek sayısına, sonra ara boşluklara bakar. Sonuçları kontrol edip onayladıktan sonra çıktı alın.

## Ekran görüntüleri

Tüm ekran görüntüleri kurgusal bir okulun örnek verileriyle hazırlandı. Öğretmen adları numaralandırıldı ve telefon alanları boş bırakıldı.

### Öğretmenler ve idareciler

Kadro filtresinden görevleri ayırın. Her kişinin ders yükünü, uygunluk saatlerini ve tercihlerini inceleyin.

![Örnek öğretmenlerin ders yükü ve görevleri](docs/gorseller/02-kadro.png)

### Tercih toplama

İdareci, boş gün ve saat tercihini birlikte sorabilir veya öğretmene tek tercih hakkı verebilir.

![Google Formlar ile öğretmen tercihlerini toplama ekranı](docs/gorseller/03-formlar.png)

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
