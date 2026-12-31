// Kullanıcılar'dan tahta yetkisi verme / kaldırma (v2.86). Mehmet Karadeniz, 2026-2027
// Yetki vermek panel anahtarıyla imza ister; kaldırmak istemez (iptal listesi tahtalara Tahtalar açıkken gider).
import { basvurulariOku, setUserTahta, tahtaAyarIslem, tahtaAyarOku, tahtalariOku } from '../../lib/firebase.js'
import { kasaAc } from '../../tahta/kasa.js'
import { acikAnahtar, kasaCoz } from '../../tahta/onay.js'
import { tahtaYetkiYap, yetkiliIptalEt, yetkiliListesi, yetkiliNoAl } from '../../tahta/panelYetki.js'
import { hatirlaOku, kasaOku } from './yardim.js'

// Bu cihazdaki panel anahtarı; hatırlanmıyorsa parolası sorulur. Vazgeçilirse null.
async function panelGizli(dlg) {
  if (!kasaOku()) throw new Error('Bu cihazda panel anahtarı yok. Önce Tahtalar bölümünü açıp anahtar yedeğini yükleyin.')
  let p = hatirlaOku()
  if (!p) {
    const r = await dlg.form({ baslik: 'Panel anahtarı', metin: 'Tahta yetkisi panel anahtarıyla imzalanır.', tamam: 'Devam', alanlar: [{ ad: 'p', tur: 'sifre', etiket: 'Parola', zorunlu: true }] })
    if (!r) return null
    p = r.p
  }
  try { return kasaCoz(await kasaAc(kasaOku(), p)).gizli } catch (e) { throw new Error('Panel anahtarının parolası yanlış.') }
}

// Önce eski belge iptal edilir, sonra yenisi yazılır: yarıda kalırsa kişi yetkisiz kalır, fazla yetkiyle değil.
// alanlar: aynı yazmada değişecek öteki kullanıcı alanları (okullar, durum). false: vazgeçildi.
export async function tahtaYetkiVer({ u, okullar, izinler, dlg, alanlar = {} }) {
  const gizli = await panelGizli(dlg)
  if (!gizli) return false
  const [liste, once, basvurular] = await Promise.all([tahtalariOku(), tahtaAyarOku(), basvurulariOku()])
  if (once.panelAcik !== acikAnahtar(gizli)) throw new Error('Bu cihazdaki anahtar bu panelin değil.')
  let no
  const ayar = await tahtaAyarIslem((a) => { const r = yetkiliNoAl(a, u.tahtaYetki && u.tahtaYetki.no); no = r.no; return r.ayar })
  await setUserTahta(u.uid, tahtaYetkiYap({ no, ad: u.ad || u.eposta, okullar, izinler }, gizli), yetkiliListesi(liste, ayar, basvurular, okullar, izinler), alanlar)
  return true
}
export async function tahtaYetkiKaldir({ u, alanlar = {} }) {
  const no = u.tahtaYetki && u.tahtaYetki.no
  if (no) await tahtaAyarIslem((a) => yetkiliIptalEt(a, no))
  await setUserTahta(u.uid, null, null, alanlar)
}
