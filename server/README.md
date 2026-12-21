# Server di sincronizzazione

`nk-sync.php` è caricato su https://poetic-linen-cod-64.hostingersite.com/nk-sync.php (Hostinger).
Conserva solo pacchetti cifrati sul dispositivo (AES-256-GCM, chiave da PBKDF2-SHA256 600.000 giri).
Accetta richieste solo dall'origine https://27alphabeto-design.github.io. I dati stanno in `nkdata/`, protetta da `.htaccess`.
