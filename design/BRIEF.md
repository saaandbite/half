# Brief aset HALF untuk Codex

Kamu membuat **logo dan gambar**. Kode aplikasi dan landing page dikerjakan orang lain, yang akan memasang asetmu. Baca seluruh brief sebelum mulai.

## 1. Produknya

HALF adalah aplikasi web untuk dua mahasiswa yang duduk berhadapan. Materi kuliah dibelah ke dua HP: pertanyaannya sama, faktanya berbeda. Tidak ada yang bisa menjawab sendirian, jadi mereka harus bicara. Di akhir sesi dua HP ditaruh berdampingan, dan separuh gambar di tiap layar menyatu.

> HALF splits your own lecture notes across two phones, so the lesson only works when you sit down together.

- **Pemakai:** mahasiswa yang sudah dekat (sahabat, pacar, teman sekelas), di kafe, kos, atau kantin.
- **Penilai:** juri lomba Cosmo Hacks. Mereka sering membuka situs sendirian, di laptop, kurang dari satu menit.
- **Rasa yang dicari:** hangat, cerdas, sedikit usil. Seperti permainan meja yang bagus, bukan aplikasi sekolah.
- **Situs sekarang:** https://half-sooty.vercel.app. Tangkapan layarnya ada di `design/current/`.

## 2. Yang kurang dari tampilan sekarang

Lihat `design/current/`. Alurnya jalan, tetapi hampir semuanya cuma teks di atas warna polos:

- Tidak ada logo, hanya kata HALF yang digeser.
- Tidak ada manusia, benda, atau suasana. Kebersamaan yang jadi inti produk tidak terlihat.
- Momen terbaik, yaitu menjawab benar dan dua layar menyatu, terasa datar.
- Gambar penutup hanya tiga kapsul. Tidak ada alasan untuk penasaran dengan separuh lainnya.

## 3. Yang dikunci dan yang bebas

**Dikunci, karena dipakai oleh cara kerja aplikasi:**

1. Nama ditulis `HALF`, huruf kapital.
2. Dua sisi, dua warna. HP kiri satu warna, HP kanan warna lain, dan orang langsung tahu mana miliknya. Keduanya harus bisa dibedakan oleh orang buta warna merah-hijau.
3. Ada satu warna gelap untuk teks. Kontrasnya minimal 4,5:1 di atas **kedua** warna sisi.
4. **Garis temu** (*seam*) adalah ide visual utama: sesuatu yang tidak lengkap sampai dua sisi bertemu.

**Bebas, dan justru diharapkan berubah:** warna persisnya, gaya ilustrasi, bentuk logo, tekstur, karakter. Warna sekarang (`#FF7452`, `#56B9F2`, `#28123A`) hanya titik awal.

**Hindari:** gradasi ungu-biru, robot, otak bercahaya, topi wisuda, bohlam, kepingan puzzle, hati yang terbelah, karakter 3D plastik, dan orang korporat berlengan panjang. HALF untuk sahabat juga, jadi jangan dibuat seperti aplikasi kencan.

## 4. Identitas merek

Ini bagian terpenting dari brief. Aset yang cantik tetapi bisa dipakai aplikasi lain dianggap gagal.

**Satu gagasan:** *separuh itu sengaja.* HALF tidak pernah tampil lengkap sendirian. Setiap hal yang dibuat merek ini punya pasangan, dan baru utuh saat bertemu.

**Satu tanda khas:** garis temu. Bentuknya harus begitu khas sampai orang mengenali HALF **tanpa logo dan tanpa nama**. Tentukan bagaimana garis itu terlihat (lurus, bergerigi, meleset, bertumpuk, atau lainnya), lalu pakai aturan yang sama di logo, ilustrasi, ikon, dan tata letak.

**Kepribadian:** teman yang pintar dan usil. Hangat, percaya diri, suka menantang. Bukan guru, bukan motivator, bukan maskot yang manja.

**Suara:** kalimat pendek, langsung, mengajak dua orang sekaligus. "Duduk berhadapan. Jangan tunjukkan layarmu." Bukan "Tingkatkan pengalaman belajarmu".

**Sistem yang harus ditetapkan, bukan cuma logonya:**

- **Logo:** gagasannya bisa dijelaskan dalam satu kalimat, dan paruhnya sendirian tetap menarik.
- **Warna:** dua warna sisi, satu warna gelap, satu warna latar, dan warna atau efek yang muncul **hanya saat kedua sisi bertemu**.
- **Huruf:** satu keluarga huruf untuk judul, berlisensi terbuka (SIL OFL) dan tersedia di Google Fonts. Sebutkan pasangannya untuk Mandarin dan Arab.
- **Ilustrasi:** aturan garis, bentuk, tekstur, dan cara menggambar orang, cukup jelas untuk diikuti orang lain.
- **Gerak:** satu kalimat tentang bagaimana dua sisi bertemu. Kode yang akan menganimasikannya.

**Lima uji merek.** Tiap arah harus lolos semuanya:

