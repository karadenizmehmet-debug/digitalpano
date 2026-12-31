// Kilit-Pano: seçilen kilitli ve betikli tahtalara ortak işler (v2.57). Mehmet Karadeniz, 2026-2027
import { useState } from 'react'
import { tahtaAyarIslem } from '../../lib/firebase.js'
import { ADIMLAR, SIFIR_SECENEK, duzenAktifMi, duzenYazi, kayitliDuzen, okulImleri } from '../../tahta/betik.js'
import { gucGonder, istekGonder, kilitKimligi, mesajGonder } from '../../tahta/betikOkul.js'
import { secimPlani, secimSayi, secimSonucYazi } from '../../tahta/secim.js'
import { YerImleriDuzen } from './TahtaAyar.jsx'
import { useDiyalog } from './ortak.jsx'
import { useDuzenSec } from './DuzenGonder.jsx'

const ZIL_NEDEN = { ulasilamadi: 'ulaşılamadı', 'oturum-yok': 'giriş ekranında', saat: 'saati yanlış', mesgul: 'güncelleme sürüyor', suruyor: 'geri sayım sürüyor', 'yanit-yok': 'yanıt vermedi' }

// Aynı anda en çok n iş
async function sirayla(l, f, n = 4) {
  const k = l.slice(), isci = async () => { while (k.length) await f(k.shift()) }
  await Promise.all(Array.from({ length: Math.min(n, l.length) }, isci))
}

