# HALF · Panduan pemasangan untuk Claude Code

Lihat [lembar aset](overview.png), [pedoman](BRAND.md) dan [uji sambungan](check-merge.png). Semua URL berikut relatif terhadap akar situs. Gunakan WebP di public untuk ilustrasi. Master PNG transparan di design/layers memakai nama dan dimensi yang sama, berukuran lebih besar untuk penyuntingan. Logo berupa SVG mandiri dengan kontur huruf, juga tersedia dalam PNG.

## Geser dua paruh

| Pasangan | Posisi akhir |
|---|---|
| /brand/mark-left.svg dan mark-right.svg | Tumpuk di kotak **yang sama**. Keduanya memakai viewBox 0 0 64 64 dan terpotong di x=32. |
| /landing/whale-left.webp dan whale-right.webp | Dua kolom sama lebar tanpa jarak, masing-masing 750 × 500. Versi utuh whale.webp. |
| /art/solved-left.webp dan solved-right.webp | Dua kolom 1080 × 900 tanpa jarak. Telapak tangan bertemu di tepi dalam. |
| /art/merge-left.webp dan merge-right.webp | Masing-masing 640 × 1180. Untuk sambungan piksel identik gunakan sumber tunggal merge.webp. |

Gunakan koordinat fisik dan dir="ltr" khusus wadah gambar. Teks mengikuti bahasa pemain. Tampilkan satu deskripsi aksesibel pada wadah jika gambar menjelaskan tindakan. Pakai alt kosong pada potongannya. Contoh gerak untuk logo berikut bisa dipakai juga pada dua kolom dengan mengganti aturan posisi.

```css
.pair { position: relative; aspect-ratio: 1; overflow: hidden; direction: ltr; }
.pair > img { position: absolute; inset: 0; width: 100%; height: auto;
  transition: transform 420ms cubic-bezier(.22,.82,.25,1); }
.pair:not(.joined) > img:first-child { transform: translateX(-55%); }
.pair:not(.joined) > img:last-child { transform: translateX(55%); }
@media (prefers-reduced-motion: reduce) {
  .pair > img { transition: none; transform: none !important; }
}
```

## Hero

Pilih hero-wide.webp atau hero-tall.webp di /landing untuk gambar statis. Untuk animasi gunakan sky-wide.webp atau sky-tall.webp lalu letakkan hero-left.webp dan hero-right.webp di atasnya. Wadah memakai overflow hidden. Sisakan sepertiga atas untuk judul. Jangan muat versi statis sekaligus dengan lapisan.

| Kanvas | Sisi | x | y | Ukuran persegi |
|---|---|---:|---:|---:|
| 2400 × 1350 | kiri | 0 | 440 | 910 |
| 2400 × 1350 | kanan | 1490 | 452 | 910 |
| 1080 × 1350 | kiri | -220 | 590 | 760 |
| 1080 × 1350 | kanan | 540 | 602 | 760 |

Hitung left dan width sebagai persentase lebar kanvas, top sebagai persentase tinggi. Atur tinggi gambar otomatis. Kedua tokoh membawa sisi meja masing-masing. Pada layar lebar, bagian tengah meja sudah ada di latar. Geser dari luar menuju koordinat akhir.

## Lima pita

Gambar utuh /art/merge.webp berukuran 1280 × 1180. Potong mulai dari atas pada 708, 944 atau 1180 px. Untuk pita ke-i, mulai i=0, gunakan y=236i. Area teks dimulai di (400, 236i+48) dengan ukuran 480 × 140. Gunakan tinta #101F43. Letakkan teks lewat DOM. Bila dua HP terpisah, hindari huruf di 24 px dekat tiap tepi dalam. Satu ilustrasi dapat ditampilkan pada dua viewport selebar 640 dengan offset 0 dan -640. Jangan meregangkan tiga pita hingga setinggi lima.

## Aset lain

- /landing/step-split.webp, step-talk.webp, step-join.webp dan proof.webp menjelaskan alur dan uji satu sisi. Bidak berbintang mewakili AI.
- /art/lobby-left.webp, lobby-right.webp, time-up.webp, paused.webp dan finished.webp memakai kanvas transparan 1080 × 900.
- /brand/mark-mono.svg memakai currentColor saat SVG disisipkan langsung. Untuk img di atas latar gelap gunakan mark-light.svg. Ikon instalasi berlatar penuh.
- /brand/og.webp dan devpost-thumbnail.webp untuk berbagi.

## Uji

Jalankan `python design/check-assets.py` dari akar repo dengan Pillow. Skrip memeriksa ukuran, alfa, batas byte, struktur SVG, gabungan PNG dan area teks. Pengecekan visual pada ekspor menunjukkan dua mata tetap terbaca pada 16 px, meski ekor percakapan kecil. Tanpa logo, garis awan dan pasangan petunjuk muncul di layar yang menyatu. Adegan kafe sendiri masih bisa dipakai merek lain. Paruh ekor menyembunyikan rumah di punggung paus. Dibanding Kahoot, Quizlet dan Duolingo, dua pemain serta cerita laut lebih menonjol daripada simbol kuis. Ini penilaian internal, belum diuji dengan pengguna, cetak fisik atau dua perangkat nyata.
