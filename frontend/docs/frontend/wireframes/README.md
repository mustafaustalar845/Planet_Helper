# LeafGuard wireframe'leri

Bunlar düşük ayrıntılı, gri tonlu tel çerçeve (wireframe) çizimleri. Her ekranın iki boyutu var:
- mobil: 390 px genişlik
- masaüstü: 1440 px genişlik

Ekranlar ve içerikleri `frontend/src` içindeki gerçek sayfalarla aynı.

| Dosya | Ekran |
|---|---|
| `01-giris-*.svg` | Giriş (demo hesap kutusu dahil) |
| `02-kayit-*.svg` | Kayıt: 15 karakter kuralı, güç göstergesi, KVKK onayı |
| `03-ana-sayfa-*.svg` | Ana sayfa: hızlı işlemler, bugün ve geciken işler, don/sıcak kartı |
| `04-bitkilerim-*.svg` | Bitkilerim: arama, filtreler, bitki kartları |
| `05-bitki-detayi-*.svg` | Bitki detayı: bakım planı, geçmiş, tarama vakaları |
| `06-fotograf-tarama-*.svg` | Yeni tarama: bilgilendirme, onay, galeri, ilerleme çubuğu |
| `07-vaka-detayi-*.svg` | Vaka detayı: otomatik ön tarama, uzman incelemesi, paylaşım penceresi |
| `08-uzman-kuyrugu-*.svg` | Uzman kuyruğu (uzman hesabının menüsüyle) |
| `09-takas-*.svg` | Fide takası (FR-12 önizleme): güvenlik uyarısı, sekmeler, ilanlar |
| `10-ayarlar-*.svg` | Ayarlar: dil/tema, şehir, hesap, şifre değiştirme, oturum, hesap silme |

`onizleme-mobil.png` ve `onizleme-masaustu.png` bütün ekranları tek görselde gösterir; rapora koymak için uygundur.

## Figma'ya aktarma

1. https://figma.com adresinde ücretsiz bir hesapla giriş yap.
2. **New design file** ile yeni bir tasarım dosyası aç.
3. Windows Gezgini'nde `docs/frontend/wireframes` klasörünü aç. `.svg` dosyalarının hepsini seç (Ctrl+A yapıp PNG'leri ve `.py` dosyasını seçimden çıkar).
4. Seçili dosyaları Figma tuvaline sürükleyip bırak. Her SVG ayrı bir grup olarak gelir. Katman adları (Header, Sidebar, Bottom navigation, Field / E-posta gibi) SVG'deki `id` değerlerinden alınır. Yazılar düzenlenebilir metin olur (yazı tipi: Inter).
5. Mobil çizimleri yan yana dizmek için hepsini seç ve sağ paneldeki **Tidy up** düğmesine bas. Masaüstü çizimleri için de aynısını yap.
6. Her çizimi bir Frame'e dönüştürmek istersen: grubu seç, sağ tıkla, **Frame selection** (Ctrl+Alt+G) seç. Frame'e ekran adını ver, örneğin "03 Ana sayfa · Mobil".
7. Ekranları birbirine bağlamak için (isteğe bağlı) **Prototype** sekmesine geç. Örneğin bir düğmeden ilgili ekrana ok çiz; gezinme akışı `docs/frontend/diagrams/ux_navigation_map.png`'de var.
8. Rapor için görsel almak istersen: frame'i seç, sağ alttaki **Export** bölümünde PNG ve 2x seç, **Export** düğmesine bas.

## Çizimleri yeniden üretmek

Bir ekranı değiştirmek istersen `generate_wireframes.py` dosyasını düzenle ve repo kökünden şu komutu çalıştır:
```powershell
docker run --rm -v "${PWD}:/w" -w /w python:3.12-alpine python docs/frontend/wireframes/generate_wireframes.py docs/frontend/wireframes
```
