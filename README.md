# lyric-viz

Lirik lagu yang sedang diputar di **Spotify (Windows)** tampil sebagai animasi kata per kata, sinkron dengan lagu, di dua layar: monitor dan laptop.

Dibuat oleh **[HanifHawari](https://github.com/HanifHawari)**.

## Bahasa & teknologi

- **Python**: helper yang membaca lagu dari Spotify dan mengambil lirik dari [lrclib.net](https://lrclib.net)
- **TypeScript + React**: tampilan animasi (Vite, Tailwind CSS)
- **HTML & CSS**: animasi 3D

## Kebutuhan

- Windows 10 / 11 dan Spotify: aplikasi desktop, atau Spotify yang di-install sebagai aplikasi dari browser Brave
- Python 3.11+
- Node.js 20.19+
- Google Chrome atau Microsoft Edge

## Instalasi (sekali saja)

Buka PowerShell di folder project:

```powershell
cd helper
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd ..\web
npm install
npm run build
cd ..\helper
.\.venv\Scripts\python.exe lyric.py install
```

Setelah itu tutup PowerShell dan buka lagi supaya perintah `lyric` dikenali.

## Cara pakai

1. Buka PowerShell, ketik `lyric`.
2. Putar lagu di Spotify. Jendela lirik terbuka sendiri: satu di monitor, satu di laptop. Kalau cuma ada satu layar, jendelanya dibelah dua.
3. Selesai: ketik `lyric off`.

| Perintah | Fungsi |
|---|---|
| `lyric` | nyalakan |
| `lyric off` | matikan |
| `lyric restart` | nyalakan ulang |
| `lyric status` | cek nyala atau mati |

Tombol di jendela lirik:

| Tombol | Fungsi |
|---|---|
| `]` / `[` | lirik lebih cepat / lebih lambat (kalau tidak pas dengan lagu) |
| `0` | reset ke waktu normal |
| `N` | ganti ke animasi berikutnya |
| `F11` / `Alt+F4` | keluar fullscreen / tutup jendela |

Lirik diambil dari lrclib.net saat lagu diputar, jadi perlu internet untuk lagu yang baru pertama kali diputar.
