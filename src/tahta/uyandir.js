// Kilit-Pano: kapalı tahtayı uzaktan başlatma (Wake-on-LAN), saf mantık. Mehmet Karadeniz, 2026-2027
// Panel paketi kendisi gönderemez: aynı okulda, aynı alt ağda, o an açık bir tahta gönderir. Kilitli tahta 'uyandir' komutuyla
// (kilit 1.0.46+), yalnız betikli tahta "wol" ziliyle (betik 2.9.0+, betikOkul.js); ikisi birbirini de başlatabilir.
// MAC adresi ve ağ ayar.aglar = { kimlik: { mac, ag, wol } } içinde saklanır (tahta kapalıyken gerekir). Kimlik: kilitlide
// tahtaId, betiklide '<okul>--<tahta>'.
import { AZAMI_UYANDIR, macGecerli } from './protokol.js'

export const BASLATMA_MS = 180000   // bu sürede bağlanmayan tahta "yanıt vermedi" sayılır

// '10.42.46.244/26' → '10.42.46.192/26'. Geçersizse null.
export function agAdresi(cidr) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(cidr || '')
  if (!m || m.slice(1, 5).some((x) => +x > 255) || +m[5] < 1 || +m[5] > 32) return null
  const boy = 2 ** (32 - m[5]), n = m.slice(1, 5).reduce((a, x) => a * 256 + +x, 0), t = Math.floor(n / boy) * boy
  return [24, 16, 8, 0].map((k) => Math.floor(t / 2 ** k) % 256).join('.') + '/' + +m[5]
}

const cevir = (g) => (g && macGecerli(g.mac) ? { mac: g.mac, ag: agAdresi(g.ip), wol: g.wol || null } : null)

// Bağlı tahtaların kayıttan farklı bilgileri (yazılacaklar). IP'nin son hanesi değişince yazılmaz; henüz bilinmeyen
// alan (açılışta ağ gelmeden) kayıtlı değeri silmez.
export function agFarki(liste, durumlar, kayitli = {}) {
  const f = {}
  for (const { id } of liste) {
    const d = durumlar[id], y = d && d.durum === 'bağlı' ? cevir(d.ag) : null, e = kayitli[id]
    if (!y) continue
    const ayniKart = e && e.mac === y.mac, son = { mac: y.mac, ag: y.ag || (ayniKart && e.ag) || null, wol: y.wol || (ayniKart && e.wol) || null }
    if (!son.ag || !son.wol) continue
    if (!e || e.mac !== son.mac || e.ag !== son.ag || e.wol !== son.wol) f[id] = son
  }
  return f
}

// Tek tahta uzaktan başlatılabilir mi? { gonderen, mac } ya da { sebep }: bilinmiyor | desteksiz | gonderen-yok
// Aynı ağda açık tahta yoksa (v2.78) başka ağdakiler dener: { gonderen, digerleri, mac, deneme: true }. Paket Ethernet yayınıdır, IP'ye
// bakmaz; iki ağ aynı switch hattındaysa ulaşır, VLAN ya da yönlendirici ayırıyorsa ulaşmaz. Her ağdan bir gönderen, en çok 3.
export function baslatilabilir(t, liste, durumlar, aglar = {}) {
  const k = aglar[t.id]
  if (!k || !macGecerli(k.mac) || !k.ag) return { sebep: 'bilinmiyor' }
  if (k.wol === 'destek-yok') return { sebep: 'desteksiz' }
  const acik = liste.filter((x) => { const d = durumlar[x.id]; return x.id !== t.id && x.okul === t.okul && d && d.durum === 'bağlı' && d.ag && agAdresi(d.ag.ip) })
  const agi = (x) => agAdresi(durumlar[x.id].ag.ip), g = acik.find((x) => agi(x) === k.ag)
  if (g) return { gonderen: g.id, mac: k.mac }
  const biri = acik.filter((x, i) => acik.findIndex((y) => agi(y) === agi(x)) === i).slice(0, 3).map((x) => x.id)
  return biri.length ? { gonderen: biri[0], digerleri: biri.slice(1), mac: k.mac, deneme: true } : { sebep: 'gonderen-yok' }
}

// Birçok tahta: gönderen başına bir komut. { isler: [{ gonderen, idler, macler }], olmayan: [{ id, sebep }], deneme: [id] }
export function baslatmaPlani(hedefler, liste, durumlar, aglar = {}) {
  const isler = [], olmayan = [], deneme = []
  for (const t of hedefler) {
    const r = baslatilabilir(t, liste, durumlar, aglar)
    if (r.sebep) { olmayan.push({ id: t.id, sebep: r.sebep }); continue }
    if (r.deneme) deneme.push(t.id)
    for (const gonderen of [r.gonderen, ...(r.digerleri || [])]) {
      let is = isler.find((x) => x.gonderen === gonderen && x.idler.length < AZAMI_UYANDIR)
      if (!is) isler.push(is = { gonderen, idler: [], macler: [] })
      is.idler.push(t.id); is.macler.push(r.mac)
    }
  }
  return { isler, olmayan, deneme }
}

// Betikli tahtalar kilitlilerle aynı plana girer: { liste, durumlar } eki. l: [{ tahta, kimlik, okul, ad, destekli, acik }]
export function betikEkle(l, aglar = {}) {
  const durumlar = {}
  for (const x of l) if (x.acik === true && x.destekli) durumlar[x.kimlik] = { durum: 'bağlı', ag: { ip: aglar[x.kimlik] ? aglar[x.kimlik].ag : null } }
  return { liste: l.map((x) => ({ id: x.kimlik, okul: x.okul, ad: x.ad, betik: x.tahta })), durumlar }
}

export const SEBEP_YAZI = {
  bilinmiyor: 'Ağ bilgisi yok: tahta güncellendikten sonra bir kez açılıp panelde görünmeli',
  desteksiz: 'Ağ kartı uzaktan başlatmayı desteklemiyor',
  'gonderen-yok': 'Okulda açık tahta yok: önce birini elle açın',
}

// 'gonderen-yok' için ayrıntı (v2.67)
export function agAciklama(t, liste, durumlar, aglar = {}) {
  const k = aglar[t.id]
  if (!k || !k.ag) return null
  const acik = liste.filter((x) => x.id !== t.id && x.okul === t.okul && durumlar[x.id] && durumlar[x.id].durum === 'bağlı')
    .map((x) => ({ ad: x.ad, ag: durumlar[x.id].ag ? agAdresi(durumlar[x.id].ag.ip) : null }))
  if (acik.some((x) => x.ag === k.ag)) return null
  if (!acik.length) return 'Bu tahtanın ağı: ' + k.ag
  return 'Bu tahtanın ağı: ' + k.ag + '. Açık tahtalar başka ağda: ' + acik.slice(0, 4).map((x) => x.ad + ' (' + (x.ag || 'ağı bilinmiyor') + ')').join(', ') + (acik.length > 4 ? ' ve ' + (acik.length - 4) + ' tahta' : '')
}
