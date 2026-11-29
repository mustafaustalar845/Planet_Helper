# Planet_Helper - Bitki Bakım ve Hastalık Tespit Uygulaması


Evdeki bitkilerin sulama takibini yapmak, yaprak fotoğrafları üzerinden erken hastalık tespiti sağlamak amacıyla geliştirilen yazılım analiz ve geliştirme projesidir.

## Temel Özellikler
- Kullanıcı kayıt ve kimlik doğrulama sistemi
- Bitki envanteri yönetimi (tür, fotoğraf, sulama periyodu)
- Kural tabanlı (geliştirilebilir) yaprak hastalık analiz modülü
- Otomatik sulama takvimi ve hava durumu bazlı bakım uyarıları


## Proje Mimarisi
- `/docs`: Yazılım Analizi dokümanları (Gereksinim analizi, Use-Case, ERD, mimari kararlar)
- `/frontend`: Kullanıcı arayüzü katmanı (Teknoloji seçimi aşamasında)
- `/backend`: Sunucu, iş mantığı ve veritabanı katmanı (Teknoloji seçimi aşamasında)
- `docker-compose.yml`: Çoklu servis orkestrasyon yapılandırması