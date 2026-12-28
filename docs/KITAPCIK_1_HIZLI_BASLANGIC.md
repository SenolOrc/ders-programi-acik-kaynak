# Ders Programı — Kitapçık 1: Hızlı Başlangıç (8 Adımda İlk Program)

**Sürüm:** 1.10.1  
**Standart:** ASD-STE100 Türkçe Teknik Belgeleme  
**Amaç:** Uygulamayı ilk kez açan bir idarecinin sıfırdan başlayarak ilk resmî MEB PDF ders programını 8 adımda oluşturması.

> [!NOTE]
> Bu kitapçıkta yalnızca **zorunlu temel adımlar** yer alır. Her görseldeki kırmızı **`Menü`** çerçevesi tıklamanız gereken sol menü (veya üst çubuk) öğesini, numaralı kırmızı çerçeveler (**`1`**, **`2`**, **`3`**) ise işlem sırasını gösterir. Süt izni, özel teneffüs, Google Formlar, dönem içi kadro devri, nöbet, yedekleme ve sıfırlama işlemleri için **Kitapçık 2 — İleri İşlemler Başvuru Rehberi** belgesine bakın.

---

## Genel Yol Haritası

```mermaid
flowchart LR
    A1["1. Okul Ayarları"] --> A2["2. Dersler"]
    A2 --> A3["3. Ders Çizelgeleri"]
    A3 --> A4["4. Sınıflar"]
    A4 --> A5["5. Öğretmenler"]
    A5 --> A6["6. Ders Dağıtımı"]
    A6 --> A7["7. Program Oluştur"]
    A7 --> A8["8. Onayla ve PDF Al"]
```

---

## Adım 1 — Okul Bilgilerini ve Zil Saatlerini Girin (`⚙️ Okul Ayarları`)

Uygulama açıldığında **`⚙️ Okul Ayarları`** ekranı görünür.

![Adım 1 — Okul Ayarları ve Zaman Düzeni](rehber_gorseller/01_okul_ayarlari_kimlik.png)

1. **`1` numaralı alana** okulun tam adını yazın (örnek: `ÖRNEK ANADOLU LİSESİ`). Üstündeki **Üst Kurum** (`T.C.`) ve **İl / İlçe** alanlarını doldurun.
2. **Lise / Okul Türü** listesinden okul türünüzü seçin ve **`2` numaralı düğmeye** (`📋 Seçili Türün MEB Şablonunu Yükle`) tıklayın.
3. **`3` numaralı satırda** **Ders Süresi** (`40`), **Teneffüs** (`10`) ve **Öğretim Şekli** (`Normal`) değerlerini girin.
4. **`4` numaralı satırda** **İlk Ders Saati**, **Öğle arası kaçıncı dersten sonra?** ve **Öğle Arası (dk)** değerlerini yazın.

---

## Adım 2 — Dersleri Kontrol Edin (`📚 Dersler`)

Sol menüden **`📚 Dersler`** seçeneğine tıklayın.

![Adım 2 — Dersler Listesi](rehber_gorseller/02_dersler_ve_hazir_ekle.png)

1. Toplu ders eklemek için **`1` numaralı düğmeye** (`📋 Hazır Listeden Ekle`) tıklayın, dersleri işaretleyin ve **`Seçilenleri Ekle`** düğmesine tıklayın.
2. Listede olmayan bir ders için **`2` numaralı düğmeye** (`+ Ders Ekle`) tıklayın ve dersin adını yazın.
3. **`3` numaralı sütunda** her dersin kısa kodunu (`MAT`, `FİZ`, `REH`) kontrol edin.
4. Bir dersin belirli saatlerini kapatmak isterseniz **`4` numaralı düğmeyi** (`🗓️ Zaman`) kullanın (ayrıntı: Kitapçık 2).

---

## Adım 3 — Haftalık Ders Çizelgesi Oluşturun ve Dersleri Ekleyin (`🗂️ Ders Çizelgeleri`)

Sınıflara dersler tek tek değil, sınıf düzeyine göre hazırlanan **Ders Çizelgeleri** üzerinden eklenir. Sol menüden **`🗂️ Ders Çizelgeleri`** seçeneğine tıklayın.

### 3A — Çizelge Açma ve Saatleri Düzenleme

![Adım 3A — Haftalık Ders Çizelgeleri](rehber_gorseller/03_ders_cizelgeleri.png)

1. Birden fazla sınıf düzeyini hızlı açmak için **`1` numaralı düğmeye** (`⚡ Hızlı Kurulum`), tek çizelge için **`2` numaralı düğmeye** (`+ Yeni Çizelge`) tıklayın.
2. Üst listeden çizelgeyi seçin ve ders ekleme penceresini açmak için **`3` numaralı düğmeye** (`📋 Dersleri Seç`) tıklayın.
3. **`4` numaralı sütundan** her dersin haftalık saatini düzenleyin (`Dağılım` sütunu `2 + 2 + 2` bloklarını otomatik hesaplar).
4. Toplam saat yeşil onay verdiğinde (örnek: `40 saat → 8 + 8 + 8 + 8 + 8`) şubelere yazmak için **`5` numaralı düğmeye** (`➜ Sınıflara Uygula`) tıklayın.

