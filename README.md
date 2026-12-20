# KABAURIA Kaos Tambang – Katalog & Portal Affiliate (V3.8)

Situs statis (GitHub Pages) untuk toko kaos tambang KABAURIA, Timika. Backend memakai **Supabase** (Auth, Postgres + RLS, Storage). Tidak ada server sendiri.

- Pelanggan: melihat katalog, memesan beberapa produk sekaligus, cek status pesanan, memberi ulasan.
- Affiliate: dibuat admin, bisa memantau pesanan/komisi dan mengunduh stok gambar untuk diposting.
- Admin: mengelola produk, stok, pesanan, affiliate, komisi, ulasan, banner, dan pengaturan.

> Lokasi toko: Jln. Hasanuddin, Timika. Kontak WhatsApp admin: 082394830290.

---

## 1. Isi repo

| File | Fungsi |
|---|---|
| `index.html` | Tampilan dan gaya (katalog, dashboard affiliate, dashboard admin, semua jendela/modal) |
| `app.js` | Seluruh logika aplikasi, tersambung ke Supabase |
| `config.js` | Isi URL + anon key Supabase milik Anda (jangan ditimpa saat update) |
| `supabase/schema.sql` | Database lengkap untuk project **baru** (sudah memuat semua pembaruan di bawah) |
| `supabase/update_*.sql` | Pembaruan bertahap untuk database yang **sudah berjalan** |
| `supabase/reset_orders.sql` | Mengosongkan semua transaksi (pesanan, komisi, payout) agar mulai dari 0 |
| `.nojekyll` | Agar GitHub Pages menyajikan file apa adanya |

Format `config.js`:
```js
window.KABAURIA_CONFIG = {
  SUPABASE_URL: 'https://xxxxxxxx.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOi...'
};
```
Anon key boleh publik (data dijaga RLS). **Jangan pernah** memakai `service_role key` di GitHub.

---

## 2. Pemasangan pertama kali

1. **Supabase**: buat project (region Singapore). Di **SQL Editor** jalankan seluruh isi `supabase/schema.sql`.
2. **Akun admin**: Authentication → Users → *Add user* (centang Auto Confirm). Lalu jalankan:
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'EMAIL_ADMIN@contoh.com';
   ```
3. **Matikan "Confirm email"**: Authentication → Sign In / Providers → Email. Wajib agar akun affiliate buatan admin langsung bisa login.
4. **Kunci API**: Project Settings → API → salin Project URL dan anon public key ke `config.js`.
5. **GitHub**: buat repo, unggah `index.html`, `app.js`, `config.js`, `.nojekyll`, `README.md`, folder `supabase`.
6. **GitHub Pages**: Settings → Pages → Deploy from a branch → `main` / root. Alamat: `https://USERNAME.github.io/NAMA-REPO/`.
7. Supabase → Authentication → URL Configuration → isi **Site URL** dengan alamat di atas.

## 3. Memperbarui versi (database sudah berjalan)

Urutan yang aman setiap ada pembaruan:
1. Jalankan file SQL baru di Supabase SQL Editor (jika ada). Semuanya aman dijalankan ulang.
2. Unggah `app.js` dan `index.html` terbaru ke GitHub (timpa).
3. Buka situs lalu tekan **Ctrl+F5** (di HP: tutup tab, buka lagi) agar cache lama hilang.

Urutan SQL jika memperbarui dari database lama (lewati yang sudah pernah dijalankan):

| Urutan | File | Fitur |
|---|---|---|
| 1 | `update_username.sql` | Login affiliate memakai username + password |
| 2 | `update_package_received.sql` | Status paket diterima |
| 3 | `update_stock_images.sql` | Stok gambar untuk affiliate (Foto asli / Mock up) |
| 4 | `update_order_tracking.sql` | Halaman Cek pesanan pelanggan + ubah metode bayar |
| 5 | `update_multi_order.sql` | Total pesanan (banyak produk dalam satu pesanan) |
| 6 | `update_cod.sql` | Pembayaran COD |
| 7 | `update_order_ready.sql` | Model status pesanan terbaru (admin bebas mengubah status) |
| 8 | `update_affiliate_readonly.sql` | Affiliate hanya memantau (tidak bisa mengubah status) |
| 9 | `update_reviews.sql` | Ulasan pelanggan |
| 10 | `update_banners.sql` | Banner beranda (maks. 5 gambar) |
| 11 | `update_attrs.sql` | Atribut kaos (V3.6) |
| 12 | `update_comingsoon.sql` | Kolom coming soon (V3.7, lalu diganti jenis penjualan) |
| 13 | `update_terjual.sql` | Jumlah terjual manual (V3.7) |
| 14 | `update_assets_rpc.sql` | Simpan stok gambar lewat fungsi admin (V3.7) |
| 15 | `update_saletype.sql` | Jenis penjualan Ready/Pre Order/Coming Soon (V3.8) |

`update_order_status.sql` sudah digantikan oleh `update_order_ready.sql`. Setelah menjalankan SQL, bila muncul pesan *"Could not find the function ..."*, jalankan `notify pgrst, 'reload schema';` lalu muat ulang situs.

