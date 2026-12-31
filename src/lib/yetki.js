// Kullanıcı yetkileri: hangi menü gizli, hangisi yalnız görünür, hangisi değiştirilir. Mehmet Karadeniz, 2026-2027
// kullanicilar/{uid}.yetki = { menü: 'yok' | 'gor' | 'yaz' }. Alan yoksa kişi her şeyi değiştirir (eski kayıtlar böyle).
// kullanicilar/{uid}.alanlar = yazabildiği ayar alanları; firestore.rules bunu denetler. İkisi birlikte yazılır (setUserYetki).

// [anahtar, ad, yazdığı ayar alanları]. bak (Yedek): yüklenen yedek bütün alanları değiştirir.
// Yeni menü ya da yeni ayar alanı eklenince burası da güncellenir; sınırlı kullanıcının kaydı yeniden kaydedilmelidir.
export const MENULER = [
  ['news', 'Manşet', ['mods']],
  ['duy', 'Duyuru', ['anns']],
  ['fsa', 'Öne çıkan', ['fsa', 'mods']],
  ['al', 'Acil', ['al']],
  ['mods', 'Modüller', ['mods', 'offered', 'rssList', 'city', 'fx', 'fxOn']],
  ['sd', 'Özel günler', ['sd']],
  ['thm', 'Tema ve renkler', ['theme', 'bg', 'c1', 'c2', 'c3', 'design', 'dsgBak', 'mods', 'sideOrder']],
  ['lay', 'Düzen', ['mods', 'sideOrder', 'stripId', 'autoFlow']],
  ['gen', 'Genel', ['name', 'logo', 'logoId', 'slogan', 'nmMode', 'nmPre', 'nmPost', 'nmWe']],
  ['bak', 'Yedek', null],
]

// Sınırlı kullanıcıda kayıtta olmayan menü (sonradan eklenmiş) gizlidir.
export const seviye = (yetki, k) => (yetki ? yetki[k] || 'yok' : 'yaz')
export const hepsi = (s) => Object.fromEntries(MENULER.map(([k]) => [k, s]))
// Her menü 'yaz' ise sınır yoktur: null
export const sadelestir = (yetki) => (!yetki || MENULER.every(([k]) => yetki[k] === 'yaz') ? null : Object.fromEntries(MENULER.map(([k]) => [k, seviye(yetki, k)])))

// Yazabildiği ayar alanları; null = sınırsız, [] = hiçbiri. rev her yayında değişir.
export function yazilirAlanlar(yetki) {
  if (!yetki || seviye(yetki, 'bak') === 'yaz') return null
  const a = []
  MENULER.forEach(([k, , l]) => { if (l && seviye(yetki, k) === 'yaz') l.forEach((x) => { if (a.indexOf(x) < 0) a.push(x) }) })
  return a.length ? ['rev'].concat(a) : []
}
// Yayın: sunucudaki ayarın üstüne yalnız izinli alanlar yazılır.
export function izinliBirlestir(sunucu, taslak, alanlar) {
  const o = { ...sunucu }
  alanlar.forEach((k) => { if (k in taslak) o[k] = taslak[k]; else delete o[k] })
  return o
}
export function yetkiOzeti(yetki) {
  if (!sadelestir(yetki)) return 'Her şeyi değiştirir'
  const say = (s) => MENULER.filter(([k]) => seviye(yetki, k) === s).length, y = say('yaz'), g = say('gor')
  return [y && y + ' menüyü değiştirir', g && g + ' menüyü görür'].filter(Boolean).join(', ') || 'Hiçbir menü açık değil'
}

// Tahta yetkileri (v2.86): [izin, ad, açıklama]. Hangi komutu açtığı tahta/yetkili.js IZIN_KOMUT'ta; tahta da denetler.
export const TAHTA_IZINLERI = [
  ['gor', 'Tahtaları ve durumlarını görsün'],
  ['kilitle', 'Kilitlesin'],
  ['ac', 'Açsın', 'Süreyi kendisi seçer'],
  ['mesaj', 'Mesaj göndersin'],
  ['ekran', 'Ekranı karartsın, uyandırsın'],
  ['guc', 'Yeniden başlatsın, kapatsın'],
  ['baslat', 'Kapalı tahtayı başlatsın'],
  ['kayit', 'Açılış kaydını görsün', 'Kim, ne zaman, nasıl açtı'],
]
// Sırası sabit, bilinmeyen izin atılır. Herhangi bir izin "görsün"ü de açar.
export const tahtaIzinTemiz = (l) => { const s = TAHTA_IZINLERI.map((x) => x[0]).filter((k) => (l || []).includes(k)); return s.length && s[0] !== 'gor' ? ['gor'].concat(s) : s }
// "Görsün" kapanınca hepsi kapanır.
export const tahtaIzinDegis = (l, k, acik) => (acik ? tahtaIzinTemiz(l.concat(k)) : k === 'gor' ? [] : l.filter((x) => x !== k))
export const tahtaIzinOzeti = (l) => (!l.length ? 'Tahtaları göremez' : l.length === 1 ? 'Yalnız görür' : l.length === TAHTA_IZINLERI.length ? 'Listedeki her şeyi yapar' : 'Görür, ' + (l.length - 1) + ' işlem yapar')
export const panoKapali = (yetki) => !!yetki && MENULER.every(([k]) => seviye(yetki, k) === 'yok')
