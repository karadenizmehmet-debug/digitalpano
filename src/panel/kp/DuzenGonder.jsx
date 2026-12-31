// Kilit-Pano: masaüstü düzenini bütün okullara gönder ve tahtaya özel düzen modu (v2.89). Mehmet Karadeniz, 2026-2027
import { useState } from 'react'
import { betikDurumlari, betikPaketOku, betikPaketYaz, tahtaAyarIslem } from '../../lib/firebase.js'
import { DUZEN_MOD_AD, duzenModuOku, duzenOzelMod, duzenYazi, kayitliDuzen } from '../../tahta/betik.js'
import { betikPaketYap, durumCoz, paketKimligi, zilCal } from '../../tahta/betikOkul.js'
import { duzenDagit, duzenKaynaklari, kilitliHedefler, kilitsizPlani, tahtaModuYaz } from '../../tahta/duzenDagit.js'
import { tarih, useDiyalog } from './ortak.jsx'

export const DUZEN_MOD_ACIKLAMA = {
  kilitli: 'Simgeler sürüklenemez. Silinen kısayol tahta açılınca geri gelir.',
  sabit: 'Simgeler taşınabilir, tahta açılınca kayıtlı yerine döner.',
  pasif: 'Düzene dokunulmaz. Kayıtlı düzen silinmez.'
}
// idler: kilit kimlikleri (kilitsiz tahtada kilitKimligi). Kapalı tahta sonradan öğrenir.
export function useDuzenModu({ ayar, okul, say }) {
  const dlg = useDiyalog()
  return async (idler, ad) => {
    const ilk = duzenOzelMod(ayar, idler[0]), ayni = idler.every((id) => duzenOzelMod(ayar, id) === ilk)
    const mod = await dlg.sec({ baslik: ad + ': masaüstü düzeni', tamam: 'Kaydet', etiket: idler.length > 1 ? 'Seçilen tahtalarda' : 'Bu tahtada', deger: ayni && ilk ? ilk : 'okul', metin: 'Tahta yeniden başlayınca geçerli olur. Kapalı tahta açılınca öğrenir.',
      secenekler: [{ deger: 'okul', ad: 'Okul ayarı (' + DUZEN_MOD_AD[duzenModuOku(ayar, okul)] + ')', alt: 'Ayarlar > Masaüstü düzeni değişince bu tahta da değişir.' }, ...Object.keys(DUZEN_MOD_AD).map((m) => ({ deger: m, ad: DUZEN_MOD_AD[m], alt: DUZEN_MOD_ACIKLAMA[m] }))] })
    if (!mod) return
    try { await tahtaAyarIslem((a) => tahtaModuYaz(a, idler, mod)); say('✓ ' + ad + ', masaüstü düzeni: ' + (mod === 'okul' ? 'okul ayarı' : DUZEN_MOD_AD[mod]) + '. Yeniden başlayınca geçerli olur.') } catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
}

// Hangi düzen gitsin (v2.89.1): tek kayıt varsa yalnız onay, birden çoksa seçim. Dönen: kayıt ya da null.
export function useDuzenSec({ ayar, schools, say }) {
  const dlg = useDiyalog()
  return async (baslik, metin) => {
    const l = duzenKaynaklari(ayar, schools)
    if (!l.length) { say('Henüz düzen alınmadı. Bir tahtanın ayrıntısından "Düzeni bu tahtadan al" deyin.'); return null }
    if (l.length === 1) return (await dlg.onay({ baslik, tamam: 'Gönder', metin: duzenYazi(l[0].kayit) + '. ' + metin })) ? l[0].kayit : null
    const i = await dlg.sec({ baslik, tamam: 'Gönder', metin, etiket: 'Hangi düzen?', deger: '0', secenekler: l.map((x, n) => ({ deger: String(n), ad: duzenYazi(x.kayit), alt: [x.okullar.join(', '), x.kayit.zaman && tarih(x.kayit.zaman) + (n ? '' : ' · en son alınan')].filter(Boolean).join(' · ') })) })
    return i === null ? null : l[Number(i)].kayit
  }
}
export const duzenSatirYazi = (ayar, schools) => { const l = duzenKaynaklari(ayar, schools); return l.length > 1 ? 'Hangi düzen olduğu sorulur (' + l.length + ' kayıtlı düzen)' : l.length ? duzenYazi(l[0].kayit) : '' }

const zarfSurum = (p) => { try { return JSON.parse(p.zarf).govde.surum || 0 } catch (e) { return 0 } }
// tumu: bütün okulların kilitli tahtaları. Kilitsizler okul okul Firestore'dan bir kez okunur (tahta başına 1 okuma).
export function useDuzenDagit({ ayar, kasa, schools, okul, tumu, say, yukle }) {
  const dlg = useDiyalog(), [surer, setSurer] = useState(false)
  const kilitsizGonder = async (o, kayit) => {
    const betikler = (await betikDurumlari(o)).map(durumCoz).filter(Boolean), okulPaket = zarfSurum(await betikPaketOku(o))
    const p = kilitsizPlani(tumu, o, betikler, ayar.tahtaMod, okulPaket), giden = {}
    if (!p.hedefler.length) return { sayi: 0, anlik: 0, eski: p.eski }
    for (const x of p.ayri ? p.hedefler : [null]) {
      const kimlik = paketKimligi(o, x && x.tahta), surum = (x ? zarfSurum(await betikPaketOku(kimlik)) : okulPaket) + 1, zaman = Date.now()
      await betikPaketYaz(kimlik, await betikPaketYap({ okul: o, tahta: x ? x.tahta : null, surum, duzen: kayit.duzen, zaman }, kasa.gizli))
      giden[kimlik] = { surum, zaman, yazi: 'masaüstü düzeni' }
    }
    await tahtaAyarIslem((a) => ({ ...a, betikGonderim: { ...(a.betikGonderim || {}), ...giden } }))
    const z = await zilCal(o, p.hedefler.map((x) => x.tahta))
    return { sayi: p.hedefler.length, anlik: Object.values(z).filter(Boolean).length, eski: p.eski }
  }
  const gonder = async () => {
    const kayit = kayitliDuzen(ayar, okul), uygun = schools.filter((s) => /^[a-z0-9-]{1,45}$/.test(s.id)), mod = ayar.tahtaMod || {}
    if (!kayit) return say('Henüz düzen alınmadı. Bir tahtanın ayrıntısından "Düzeni bu tahtadan al" deyin.')
    const r = await dlg.form({ baslik: 'Masaüstü düzeni gönderilsin mi?', tamam: 'Gönder',
      metin: 'Gidecek düzen: ' + duzenYazi(kayit) + '. Seçilen okulların kayıtlı düzeni de bu olur. Deneme tahtası yoktur, hepsine gider. Simgeler tahta yeniden başlayınca yerleşir; öğretmen dosyaları silinmez. Pasif tahta düzeni saklar, uygulamaz.',
      alanlar: [
        { ad: 'okullar', tur: 'kutular', etiket: 'Okullar', zorunlu: true, deger: uygun.map((s) => s.id), secenekler: uygun.map((s) => ({ deger: s.id, ad: s.ad, alt: kilitliHedefler(tumu, [s.id], mod).length + ' kilitli tahta · ' + (kayitliDuzen(ayar, s.id) ? 'şimdiki: ' + duzenYazi(kayitliDuzen(ayar, s.id)) : 'düzeni yok') })) },
        { ad: 'tur', tur: 'kutular', etiket: 'Hangi tahtalara?', zorunlu: true, deger: ['kilitli', 'kilitsiz'], secenekler: [
          { deger: 'kilitli', ad: 'Kilitli tahtalar', alt: 'Bu panel açıkken bağlanan tahta alır; ders açıksa kilitlenince uygular.' },
          { deger: 'kilitsiz', ad: 'Kilitsiz (betikli) tahtalar', alt: 'Açık olan hemen, kapalı olan açılınca alır.' }] }] })
    if (!r) return
    setSurer(true); say('Düzen gönderiliyor…')
    let n = 0, anlik = 0, eski = 0; const hata = []
    try {
      const idler = r.tur.includes('kilitli') ? kilitliHedefler(tumu, r.okullar, mod) : []
      await tahtaAyarIslem((a) => duzenDagit(a, { kayit, okullar: r.okullar, kilitliler: idler, zaman: Date.now() }))
      if (r.tur.includes('kilitsiz')) for (const o of r.okullar) {
        try { const s = await kilitsizGonder(o, kayit); n += s.sayi; anlik += s.anlik; eski += s.eski } catch (e) { hata.push((schools.find((s) => s.id === o) || { ad: o }).ad) }
      }
      say('✓ ' + r.okullar.length + ' okul.' + (idler.length ? ' ' + idler.length + ' kilitli tahta bağlandıkça alır.' : '') + (n ? ' ' + n + ' kilitsiz tahtanın ' + anlik + ' tanesi şimdi aldı, kalanı açılınca alır.' : '')
        + (eski ? ' ' + eski + ' kilitsiz tahta önce güncellenmeli.' : '') + (hata.length ? ' Kilitsizlere gönderilemeyen okul: ' + hata.join(', ') + '.' : ''))
      if (n && yukle) yukle().catch(() => {})
    } catch (e) { say('Gönderilemedi: ' + (e.code || e.message)) } finally { setSurer(false) }
  }
  return { gonder, surer }
}