---

## 4. Alamat (mode URL)

| Alamat | Tujuan |
|---|---|
| `/` | Katalog pelanggan |
| `/?ref=KODE` | Katalog dengan atribusi affiliate (link referral) |
| `/?page=affiliate` | Langsung ke login/dashboard affiliate |
| `/?page=admin` | Langsung ke login/dashboard admin |

Atribusi referral hanya berlaku pada sesi browser yang sama (tidak lintas sesi).

---

## 5. Alur pelanggan

1. **Beranda**: banner bergeser otomatis (jika admin mengisinya), tombol *Total pesanan* dan *Cek status pesanan*, lokasi toko.
2. **Katalog**: seluruh kartu produk bisa ditekan. Foto berbentuk persegi, bisa digeser jika lebih dari satu.
3. **Pesan produk**: pilih variasi dan jumlah (sesuai stok). Variasi tampil dalam satu baris yang bisa digeser. Produk lain bisa ditambah dengan menutup jendela dan memilih produk berikutnya.
4. **Total pesanan**: keranjang tersimpan di browser (`localStorage`), tidak hilang saat jendela ditutup. Bar melayang di bawah menampilkan ringkasan.
5. **Deskripsi kaos** (di bawah *Total*): baris terlipat; tekan untuk membuka. Berisi tab atribut (mis. Model kaos, Sablon, Ketebalan) dengan nama, deskripsi, dan gambar.
6. **Buat pesanan**: isi nama, nomor HP/WhatsApp, alamat, catatan, dan metode pembayaran (QRIS, transfer, tunai, atau COD). Harga dan stok dihitung server, bukan browser.
7. **Konfirmasi lewat WhatsApp**: setelah pesanan dibuat, pelanggan diarahkan mengirim pesan ke admin berisi **nomor pesanan + nama**, disertai bukti pembayaran bila perlu.
8. **Cek pesanan**: masukkan nomor pesanan + nomor HP untuk melihat status. Metode pembayaran masih bisa diubah sampai pesanan selesai.
9. **Ulasan**: pelanggan bisa mengirim teks/foto + nama. Ulasan tampil setelah disetujui admin (2 baris, bergeser ke samping). Setelah kirim muncul "Terima kasih atas ulasan anda!".
10. Tombol kembali di HP kembali ke tampilan sebelumnya di dalam situs, tidak langsung keluar halaman.

## 6. Alur status pesanan (hanya admin yang mengubah)

Admin memilih status lewat menu **Aksi** di daftar pesanan. Urutan:

| Status | Efek |
|---|---|
| Menunggu konfirmasi | Awal. Tidak ada efek stok/komisi |
| Pesanan ready | **Stok berkurang** |
| Dibayar | Stok tetap berkurang |
| Pesanan diterima | **Komisi affiliate masuk** |
| Dibatalkan | Stok **dikembalikan**, komisi tidak diberikan |

Admin bebas pindah antar status. Jika status dimundurkan, stok dan komisi menyesuaikan otomatis (koreksi/pembalikan komisi dicatat). Admin juga dapat mengubah metode pembayaran pelanggan. Affiliate hanya **memantau** status.

## 7. Komisi

- Komisi hanya terbentuk saat status **Pesanan diterima**.
- Prioritas aturan: komisi khusus affiliate → komisi per produk → default (Pengaturan).
- Jenis: nominal tetap per pcs atau persentase harga. Dihitung per item pesanan.
- Perubahan aturan tidak mengubah komisi pesanan lama.
- Payout (transfer komisi) dicatat admin di menu Affiliate; riwayat ada di Pengaturan.

## 8. Alur affiliate

1. Admin membuat akun di menu *Affiliate → + Tambah affiliate* (nama, username, password, kode referral). Affiliate tidak bisa mendaftar sendiri.
2. Affiliate login di tab *Dashboard affiliate* (atau `?page=affiliate`) dengan username + password.
3. Dashboard (hanya-baca): pesanan dari link referral, status, komisi.
4. **Stok gambar**: foto per produk, dibagi *Foto asli* dan *Mock up*, untuk diunduh dan diposting di media sosial. Unduhan memakai resolusi asli (tidak diperkecil).
5. Alur kerja affiliate: **posting → beli → cuan**. Syarat membeli 1 pcs, keuntungan Rp10.000/pcs, tanpa stok barang.

(Username disimpan di Supabase Auth sebagai email tersembunyi `nama+username@...`; basisnya diatur lewat `AFFILIATE_EMAIL_BASE`.)

## 9. Alur admin

Dashboard admin memiliki menu: Produk, Stok, Affiliate, Pesanan, Komisi, Metode pembayaran, Ulasan, Pengaturan.

### Produk
- Tambah/edit: nama, kategori, harga, jenis/model, deskripsi, 1–5 foto, variasi + stok, komisi khusus, stok gambar affiliate, dan **atribut kaos** (lihat 10).
- Variasi dikelompokkan; tiap variasi bisa punya foto sendiri.