1. **Tutup logonya.** Apakah masih terasa HALF?
2. **Ganti namanya.** Kalau cocok juga untuk aplikasi kuis lain, ulangi.
3. **Kecilkan jadi 16 px, lalu cetak hitam putih.** Apakah gagasannya masih terbaca?
4. **Perlihatkan separuhnya saja.** Apakah orang ingin melihat sisanya?
5. **Taruh di sebelah Kahoot, Quizlet, dan Duolingo.** Apakah jelas berbeda?

## 5. Tahap 1: tiga arah, lalu BERHENTI

Buat tiga arah yang **benar-benar berbeda** teknik dan suasananya, bukan tiga variasi warna. Untuk tiap arah, satu papan 2400 × 1600 berisi:

- logo mark dan wordmark, ditambah mark pada ukuran 32 px
- dua warna sisi, warna gelap, dan warna latar, dengan kode hex
- satu cuplikan adegan hero
- satu contoh gambar yang terbelah di garis temu
- merek saat dipakai: ikon aplikasi, satu layar HP kiri dan kanan, dan satu benda nyata (stiker laptop atau tatakan gelas)

Simpan sebagai `design/directions/a.png`, `b.png`, `c.png`. Tulis `design/directions/README.md`: gagasan tiap arah dalam satu kalimat, hasil lima uji merek dengan jujur termasuk yang lemah, dan satu rekomendasi dengan alasannya.

**Berhenti di sini dan tunggu pilihan. Jangan lanjut ke tahap 2 sebelum ada jawaban.**

## 6. Tahap 2: aset final

Mulai dengan `design/BRAND.md`, pedoman merek paling panjang dua halaman: gagasan, garis temu, warna dengan kode hex dan rasio kontrasnya, huruf, aturan ilustrasi, ruang kosong dan ukuran terkecil logo, serta tiga contoh benar dan tiga contoh salah. Semua aset sesudahnya harus mengikuti dokumen itu.

Pakai satu arah yang dipilih untuk semuanya, supaya semua gambar terlihat dibuat oleh tangan yang sama. Kerjakan menurut prioritas, karena P1 saja sudah harus bisa dipakai.

### P1: logo → `public/brand/`

| File | Ukuran | Catatan |
|---|---|---|
| `mark.svg` | viewBox 0 0 64 64 | Terbaca di 16 px |
| `mark-left.svg`, `mark-right.svg` | viewBox 0 0 64 64 | Paruh kiri dan kanan `mark.svg`, dipotong tepat di x = 32. Ditumpuk harus sama persis dengan mark utuh |
| `mark-mono.svg` | viewBox 0 0 64 64 | Satu warna, `fill="currentColor"` |
| `wordmark.svg` | tinggi viewBox 64 | Kata HALF, huruf sudah jadi path |
| `lockup.svg` | tinggi viewBox 64 | Mark dan wordmark berdampingan |
| `icon-192.png`, `icon-512.png` | persegi | Latar penuh |
| `icon-maskable-512.png` | 512 × 512 | Isi penting di dalam lingkaran tengah 80% |
| `apple-touch-icon.png` | 180 × 180 | Tanpa transparansi, sudut persegi |

SVG ditulis sebagai vektor sungguhan. Jangan membungkus gambar bitmap dalam SVG.

### P1: landing page → `public/landing/`

| File | Ukuran | Isi |
|---|---|---|
| `hero-wide.webp` | 2400 × 1350 | Dua mahasiswa duduk berhadapan di meja kafe, masing-masing memegang HP, sedang tertawa atau berdebat. **Garis temu tepat di tengah gambar**, sisi kiri didominasi warna kiri dan sisi kanan warna kanan. Sepertiga atas tenang, karena judul akan ditaruh di sana |
| `hero-tall.webp` | 1080 × 1350 | Adegan yang sama, disusun ulang untuk HP, bukan sekadar dipotong. Sepertiga atas tenang |
| `step-split.webp` | 1200 × 1200, transparan | Selembar catatan kuliah terbelah dan masuk ke dua HP |
| `step-talk.webp` | 1200 × 1200, transparan | Dua orang saling membacakan, layar mereka saling membelakangi |
| `step-join.webp` | 1200 × 1200, transparan | Dua HP didorong berdampingan, gambar di layarnya menyatu |
| `proof.webp` | 1600 × 1200, transparan | Tentang uji satu sisi: AI mencoba menjawab dengan satu kartu dan gagal, lalu dengan dua kartu dan berhasil. Gambarkan sebagai permainan, bukan diagram teknis |

Kalau layar HP terlihat di gambar, isi layarnya bentuk sederhana saja. Tangkapan layar asli akan ditempel lewat kode di bagian lain halaman.

### P1: gambar penutup → `public/art/`

Ini aset terpenting, karena inilah hadiah di akhir sesi.

`merge.webp`, **1280 × 1180**: satu ilustrasi utuh yang dipotong kode di x = 640. HP kiri menampilkan paruh kiri, HP kanan paruh kanan.