### 3B — Çizelgeye Dersleri ve Haftalık Saatlerini Ekleme (`📋 Dersleri Seç`)

![Adım 3B — Çizelgeye Ders Ekleme Penceresi](rehber_gorseller/03b_cizelgeye_ders_ekle.png)

1. **`1` numaralı sütundaki** onay kutularından çizelgede yer alacak dersleri işaretleyin (örnek: `Matematik`, `Türk Dili ve Edebiyatı`, `İngilizce`, `Rehberlik`).
2. **`2` numaralı sütuna** her işaretli dersin haftalık saatini yazın (örnek: Matematik `6`, Edebiyat `5`, İngilizce `4`).
3. **`3` numaralı mavi düğmeye** (`Seçilenleri Ekle`) tıklayın.

---

## Adım 4 — Şubeleri Ekleyin, Ders Çizelgesini Yazın ve Uyumunu Doğrulayın (`🎓 Sınıflar`)

### 4A — Şubeleri Toplu Oluşturma (`🎓 Sınıflar → ⚡ Toplu Ekle`)

Sol menüden **`🎓 Sınıflar`** seçeneğine tıklayın, ardından **`⚡ Toplu Ekle`** düğmesine tıklayın.

![Adım 4A — Toplu Sınıf Ekleme Penceresi](rehber_gorseller/04a_toplu_sinif_ekle.png)

1. **`1` numaralı kutuya** sınıf seviyelerini virgülle ayırarak yazın (örnek: `9, 10, 11, 12`).
2. **`2` numaralı kutuya** şube harflerini virgülle ayırarak yazın (örnek: `A, B, C, D`).
3. Tüm şubeleri oluşturmak için **`3` numaralı mavi düğmeye** (`Ekle`) tıklayın.

### 4B — Ders Çizelgesini Şubelere Toplu Yazma (`🗂️ Ders Çizelgeleri → ➜ Sınıflara Uygula`)

Hazırladığınız çizelgedeki tüm dersleri (örnek: `16 ders ve 40 saat`) tek hamlede şubelere aktarın.

![Adım 4B — Çizelgeyi Sınıflara Toplu Uygulama](rehber_gorseller/03c_cizelgeyi_siniflara_uygula.png)

1. **`1` numaralı mavi bilgi kutusunda** aktarılacak ders ve saat toplamını doğrulayın.
2. Tüm şubeleri seçmek veya temizlemek için **`2` numaralı düğmeyi** (`Tümünü seç / kaldır`) kullanın.
3. **`3` numaralı alandan** bu çizelgeyi alacak şubeleri işaretleyin (`9/A`, `9/B`, `9/C`...).
4. **`4` numaralı mavi düğmeye** (`Uygula`) tıklayın.

### 4C — Şube Uyumunu Doğrulama ve Rehber Öğretmen Atama (`🎓 Sınıflar`)

![Adım 4C — Sınıflar ve Uyum Kontrolü](rehber_gorseller/04_siniflar_ve_uyum.png)

1. Tek bir şubenin çizelgesini değiştirmek için **`3` numaralı sütundan** (`Ders Çizelgesi`) ilgili çizelgeyi seçin.
2. Öğretmenleri ekledikten sonra **`4` numaralı sütundan** (`Rehber Öğretmen`) sınıf rehberini seçin ve **`2` numaralı düğmeye** (`🧭 Rehberlik Derslerini Eşitle`) tıklayın.
3. **`5` numaralı sütunda** her şubenin yeşil **`Uyumlu`** etiketini gösterdiğini doğrulayın.
4. Tek bir şubeye çizelge dışında özel ders eklemek için **`🧩 Sınıf Bazlı Dağıtım → + Ders Ata`** düğmesini kullanın.

> [!WARNING]
> **Durum** sütunu yeşil `Uyumlu` olmayan bir şube varsa program oluşturulamaz.

---

## Adım 5 — Öğretmenleri ve İdarecileri Ekleyin (`👩‍🏫 Öğretmen ve İdareci`)

Sol menüden **`👩‍🏫 Öğretmen ve İdareci`** seçeneğine tıklayın, ardından **`+ Öğretmen Ekle`** düğmesine tıklayın.

![Adım 5 — Yeni Öğretmen Ekleme Kartı](rehber_gorseller/05_ogretmen_ekle_karti.png)

1. **`1` numaralı alana** personelin adını yazın (örnek: `Öğretmen 61`).
2. **`2` numaralı alana** branşını yazın veya listeden seçin (örnek: `Matematik`).
3. İsteğe bağlı olarak **`3` numaralı alandan** boş gün ve saat tercihini seçin.
4. Art arda yeni öğretmen eklemek için **`4` numaralı düğmeye** (`Kaydet ve Yeni Ekle`), tek kayıt için **`5` numaralı düğmeye** (`Kaydet`) tıklayın.

