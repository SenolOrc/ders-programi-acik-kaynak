# Değişiklik Günlüğü
## 1.8.0

Program oluşturma 1–5 tam tur üzerinden çalışır. Varsayılan 3 turdur ve toplam süre turlar arasında paylaşılır. Tur içi kurulum sayısı ayrı ayarlanır. Geçerli mevcut program da seçime katılır. Önce fazla derssiz gün sayısı azaltılır, ardından eşit ağırlıklı isteklerin kısmi uyumu değerlendirilir. Uyum eşitse tam karşılanan istek sayısı, ardından ara boşluk sayısı kullanılır. Kazanan otomatik seçilir. Geçersiz sonuç uygulanmaz. Süre sınırlı arama en iyi olası sonucu garanti etmez.

## 1.7.0 • 22 Aralık 2026

İdareci görevi, kadro filtresi ve ders dengesi özeti eklendi. Yeni arama aşaması öğretmenlerin ders günlerini ve gün içi boşluklarını iyileştirir. Farklı öğretmenlerin verdiği aynı ders için art arda iki ders sınırı düzeltildi.

## 1.6.0 • 22 Aralık 2026

Kesin ders kuralları, ikili öğretim, yayın onayı, nöbet ve vekâlet, veri doğrulama, alıcı eşleştirme, yedekten geri yükleme ve ayrı hesaplama işlemi güncellendi. Google Formlar için iki tercih türü ve yanıt aktarımı eklendi. Test kayıtları test/sonuclar klasöründedir.


## 1.3.0

- Öğretmen boşluklarını azaltmaya odaklanıldı.
- Ağırlıklar yeniden sıralandı: boşluk 100 yerine 220, tercihli boş gün 300 yerine 90, çalışılan gün 6 yerine 60.
- Boşluğu doğrudan hedefleyen yeni bir onarım adımı eklendi.
- Üçlü döndürme hamlesi eklendi.
- Yinelemeli yerel arama geldi (sarsıntı ve en iyiye dönüş).
- Kurulumdan artan süre artık boşluk kapatmaya harcanıyor.
- 40 şubelik testte toplam boşluk 175'ten 53'e indi; boşluksuz öğretmen sayısı 27'den 65'e çıktı.
- Bir öğretmene birden çok istek girildiğinde uyarı veriliyor.

## 1.2.0

- Feragat araması yarıda kalınca bütün istekleri feda edip bunu "en uygun çözüm" diye sunan hata düzeltildi.
- Hesaplama süresi artık okul büyüklüğüne göre ayarlanıyor.
- Derslik kapasitesi hesabı ders saat sınırını da dikkate alıyor (Hall koşulu).
- Günlük azami saat aşımları artık raporlanıyor.

## 1.1.0

- Kilit: program yeniden kurulurken kilitli hücreler korunuyor.
- Günlük vekâlet ekranı eklendi.
- Ders bazlı saat sınırı eklendi (enErkenSaat / enGecSaat).
- Seçmeli ders havuzu eklendi (havuzId).
- Ek ders puantajı çıktısı eklendi.
- PDF'lere imza/onay bloğu eklendi.