- Terdiri dari **5 pita mendatar, masing-masing setinggi 236 px**. Tiap soal membuka satu pita dari atas.
- Satu sesi berisi 3 sampai 5 soal, jadi **3 pita teratas saja harus sudah terlihat selesai**. Begitu juga 4 pita.
- Separuhnya harus bikin penasaran: di tiap pita ada benda atau tokoh yang baru masuk akal kalau kedua sisi bertemu.
- Di tengah tiap pita ada area tenang 480 × 140 px, karena kode menulis nama konsep di sana dalam empat bahasa.
- Jangan taruh detail kecil dalam jarak 24 px dari x = 640. Bingkai HP akan menutup bagian itu secara visual.

### P2: layar aplikasi → `public/art/`

Semuanya transparan. Lebar tampil sekitar 340 px, jadi bentuknya harus sederhana.

| File | Ukuran | Dipakai saat |
|---|---|---|
| `lobby-left.webp`, `lobby-right.webp` | 1080 × 900 | Menunggu siap. Satu orang di tiap file, menghadap ke arah pasangannya |
| `solved-left.webp`, `solved-right.webp` | 1080 × 900 | Jawaban benar. Dua tangan *high-five* yang bertemu di garis temu |
| `time-up.webp` | 1080 × 720 | Waktu habis. Santai, tidak menghakimi |
| `paused.webp` | 1080 × 720 | Pasangan terputus. Kursi kosong dan minuman yang masih utuh, misalnya |
| `finished.webp` | 1080 × 900 | Ringkasan akhir, dua orang yang puas |

### P2: untuk dibagikan → `public/brand/`

| File | Ukuran | Catatan |
|---|---|---|
| `og.png` | 1200 × 630 | Boleh berisi teks: logo dan "Half the notes each, the whole lesson together." |
| `devpost-thumbnail.png` | 1500 × 1000 | Rasio 3:2, di bawah 5 MB. Harus jelas saat dikecilkan jadi 300 px |

## 7. Aturan untuk semua gambar

- **Tanpa teks di dalam gambar**, kecuali logo dan `og.png`. Situs ini berbahasa Inggris, Indonesia, Mandarin, dan Arab. Catatan kuliah digambar sebagai garis dan bentuk, bukan huruf palsu.
- **Kiri tetap kiri.** Gambar tidak akan dibalik untuk bahasa Arab, karena kiri dan kanan berarti posisi HP.
- **Tokohnya konsisten.** Dua orang yang sama muncul di semua gambar. Mahasiswa Asia Tenggara, baju sehari-hari. Buat lembar rujukan tokoh dulu di `design/characters.png`, lalu pakai sebagai acuan.
- Tangan berjari lima, HP berukuran wajar, tidak ada anggota tubuh tambahan.
- Tidak meniru gaya seniman tertentu yang masih hidup, dan tidak ada merek lain di gelas, laptop, atau HP.
- **Ukuran file:** hero maksimal 300 KB, `merge.webp` 250 KB, aset lain 100 KB.
- Kalau alat gambar tidak bisa menghasilkan ukuran persisnya, buat lebih besar lalu potong dan kecilkan. Jangan memperbesar gambar kecil.
- Untuk aset transparan, **periksa saluran alfanya**: sudut gambar harus benar-benar bernilai alfa 0. Latar putih atau pola kotak-kotak bukan transparansi.

## 8. Batas kerja

- Bekerja di branch `assets`. Jangan menyentuh `main`, `src/`, `test/`, `package.json`, atau `public/icon.svg`.
- Hanya menulis ke `design/`, `public/brand/`, `public/landing/`, dan `public/art/`.
- Jangan menaruh kunci atau token di mana pun.
- Kalau alat gambar tidak tersedia, **berhenti dan katakan**. Jangan menggantinya dengan ilustrasi SVG seadanya.
- Catat tiap gambar di `design/ASSET_LOG.md`: nama file, alat atau model, dan prompt akhirnya. Lomba mewajibkan pemakaian AI dijelaskan.

## 9. Dianggap selesai kalau

- [ ] `design/BRAND.md` ada, dan kelima uji merek lolos pada aset final, bukan hanya di papan arah.
- [ ] Semua file P1 ada, dengan nama dan ukuran persis seperti tabel.
- [ ] `mark.svg` masih dikenali di 16 px, di atas terang dan gelap.
- [ ] `mark-left.svg` dan `mark-right.svg` yang ditumpuk sama dengan `mark.svg`.
- [ ] `merge.webp` sudah dicoba dipotong di x = 640 dan dipotong setinggi 3, 4, dan 5 pita. Hasilnya disimpan di `design/check-merge.png`.
- [ ] Transparansi dan ukuran file sudah diperiksa dengan skrip, bukan dilihat mata.
- [ ] Satu lembar berisi semua aset di `design/overview.png`, dan semuanya terlihat satu keluarga.
