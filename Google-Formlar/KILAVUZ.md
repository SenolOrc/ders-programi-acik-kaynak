# Google Formlar ile öğretmen tercihleri

Google hesabı uygulamaya bağlanmaz. Bu sürüm, formu Google Apps Script ile oluşturur. İdareci yanıtları CSV ile aktarır. İnternet bağlantısı Google işlemleri için gerekir.

## İdarecinin seçimi

- **Birlikte** modunda öğretmen bir boş gün ve bir saat tercihi seçebilir. Boş gün veya saat tercihinden vazgeçebilir.
- **Tek** modunda öğretmen sabah ilk dersleri, gün sonundaki dersleri veya haftanın belirli bir gününü seçebilir. Birden fazla istek seçemez. İstek yok seçeneği de bulunur.

## Formu hazırlayın

1. Öğretmenleri kaydedin. Google Formlar ekranını açın. Türü seçin.
2. Öğretmen kodlarını kaydedin. Her öğretmene yalnız kendi kodunu ve kayıttaki adını iletin. Kod bir parola değildir.
3. Kodu kopyala düğmesini kullanın. İsterseniz bu klasördeki birlikte.gs veya tek.gs dosyasından yalnızca birini kullanın. Hazır örnekler beş günlüktür.
4. Okul Google hesabınızla https://script.google.com/create adresini açın. Varsayılan örnek kodu silin. Kodu yapıştırın.
5. Kaydedin. formOlustur işlevini bir kez çalıştırın. Google izinlerini inceleyin. Her çalıştırma ayrı bir taslak ve yanıt tablosu oluşturur.
6. Çalıştırma günlüğünde düzenleme bağlantısını açın. Kurumunuzun hesap ve erişim ayarlarını uygulayın. Yanıt tablosunu öğretmenlerle paylaşmayın.
7. Formu yayınlayın. Yalnızca katılımcı bağlantısını verin. Başlıkları ve seçenekleri değiştirmeyin.
8. Google E-Tablolar üzerinde yanıt sekmesini seçin. Dosya > İndir > Virgülle ayrılmış değerler ile CSV dosyasını indirin.
9. Google Formlar ekranında doğru türü seçin. Yanıt CSV dosyasını incele düğmesini kullanın. Önce ve sonra sütunlarını karşılaştırın. Tercihleri uygulayın.
10. İki yanıt varsa orijinal tabloyu koruyun. Bir kopyada yalnız geçerli satırı bırakın. Yanlış ad, kod veya başlık varsa düzeltin. Yeniden içe aktarın.

Önceki esnek tercihler yeni yanıtlarla değiştirilir. Yanıt vermeyen kişi değişmez. Kesin boş gün ve kapalı saatler korunur. Çelişki varsa aktarım durur. Formdaki tercihler öncelik olarak değerlendirilir. Her öğretmenin talebinin gerçekleşmesi garanti edilmez.

Google başvuru bilgisi https://developers.google.com/apps-script/reference/forms/form-app