> [!NOTE]
> Hazır listeniz varsa aynı ekrandaki **`⚡ Toplu Ad Gir`** veya **`📥 CSV / Google Form Aktar`** düğmeleri ile tüm kadroyu tek seferde ekleyebilirsiniz.

---

## Adım 6 — Öğretmenlere Şubelerini Dağıtın (`👤 Öğretmen Bazlı` veya `🧩 Sınıf Bazlı`)

Hangi öğretmenin hangi sınıfa gireceğini iki ekrandan biriyle belirleyin.

### Yöntem A — Öğretmene Göre Şube İşaretleme (`👤 Öğretmen Bazlı Dağıtım`)

![Adım 6A — Öğretmen Bazlı Dağıtım](rehber_gorseller/06_ogretmen_bazli_dagitim.png)

1. **`1` numaralı listeden** öğretmeni seçin (örnek: `Öğretmen 1 — Matematik`).
2. **`2` numaralı özet alanından** öğretmenin güncel ders saatini ve şube sayısını izleyin.
3. **`3` numaralı onay kutusunu** işaretleyerek **`4` numaralı şube dersini** (`9/A Matematik`) öğretmene atayın.

### Yöntem B — Branşa Göre Otomatik Dağıtma ve Kontrol (`🧩 Sınıf Bazlı Dağıtım`)

![Adım 6B — Sınıf Bazlı Dağıtım](rehber_gorseller/07_sinif_bazli_dagitim.png)

1. **`1` numaralı listeden** kontrol edeceğiniz şubeyi seçin (örnek: `9/A`).
2. Boşta kalan tüm dersleri branşlara göre dengeli dağıtmak için **`2` numaralı düğmeye** (`🎯 Branşa Göre Öğretmen Ata`) tıklayın.
3. **`3` numaralı yeşil şeridin** `tam uyumlu` gösterdiğini doğrulayın.
4. Gerekirse **`4` numaralı listeden** ilgili dersin öğretmenini elle değiştirin.

---

## Adım 7 — Ders Programını Oluşturun (`⚡ Program Oluştur`)

Sol menüden **`⚡ Program Oluştur`** seçeneğine tıklayın.

![Adım 7 — Program Oluşturma](rehber_gorseller/08_program_olustur.png)

1. **`1` numaralı kutunun** yeşil (`✔ Veriler tutarlı. Program oluşturmaya hazır.`) olduğunu doğrulayın.
2. **`2` numaralı alanda** önerilen tur ve süre ayarlarını kontrol edin (ilk denemede varsayılan değerleri koruyun).
3. **`3` numaralı düğmeye** (`⚡ Programı Oluştur`) tıklayın ve hesaplama bitene kadar bekleyin.
4. Hesaplama bitip yeşil onay mesajı göründüğünde **`4` numaralı düğmeye** (`Kontrol ve Onay`) tıklayın.

---

## Adım 8 — Onaylayın ve Resmî MEB PDF Çıktılarını Alın

### 8A — Programı Onaylama (`✓ Kontrol ve Onay`)

PDF çıktıları alabilmek için programın onaylı durumda olması gerekir.

![Adım 8A — Kontrol ve Onay](rehber_gorseller/09_kontrol_ve_onay.png)

1. **`1` numaralı kutuda** `Kesin kural ihlali bulunmadı.` mesajını doğrulayın.
2. **`2` numaralı düğmeye** (`Programı onayla`) tıklayın.
3. Çıktıları teslim ettikten sonra **`3` numaralı düğmeye** (`Dağıtıldı olarak işaretle`) tıklayın.
4. Çıktı ekranına geçmek için **`4` numaralı düğmeye** (`Çıktıları aç`) tıklayın.

### 8B — Resmî PDF Önizleme ve Yazdırma (`🖨️ PDF ve Yazdırma`)

![Adım 8B — Resmî MEB PDF Çıktıları](rehber_gorseller/10_pdf_ve_yazdirma.png)

1. **`1` numaralı satırda** **Müdür Yardımcısı** (`Müdür Yardımcısı 1`) ve **Okul Müdürü** (`Okul Müdürü 1`) adlarını yazın.
2. **`2` numaralı satırda** öğretmen el programı düzenini (`Dikey` / `Yatay MEB`) ve sayfa yerleşimini (`1 A4'e 2 öğretmen`) seçin.
3. Önce **`3` numaralı düğmeye** (`👁️ Örnek Önizle`) tıklayarak resmî belgeyi ekranda kontrol edin.
4. Toplu PDF almak için **`4` numaralı düğmeye** (`📄 Hepsi Tek PDF`) tıklayın.
5. İdare ve öğretmenler odası duvar çizelgesi için **`5` numaralı karttan** (`🗺️ Okul Çarşaf`) A3/A4 sınıf ve öğretmen çarşaf PDF dosyalarını alın.

---

**Tebrikler:** İlk resmî ders programınızı oluşturdunuz ve PDF çıktısını aldınız. Süt izni, özel teneffüs, dönem içi kadro devri, nöbet, yedekleme ve sıfırlama işlemleri için **Kitapçık 2 — İleri İşlemler Başvuru Rehberi** belgesini açın.
