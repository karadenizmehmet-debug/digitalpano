// Mehmet Karadeniz, 2026-2027
// Ekran yansıtma (kilit 1.0.59): CastHop tahtaya arkada kurulur; kurulana kadar tahta ayrıntısında nedeni yazar.
const YAZI = {
  kuruluyor: 'Ekran yansıtma kuruluyor. Bitince tahtada Yansıt düğmesi çıkar.',
  internet: 'Ekran yansıtma kurulamadı: tahta Pardus deposundan indiremedi. Yeniden başlayınca kendisi dener.',
  bagimlilik: 'Ekran yansıtma kurulamadı: gereken paketler bulunamadı. Önce Güncelleme > Pardus\'u güncelle, sonra tahtayı yeniden başlat.',
  cakisma: 'Ekran yansıtma kurulmadı: kurulum başka bir programı kaldıracaktı.',
  mimari: 'Ekran yansıtma bu tahtanın işlemcisinde çalışmaz.',
  'paket-yok': 'Ekran yansıtma kurulamadı: paketi eksik.',
}
export const yansitYazi = (d) => (typeof d === 'string' && Object.hasOwn(YAZI, d) ? YAZI[d] : null)
