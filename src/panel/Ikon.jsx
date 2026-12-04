// Panel simgeleri: renkli emoji yerine sade çizgi simgeler (currentColor). Mehmet Karadeniz, 2026-2027
const P = {
  manset: 'M4 5h13v14H6a2 2 0 0 1-2-2V5zM17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5M8 16h3',
  duyuru: 'M4 10v4h3l6 4V6L7 10H4zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11',
  yildiz: 'M12 4l2.4 5 5.4.7-4 3.7 1 5.4L12 16.2 7.2 18.8l1-5.4-4-3.7 5.4-.7L12 4z',
  acil: 'M12 4L3 19h18L12 4zM12 10v4M12 16.5v.5',
  ayar: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 13.5l1.6 1.2-1.8 3.1-1.9-.6a7 7 0 0 1-1.6.9L15.3 20h-3.6l-.4-1.9a7 7 0 0 1-1.6-.9l-1.9.6L6 14.7l1.6-1.2a7 7 0 0 1 0-1.9L6 10.4l1.8-3.1 1.9.6a7 7 0 0 1 1.6-.9L11.7 5h3.6l.4 1.9a7 7 0 0 1 1.6.9l1.9-.6 1.8 3.1-1.6 1.2a7 7 0 0 1 0 1.9z',
  okul: 'M3 20h18M5 20V10l7-5 7 5v10M9 20v-5h6v5M12 9.5v.5',
  tema: 'M12 4a8 8 0 1 0 0 16c1 0 1.5-.7 1.5-1.5 0-.9-.8-1.3-.8-2.2 0-.9.7-1.6 1.6-1.6H17a3 3 0 0 0 3-3C20 7.3 16.4 4 12 4zM8 11.5h.01M10.5 8h.01M14.5 8h.01',
  modul: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  duzen: 'M4 5h16v14H4zM4 10h16M10 10v9',
  takvim: 'M4 6h16v14H4zM4 10h16M8 4v4M16 4v4',
  yedek: 'M4 7h16v4H4zM5 11v8h14v-8M10 15h4',
  kisiler: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c1.8.8 3 2.6 3 5.5',
  tahta: 'M3 5h18v11H3zM8 20h8M12 16v4',
  ay: 'M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z',
  gunes: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  baglanti: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  goz: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  tv: 'M3 7h18v12H3zM8 3l4 4 4-4',
  cikis: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  kilit: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
}
export function Ikon({ ad, boy = 22 }) {
  return (
    <svg className="p-ikon" viewBox="0 0 24 24" width={boy} height={boy} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[ad] || P.modul} />
    </svg>)
}
