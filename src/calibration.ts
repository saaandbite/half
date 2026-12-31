import type { Fact, Part, Question } from "./pipeline/types.ts";

/**
 * Hand-written questions with a known verdict, taken from the paper trials.
 * The one-sided test has to agree with these before its verdicts on
 * generated questions can be trusted.
 */
const card = (side: "A" | "B", ...texts: string[]): Fact[] =>
  texts.map((t, i) => ({ id: `${side}${i + 1}`, text: t.replace(/^★ /, ""), twist: t.startsWith("★ ") }));
const number = (id: string, label: string, key: string): Part => ({ id, label, type: "number", options: [], key: [key] });

const krsColumns = ["NIM", "KodeMK", "NamaMhs", "NamaMK", "SKS", "Nilai", "Prodi", "Kaprodi"];
const krsTable = "Tabel KRS(NIM, KodeMK, NamaMhs, NamaMK, SKS, Nilai, Prodi, Kaprodi) dengan kunci (NIM, KodeMK).";
const krsSet = (key: string[]): Part => ({ id: "p1", label: "Kolom yang tetap di tabel KRS (berhenti di 2NF, jangan lanjut ke 3NF)", type: "set", options: krsColumns, key });

export const calibration: { name: string; shouldPass: boolean; question: Question }[] = [
  {
    // Trial 3 without Kaprodi: solvers holding both cards kept removing it, which is a 3NF step.
    // The Prodi fact is also reworded, since it could be read as KodeMK → Prodi.
    name: "2NF, trial 4",
    shouldPass: true,
    question: {
      kind: "concept",
      prompt: "Tabel KRS diubah ke bentuk 2NF. Kolom mana yang tetap berada di tabel KRS?",
      cardA: card("A", krsTable.replace(", Kaprodi", ""), "★ SKS dicatat per pengambilan, karena mahasiswa akselerasi bisa mengambil versi 2 atau 3 SKS."),
      cardB: card("B", "Ketergantungan: NIM → NamaMhs. KodeMK → NamaMK.", "★ Ada mahasiswa double degree. Untuk setiap mata kuliah yang diambil, tiap mahasiswa memilih sendiri prodi mana yang menerima nilainya."),
      parts: [{ ...krsSet(["NIM", "KodeMK", "SKS", "Nilai", "Prodi"]), options: krsColumns.filter((c) => c !== "Kaprodi") }],
      explanation: "NamaMhs dan NamaMK bergantung pada sebagian kunci, jadi pindah. SKS (A2) dan Prodi (B2) bergantung pada seluruh kunci.",
      keyFacts: ["A1", "A2", "B1", "B2"],
      sourceQuote: "",
    },
  },
  {
    name: "elasticity, trial 2",
    shouldPass: true,
    question: {
      kind: "calculation",
      prompt: "Kantin menaikkan harga es kopi. Berapa elastisitas harganya, dan apakah laba kantin naik?",
      cardA: card("A", "Harga naik dari Rp10.000 ke Rp12.000 per gelas.", "★ Biaya bahan per gelas Rp6.000."),
      cardB: card("B", "Penjualan turun dari 120 ke 90 gelas per hari.", "Pakai metode titik tengah."),
      parts: [number("p1", "Elastisitas harga, dengan tanda minus, dua desimal", "-1,57"), { id: "p2", label: "Apakah laba harian naik?", type: "yesno", options: [], key: ["yes"] }],
      explanation: "Jumlah −30/105 = −28,57%, harga 2.000/11.000 = 18,18%, elastisitas −1,57. Laba 120 × 4.000 = 480.000 menjadi 90 × 6.000 = 540.000.",
      keyFacts: ["A1", "A2", "B1", "B2"],
      sourceQuote: "",
    },
  },
  {
    name: "TCP loss, trial 4",
    shouldPass: true,
    question: {
      kind: "process",
      prompt: "Klien mengirim beberapa segmen ke server. Berapa nomor ACK terakhir dari server, dan berapa byte yang harus dikirim ulang klien?",
      cardA: card("A", "Sambungan sudah terbuka. Klien mengirim empat segmen berurutan tanpa jeda.", "S1 mulai di seq=1001 berisi 200 byte, S2 berisi 300 byte, S3 berisi 100 byte, S4 berisi 250 byte."),
      cardB: card("B", "Server memakai ACK kumulatif dan menyimpan segmen yang datang tidak urut.", "★ Segmen ketiga tidak pernah sampai. Segmen lain sampai semua."),
      parts: [number("p1", "Nomor ACK terakhir dari server", "1501"), number("p2", "Jumlah byte yang dikirim ulang", "100")],
      explanation: "S3 mulai di 1001 + 200 + 300 = 1501 dan hilang (B2), jadi server terus mengirim ACK=1501. Karena S4 disimpan (B1), hanya 100 byte S3 yang dikirim ulang.",
      keyFacts: ["A2", "B1", "B2"],
      sourceQuote: "",
    },
  },
  {
    // The prompt gives away that a segment is lost, and the middle of three is the obvious guess.
    name: "TCP loss, trial 3",
    shouldPass: false,
    question: {
      kind: "process",
      prompt: "Klien mengirim beberapa segmen ke server. Berapa nomor ACK yang dikirim server setelah menerima segmen terakhir, dan segmen mana yang harus dikirim ulang?",
      cardA: card("A", "Sambungan sudah terbuka. Klien mengirim tiga segmen berurutan tanpa jeda.", "S1 mulai di seq=1001 berisi 200 byte, S2 berisi 300 byte, S3 berisi 100 byte."),
      cardB: card("B", "Server memakai ACK kumulatif. Server menerima segmen yang mulai di seq=1001 dan segmen yang mulai di seq=1501.", "★ Segmen di antara keduanya tidak pernah sampai."),
      parts: [number("p1", "Nomor ACK terakhir dari server", "1201"), number("p2", "Seq awal segmen yang dikirim ulang", "1201"), number("p3", "Ukuran segmen yang dikirim ulang, dalam byte", "300")],
      explanation: "S2 mulai di 1001 + 200 = 1201 dan hilang (B2), jadi server terus mengirim ACK=1201 dan klien mengirim ulang 300 byte dari seq 1201.",
      keyFacts: ["A2", "B1", "B2"],
      sourceQuote: "",
    },
  },
  {
    name: "2NF, trial 2",
    shouldPass: false,
    question: {
      kind: "concept",
      prompt: "Tabel KRS diubah ke bentuk 2NF. Kolom mana yang tetap berada di tabel KRS?",
      cardA: card("A", krsTable),
      cardB: card("B", "Ketergantungan: NIM → NamaMhs, Prodi. KodeMK → NamaMK, SKS. Prodi → Kaprodi."),
      parts: [krsSet(["NIM", "KodeMK", "Nilai"])],
      explanation: "Semua kolom lain bergantung pada sebagian kunci.",
      keyFacts: ["A1", "B1"],
      sourceQuote: "",
    },
  },
  {
    name: "elasticity, trial 1",
    shouldPass: false,
    question: {
      kind: "calculation",
      prompt: "Kantin menaikkan harga es kopi. Berapa elastisitas harganya, dan apa jenis permintaannya?",
      cardA: card("A", "Harga naik dari Rp10.000 ke Rp12.000, penjualan turun dari 120 ke 90 gelas per hari.", "Elastisitas = persentase perubahan jumlah dibagi persentase perubahan harga, dihitung dari nilai awal."),
      cardB: card("B", "Permintaan elastis jika nilai mutlak elastisitas lebih dari 1, inelastis jika kurang dari 1."),
      parts: [number("p1", "Elastisitas harga, dengan tanda minus, dua desimal", "-1,25"), { id: "p2", label: "Jenis permintaan", type: "choice", options: ["elastis", "inelastis", "elastis uniter", "inelastis sempurna"], key: ["elastis"] }],
      explanation: "−25% / 20% = −1,25, jadi elastis.",
      keyFacts: ["A1", "A2", "B1"],
      sourceQuote: "",
    },
  },
  {
    name: "TCP handshake, trial 2",
    shouldPass: false,
    question: {
      kind: "process",
      prompt: "Klien membuka sambungan TCP lalu mengirim data. Lengkapi nomor ACK yang hilang.",
      cardA: card("A", "Klien mengirim SYN dengan seq=100.", "Setelah SYN-ACK, klien mengirim ACK. Setelah data, server mengirim ACK."),
      cardB: card("B", "Server mengirim SYN-ACK dengan seq=300, ack=101.", "Klien mengirim data 50 byte dengan seq=101."),
      parts: [number("p1", "Nomor ACK dari klien untuk SYN-ACK", "301"), number("p2", "Nomor ACK dari server untuk data", "151")],
      explanation: "300 + 1 = 301 dan 101 + 50 = 151.",
      keyFacts: ["A2", "B1", "B2"],
      sourceQuote: "",
    },
  },
];