// kilitli: [{ t, d }], betikli: [{ x, ad, acik }] (seçili olanlar). topluGonder: useBetikGonder'den. kapandi: kapatılan betikli tahta kimlikleri.
export function useSecimIsleri({ schools = [], okul, kasa, ayar, say, baglar, topluGonder, kapandi, ekranIsle }) {
  const dlg = useDiyalog(), duzenSec = useDuzenSec({ ayar, schools, say }), [yer, setYer] = useState(null), [surer, setSurer] = useState(false)
  const yap = async (is, kilitli, betikli) => {
    const n = kilitli.length + betikli.length, kac = n + ' tahta' + (kilitli.length && betikli.length ? ' (' + kilitli.length + ' kilitli, ' + betikli.length + ' kilitsiz)' : ''), v = {}, pasif = []
    const bekler = [kilitli.length && 'Kilitli türde açık olan tahta, kilitlenince uygular.', betikli.length && 'Kilitsiz tahta açıksa hemen, kapalıysa açılınca uygular.'].filter(Boolean).join(' ')
    if (is === 'mesaj') {
      v.metin = await dlg.sor({ baslik: kac + ' için mesaj', etiket: 'Mesaj', coksatir: true, max: 500, tamam: 'Gönder', ipucu: 'Tahtada 15 saniye görünür.' })
      if (!v.metin || !v.metin.trim()) return
      v.metin = v.metin.trim().slice(0, 500)
    } else if (is === 'uygula' || is === 'geri') {
      const geri = is === 'geri', sec = geri ? SIFIR_SECENEK : ADIMLAR.map(([deger, ad]) => ({ deger, ad }))
      const r = await dlg.form({ baslik: kac + ': ' + (geri ? 'hangi ayarlar geri alınsın?' : 'hangi ayarlar uygulansın?'), tamam: geri ? 'Geri al' : 'Uygula', metin: bekler,
        alanlar: [{ ad: 'adimlar', tur: 'kutular', etiket: geri ? 'Geri alınacaklar' : 'Ayarlar', deger: [], zorunlu: true, secenekler: sec }] })
      if (!r) return
      v.adimlar = r.adimlar
    } else if (is === 'imler') {
      v.liste = await new Promise((coz) => setYer({ ad: kac, ilk: okulImleri(ayar, okul), coz })); setYer(null)
      if (!v.liste) return
      tahtaAyarIslem((a) => ({ ...a, yerImleri: { ...(a.yerImleri || {}), [okul]: v.liste } })).catch(() => {})
    } else if (is === 'duzen') {
      const kd = kayitliDuzen(ayar, okul)
      if (!kd) return say('Henüz düzen alınmadı. Bir tahtanın ayrıntısından "Düzeni bu tahtadan al" deyin.')
      // Düzeni pasif olan tahta atlanır (okulun ya da tahtanın ayarı)
      const aktif = ({ t, x, ad }) => { const e = duzenAktifMi(ayar, okul, t ? t.id : kilitKimligi(okul, x.tahta)); if (!e) pasif.push({ ad: t ? t.ad : ad, neden: 'düzeni pasif' }); return e }
      kilitli = kilitli.filter(aktif); betikli = betikli.filter(aktif)
      if (!kilitli.length && !betikli.length) return say('Seçilen tahtalarda masaüstü düzeni pasif.')
      const kayit = await duzenSec('Düzen ' + kac + ' için gönderilsin mi?', bekler + ' Simgeler tahta yeniden başlayınca yerine geçer.')
      if (!kayit) return
      v.duzen = kayit.duzen
    } else if (is === 'sistem') {
      if (betikli.length) {
        v.sistemZaman = await dlg.sec({ baslik: kac + ': Pardus güncellensin mi?', tamam: 'Güncelle', deger: 'acilista', etiket: 'Kilitsiz tahtalarda ne zaman yapılsın?', metin: kilitli.length ? 'Kilitli türdeki tahtalar kilitliyken günceller.' : '',
          secenekler: [{ deger: 'acilista', ad: 'Tahta açılırken', alt: 'Ders bölünmez' }, { deger: 'hemen', ad: 'Hemen', alt: 'Açık tahta şimdi başlar, ders sırasında yavaşlayabilir' }] })
        if (!v.sistemZaman) return
      } else if (!(await dlg.onay({ baslik: kac + ': Pardus güncellensin mi?', tamam: 'Güncelle', metin: 'Tahta kilitliyken yapılır, bir saat kadar sürebilir.' }))) return
    } else if (is === 'kapat' || is === 'yeniden-baslat') {
      const k = is === 'kapat'
      if (!(await dlg.onay({ baslik: kac + (k ? ' kapatılsın mı?' : ' yeniden başlatılsın mı?'), tamam: k ? 'Kapat' : 'Yeniden başlat', tehlike: true,
        metin: 'Kaydedilmemiş çalışma kaybolur.' + (betikli.length ? ' Kilitsiz tahtada 1 dakika geri sayım çıkar; ders olup olmadığı buradan görünmez.' : '') + (k ? ' Uzaktan başlatma ayarlı olmayan tahtayı biri gidip açmalı.' : '') }))) return
    }
    const p = secimPlani(is, v, kilitli, betikli), olmayan = [...pasif, ...p.atlanan]
    if (!secimSayi(p)) return say(secimSonucYazi(0, olmayan))
    let tamam = 0, bekleyen = 0
    setSurer(true); say(secimSayi(p) + ' tahtaya gönderiliyor…')
    try {
      await Promise.all([
        sirayla(p.komutlar, async (o) => {
          const b = baglar.current[o.id]
          try { const r = b && await b.komut(o.komut, o.veri); if (r && r.ok) tamam++; else olmayan.push({ ad: o.ad, neden: b ? 'olmadı' : 'bağlı değil' }) } catch (e) { olmayan.push({ ad: o.ad, neden: 'yanıt vermedi' }) }
        }, 12),
        sirayla(p.ziller, async ({ x, ad }) => {
          const o = { okul, tahta: x.tahta, gizli: kasa.gizli }
          const s = await (is === 'mesaj' ? mesajGonder({ ...o, metin: v.metin }) : is === 'karart' || is === 'uyandir' ? istekGonder({ ...o, is }).then((r) => r.sonuc) : gucGonder({ ...o, islem: is })).catch(() => 'hata')
          if (s === 'tamam') { tamam++; if (is === 'kapat') kapandi(x.tahta); if (is === 'karart' || is === 'uyandir') ekranIsle(x, is) } else olmayan.push({ ad, neden: ZIL_NEDEN[s] || 'olmadı' })
        }),
        p.paketler.length && topluGonder(p.paketler).then((r) => { tamam += r.giden.length; bekleyen = r.giden.length - r.anlik; for (const ad of r.olmayan) olmayan.push({ ad, neden: 'gönderilemedi' }) })
      ])
    } finally { setSurer(false) }
    const ayarIsi = ['uygula', 'imler', 'duzen', 'sistem', 'geri'].includes(is)
    say((ayarIsi && tamam ? '✓ ' + tamam + ' tahtaya gönderildi.' + (bekleyen ? ' ' + bekleyen + ' kilitsiz tahta açılınca uygular.' : '') + (olmayan.length ? ' ' + secimSonucYazi(0, olmayan).replace('Hiçbir tahtada olmadı. ', '') : ' Sonucu tahta kartlarında görürsünüz.') : secimSonucYazi(tamam, olmayan)))
  }
  const el = yer && <YerImleriDuzen ad={yer.ad} ilk={yer.ilk} metin="Seçilen tahtaların sık kullanılan siteleri bu listeyle değişir. Liste okulun ayarına da kaydedilir." tamamYazi="Kaydet ve gönder" gonder={(l) => yer.coz(l)} kapat={() => yer.coz(null)} />
  return { yap, surer, el }
}