### Pengaturan
- **Komisi default** (nominal/persentase).
- **Atribut kaos** (maks. 3, diketik manual).
- **Banner beranda** (maks. 5 gambar).
- Ganti password admin dan riwayat payout.

### Ulasan
Ulasan baru berstatus menunggu. Admin dapat **Setujui**, **Sembunyikan**, **Edit** (kapan saja, termasuk yang sudah disetujui), atau **Hapus**.

## 10. Atribut kaos (V3.6)

Tujuannya admin tidak mengetik deskripsi berulang di tiap produk.

1. **Pengaturan → Atribut kaos**: maksimal 3 atribut, semuanya opsional.
   - Ketik **nama atribut** (mis. "Model kaos", "Sablon", "Ketebalan") lalu *Simpan nama*.
   - Tambah **pilihan** untuk tiap atribut: nama (mis. Oversize, DTF, Cotton Combed 24s), deskripsi teks, dan 1 gambar.
2. **Tambah/Edit produk**: tiap atribut berupa dropdown, admin memilih **satu** pilihan atau mengosongkannya.
3. **Pelanggan**: di jendela Pesan produk, di bawah *Total*, muncul "Deskripsi kaos" yang terlipat. Tab atribut menampilkan nama, deskripsi, dan gambar besar (tidak perlu ditekan untuk diperbesar).
4. Mengubah deskripsi/gambar sebuah pilihan di Pengaturan otomatis mengubah semua produk yang memakainya. Menghapus pilihan membuatnya hilang dari produk terkait.

## 11. Banner beranda

- Pengaturan → Gambar banner beranda: unggah hingga 5 gambar.
- Setiap gambar otomatis dipotong rasio **16:7** dari titik tengah, diperkecil ke 800×350.
- Gambar tengah berhenti 11 detik (tanpa zoom), lalu berputar pelan. Foto otomatis dipotong rasio 5:3 (1200×720 piksel). Jika belum ada banner, kotak "Selamat Datang" lama ditampilkan.

## 12. Gambar dan kecepatan

- Semua gambar tersimpan di Supabase Storage bucket `media` (publik-baca, hanya admin yang bisa unggah).
- Foto produk/varian diunggah dua versi: **asli** (maks. 1200/1600 px) dan **thumbnail 50%** (`*_t.jpg`). Kartu katalog memakai thumbnail; saat gambar diperbesar dipakai yang asli.
- Untuk produk lama, thumbnail dibuat otomatis di latar belakang saat admin membuka situs (sekali per pembukaan halaman).
- Stok gambar affiliate tidak pernah diperkecil.

---

## 13. Keamanan

- RLS aktif di semua tabel; fungsi sensitif memakai `security definer` dan `set search_path = public`.
- Harga, stok, dan komisi dihitung di server (RPC), bukan dari browser.
- Data pelanggan (nama/HP/alamat) hanya terbaca admin. Affiliate hanya melihat nama dan ringkasan pesanan.
- Hanya admin yang bisa mengubah status, stok, komisi, dan mengunggah media.
- Password dikelola Supabase Auth.

## 14. Reset data

Untuk memulai pesanan dari 0 (stok tidak diubah): jalankan `supabase/reset_orders.sql` di SQL Editor. Hati-hati: tindakan ini **tidak bisa dibatalkan**.

## 15. Pemecahan masalah

| Gejala | Penyebab / solusi |
|---|---|
| "Belum tersambung ke Supabase" | `config.js` belum benar |
| "Could not find the function ..." | SQL pembaruan belum dijalankan; jalankan lalu `notify pgrst, 'reload schema';` |
| Fitur baru tidak muncul | Cache; tekan Ctrl+F5, atau tutup dan buka lagi tab di HP |
| COD tidak terlihat | Aktifkan COD di menu Metode pembayaran + jalankan `update_cod.sql` |
| Atribut/banner gagal disimpan | `update_attrs.sql` / `update_banners.sql` belum dijalankan |
| Gambar lambat | Buka situs sebagai admin sekali agar thumbnail produk lama dibuat |
| Affiliate tidak bisa login | "Confirm email" di Supabase belum dimatikan |

## 16. Riwayat versi singkat

- **V3.4**: konfirmasi WhatsApp (nomor pesanan + nama), ajakan affiliate, lokasi dan kontak di footer, tema emas.
- **V3.5**: stok gambar affiliate, foto persegi, kartu bisa ditekan, Cek pesanan, Total pesanan, COD, status pesanan oleh admin, affiliate hanya memantau, ulasan, banner beranda, thumbnail otomatis.
- **V3.6**: atribut kaos (maks. 3, diketik manual di Pengaturan, dipilih di produk).
- **V3.7**: coming soon, jumlah terjual manual, loader animasi, banner 7:5 (1200×720, jeda 11 detik tanpa zoom).
- **V3.8**: tab Ready Stok / Pre Order / Coming Soon di link pelanggan (jenis penjualan per produk), foto kelompok untuk semua sub varian di form produk.
