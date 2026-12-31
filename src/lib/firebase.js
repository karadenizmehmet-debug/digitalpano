import { initializeApp } from 'firebase/app'
import { OKULA_OZEL, adresSahibi, bosKimlik, cfgIdOf, imageRefs, okulBul, okulFromPath, replaceRefs } from './okul.js'
import { sadelestir, yazilirAlanlar } from './yetki.js'
import { yankiKutusu } from './yanki.js'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection, onSnapshot, setDoc, updateDoc, getDoc, getDocFromCache, getDocFromServer, deleteDoc, runTransaction, query, where, limit, getDocs, getDocsFromServer, deleteField } from 'firebase/firestore'
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged, updateProfile } from 'firebase/auth'

// Web yapılandırması gizli değildir (güvenlik Firestore kurallarındadır).
// API anahtarını Google Cloud > Credentials'tan kendi alan adınıza kısıtlayın.
const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyB9mFJzlFR-Bm87jn9WbzHlVu-_kzdN1c4',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'digitalpano-84947.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'digitalpano-84947',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:598372381865:web:d124ed651a6ba0955a65b8',
}

const app = initializeApp(cfg)
// Ayarlar cihazda saklanır: internet kesilse ya da ekran yeniden başlasa son ayarlarla açılır
let db
// Çok sekmeli önbellek: panel ve pano aynı tarayıcıda birlikte açık olabilir. Ağ engelliyse uzun yoklamaya otomatik geçer.
try { db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }), experimentalAutoDetectLongPolling: true }) }
catch { db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true }) }
const auth = getAuth(app)
// Hangi okul: adres yolundan (digitalpano-84947.web.app/okul2). Kök = ana okul (config/pano).
const BASE = import.meta.env.BASE_URL || '/'
export const OKUL = okulFromPath(location.pathname, BASE)
// Ayar belgesi kimliği: App açılışta okulDinle ile adresten bulup okulAyarla ile yazar (adres sonradan değişmiş olabilir).
export let CFG_ID = cfgIdOf(OKUL)
export const okulAyarla = (id) => { CFG_ID = id }
export const schoolUrl = (yol) => location.origin + BASE + (yol || '')
const ref = () => doc(db, 'config', CFG_ID)

// Canlı dinleme: panelden yayınlanınca pano anında güncellenir.
// cb(data|null, { fromCache }) — fromCache=false: ayarlar sunucudan doğrulandı (panelin yazması ancak bundan sonra güvenli)
export const listenConfig = (cb) => onSnapshot(ref(), { includeMetadataChanges: true },
  (s) => cb(s.exists() ? s.data() : null, { fromCache: s.metadata.fromCache }),
  (e) => console.warn('Firestore:', e.message))
// Haber başlıkları (config/haber): scripts/haber.mjs yazar, pano canlı dinler.
export const listenNews = (cb) => onSnapshot(doc(db, 'config', 'haber'),
  (s) => { const d = s.exists() ? s.data() : null; cb(d && Array.isArray(d.items) ? d.items.filter((x) => typeof x === 'string' && x) : []) },
  (e) => console.warn('Firestore haber:', e.message))
// Sunucudan tek seferlik doğrulanmış okuma (önbellek değil). Panel yalnızca bundan sonra düzenlemeye açılır.
export const fetchServerConfig = async () => { const s = await getDocFromServer(ref()); return s.exists() ? s.data() : null }
// Bir okulun ayarları, sunucudan tek seferlik (Kilit-Pano ders saatlerini tahtalara gönderirken bir kez okur).
export const okulAyariOku = async (id) => { const s = await getDocFromServer(doc(db, 'config', id)); return s.exists() ? s.data() : null }
export const saveConfig = (data) => setDoc(ref(), JSON.parse(JSON.stringify(data)))
// Google ile giriş: önce açılır pencere; tarayıcı engellerse sayfa yönlendirmesine geçer.
export const loginGoogle = async () => {
  const p = new GoogleAuthProvider()
  p.setCustomParameters({ prompt: 'select_account' })
  try { return await signInWithPopup(auth, p) }
  catch (e) { if (/popup-blocked|operation-not-supported/.test(e.code || '')) return signInWithRedirect(auth, p); throw e }
}
getRedirectResult(auth).catch(() => {})

// Yönetici: firestore.rules içindeki admin() listesiyle AYNI olmalı.
export const ADMINS = ['j9o0PbL1OHQfxgX4wDrdf1G1qXj2']
export const isAdmin = (u) => !!u && ADMINS.includes(u.uid)

// Yetki kayıtları (kullanicilar/{uid}): durum = bekliyor | onayli | red. Durumu yalnızca yönetici değiştirir.
const uref = (uid) => doc(db, 'kullanicilar', uid)
// cb(kayıt|null, fromCache). Hata olursa { durum: 'hata' } döner.
export const listenMe = (uid, cb) => onSnapshot(uref(uid), { includeMetadataChanges: true },
  (s) => cb(s.exists() ? s.data() : null, s.metadata.fromCache),
  (e) => cb({ durum: 'hata', msg: e.code || e.message }, false))
export const requestAccess = (u) => setDoc(uref(u.uid), { durum: 'bekliyor', ad: u.displayName || '', eposta: u.email || '', foto: u.photoURL || '', zaman: Date.now() })
export const listenUsers = (cb, onErr) => onSnapshot(collection(db, 'kullanicilar'),
  (s) => cb(s.docs.map((d) => ({ uid: d.id, ...d.data() }))),
  (e) => { console.warn('Firestore kullanicilar:', e.message); if (onErr) onErr(e.code || e.message) })
export const setUserStatus = (uid, durum, extra) => updateDoc(uref(uid), { durum, karar: Date.now(), ...(extra || {}) })
export const setUserSchools = (uid, okullar) => updateDoc(uref(uid), { okullar })
// Menü yetkileri (lib/yetki.js). alanlar'ı firestore.rules denetler; sınırsızda iki alan da silinir.
export const yetkiAlanlari = (yetki) => {
  const y = sadelestir(yetki), a = yazilirAlanlar(y)
  return { yetki: y || deleteField(), alanlar: a || deleteField() }
}
// Tahta yetkisi (v2.86): kişinin kendi anahtarı, imzalı izin belgesi ve göreceği tahtalar; null ise ikisi de silinir.
export const setUserTahta = (uid, tahtaYetki, tahtaListe, alanlar) => updateDoc(uref(uid), { ...alanlar, tahtaYetki: tahtaYetki || deleteField(), tahtaListe: tahtaListe || deleteField() })
export const setUserTahtaListe = (uid, tahtaListe) => updateDoc(uref(uid), { tahtaListe })
export const setUserYetki = (uid, yetki) => updateDoc(uref(uid), yetkiAlanlari(yetki))

// Okul listesi (okullar/{ayar belgesi kimliği}): { ad, yol, zaman }. Herkes okur, yalnızca yönetici yazar.
export const listenSchools = (cb) => onSnapshot(collection(db, 'okullar'),
  (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
  (e) => { console.warn('Firestore okullar:', e.message); cb([]) })
// Adresteki okulun kimliğini bulur: cb(id); bu adreste okul yoksa cb(''). Liste önbellekten de gelir (internetsiz açılış).
export function okulDinle(cb) {
  if (!OKUL) { cb('pano'); return () => {} }
  return onSnapshot(collection(db, 'okullar'), { includeMetadataChanges: true }, (s) => {
    const id = okulBul(s.docs.map((d) => ({ id: d.id, ...d.data() })), OKUL)
    if (id || !s.metadata.fromCache) cb(id)
  }, (e) => console.warn('Firestore okullar:', e.message))
}
const okullariOku = async () => (await getDocsFromServer(collection(db, 'okullar'))).docs.map((d) => ({ id: d.id, ...d.data() }))
// Okulun adresini değiştirir; belge kimliği aynı kalır, eski adres kapanır.
export async function setSchoolPath(id, yol) {
  const l = await okullariOku(), o = l.find((x) => x.id === id), s = adresSahibi(l, yol, id)
  if (!o) throw new Error('Okul bulunamadı.')
  if (s) throw new Error('Bu adresi ' + s.ad + ' kullanıyor.')
  await updateDoc(doc(db, 'okullar', id), { yol })
}
// Ayardaki görsellerin kopyasını yeni kimlikle kaydeder ve ayarı onlara bağlar (biri silinince öbür okul etkilenmesin).
async function gorselleriKopyala(cfg) {
  const map = {}
  let n = 0
  for (const old of imageRefs(cfg)) {
    const v = await loadImage(old)
    if (!v) continue
    const nid = 'c' + Date.now().toString(36) + (n++).toString(36)
    await saveImage(nid, v)
    map[old] = nid
  }
  return replaceRefs(cfg, map)
}
// Kopyalanacak okulun ayarı, görselleri kopyalanmış olarak (v2.61). Ayar belgesine yazmaz; panel sonucu taslağa alır.
export async function kopyaAyar(id) {
  const c = await okulAyariOku(id)
  if (!c) throw new Error('Bu okulun kayıtlı ayarı bulunamadı.')
  OKULA_OZEL.forEach((k) => { delete c[k] })   // kullanılmayacak logo boşuna kopyalanmasın
  return gorselleriKopyala(c)
}
// Yeni okul: kaynak okulun ayarları kopyalanır (görseller de kopyalanır; biri silinince öbürü etkilenmesin), ad değişir, logo gelmez.
export async function createSchool(yol, ad, srcId) {
  const l = await okullariOku(), id = bosKimlik(l.map((x) => x.id), yol)
  if (adresSahibi(l, yol) || (await getDocFromServer(doc(db, 'config', id))).exists()) throw new Error('Bu adreste zaten bir okul var.')
  let src = null
  if (srcId) { const s = await getDocFromServer(doc(db, 'config', srcId)); src = s.exists() ? s.data() : null }
  // Ana okul listede yoksa adıyla birlikte bir kez kaydedilir (diğer okullardan bakınca da adı görünsün)
  if (!(await getDocFromServer(doc(db, 'okullar', 'pano'))).exists()) {
    const m = srcId === 'pano' ? src : (await getDocFromServer(doc(db, 'config', 'pano'))).data()
    await setDoc(doc(db, 'okullar', 'pano'), { ad: (m && m.name) || 'Ana okul', yol: '', zaman: 0 })
  }
  let cfg = src ? JSON.parse(JSON.stringify(src)) : { mods: [], sd: [], al: { on: false } }
  delete cfg.logoId; delete cfg.logo  // logo okula özeldir; yeni okul logosuz başlar
  cfg = await gorselleriKopyala(cfg)
  cfg.name = ad
  cfg.rev = Date.now()
  if (cfg.al) cfg.al = { ...cfg.al, on: false }  // acil duyuru yeni okula taşınmasın
  await setDoc(doc(db, 'config', id), cfg)
  await setDoc(doc(db, 'okullar', id), { ad, yol, zaman: Date.now() })
  return id
}
export const removeSchool = async (id) => { await deleteDoc(doc(db, 'okullar', id)); await deleteDoc(doc(db, 'config', id)) }
export const removeUser = (uid) => deleteDoc(uref(uid))
export const logout = () => signOut(auth)
export const setDisplayName = (name) => updateProfile(auth.currentUser, { displayName: name })
export const onUser = (cb) => onAuthStateChanged(auth, cb)

// Görseller ayrı belgelerde tutulur (images/{id}); ayar belgesi 1 MB sınırına takılmasın diye.
const imgCache = new Map()
export async function loadImage(id) {
  if (imgCache.has(id)) return imgCache.get(id)
  // Görsel kimlikleri değişmez (yeni görsel = yeni kimlik): önce yerel önbellek, yoksa sunucu.
  // Böylece gece yenilemesinde görseller tekrar okunmaz, Firestore kotası harcanmaz.
  let s = null
  try { s = await getDocFromCache(doc(db, 'images', id)) } catch (e) { s = null }
  if (!s || !s.exists()) s = await getDoc(doc(db, 'images', id))
  const v = s.exists() ? s.data().src : ''
  imgCache.set(id, v)
  return v
}
export const saveImage = (id, src) => { imgCache.set(id, src); return setDoc(doc(db, 'images', id), { src }) }
export const removeImage = (id) => { imgCache.delete(id); return deleteDoc(doc(db, 'images', id)) }

// Tahta Kilit: tahta listesi (yalnızca yönetici okur/yazar). Kumanda trafiği Firestore'a gitmez.
const tahtaRef = () => doc(db, 'yonetim', 'tahtalar')
export const listenTahtalar = (cb, onErr) => onSnapshot(tahtaRef(),
  (s) => cb(s.exists() && Array.isArray(s.data().tahtalar) ? s.data().tahtalar : []),
  (e) => onErr && onErr(e.code || e.message))
export const tahtalariOku = async () => { const s = await getDocFromServer(tahtaRef()); return s.exists() && Array.isArray(s.data().tahtalar) ? s.data().tahtalar : [] }
export const saveTahtalar = (tahtalar) => setDoc(tahtaRef(), { tahtalar: JSON.parse(JSON.stringify(tahtalar)) })

// Sağlık ölçümleri (v2.85.1): okul başına tek belge, yalnız yönetici. Panel açılışında ve sekmeye dönünce bir okuma, ölçüm başına bir yazma; dinleyici yok.
const saglikRef = (okul) => doc(db, 'yonetim', 'saglik-' + okul)
export const saglikOku = async (okul) => { const s = await getDocFromServer(saglikRef(okul)); return (s.exists() && s.data().olcum) || {} }
export const saglikYaz = (okul, olcum) => setDoc(saglikRef(okul), { olcum }, { merge: true })

// Tahta Kilit: yönetim ayarları (iptal listeleri, son öğretmen numaraları, yönetici şifre özeti) — yalnızca yönetici
const ayarRef = () => doc(db, 'yonetim', 'ayarlar')
export const tahtaAyarOku = async () => { const s = await getDocFromServer(ayarRef()); return s.exists() ? s.data() : {} }
const ayarYanki = yankiKutusu()
export const listenTahtaAyar = (cb, onErr) => ayarYanki.dinle(cb, (al) => onSnapshot(ayarRef(), (s) => al(s.exists() ? s.data() : {}), (e) => onErr && onErr(e.code || e.message)))
// Ayarlar tek belgede: iki cihaz aynı anda yazarsa (ör. onay + iptal) biri ötekini ezmesin diye işlem (transaction) içinde güncellenir.
// fn(güncelAyar) → yeni ayar (ya da hata fırlatır). Döndürülen değer fn'in ikinci dönüşü değil, yazılan ayardır.
export const tahtaAyarIslem = async (fn) => {
  const yeni = await runTransaction(db, async (tx) => {
    const s = await tx.get(ayarRef())
    const y = JSON.parse(JSON.stringify(await fn(s.exists() ? s.data() : {})))
    tx.set(ayarRef(), y)
    return y
  })
  ayarYanki.yay(yeni)
  return yeni
}
// Öğretmen başvuruları (öğretmen sayfası /ac yazar; yalnızca yönetici listeler ve karar verir)
// Yalnızca bekleyen ve onaylı başvurular, en çok 300 (sahte başvuru seli okuma kotasını tüketmesin)
export const listenBasvurular = (cb, onErr) => onSnapshot(query(collection(db, 'basvurular'), where('durum', 'in', ['bekliyor', 'onayli']), limit(300)),
  (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => onErr && onErr(e.code || e.message))
export const basvurulariOku = async () => (await getDocsFromServer(query(collection(db, 'basvurular'), where('durum', '==', 'onayli'), limit(300)))).docs.map((d) => d.data())
export const basvuruGuncelle = (id, alanlar) => updateDoc(doc(db, 'basvurular', id), alanlar)
// Davetle eklenen öğretmen (yönetici yazar): kayıt basvurular'a, şifreli paket davetler'e. Telefon paketi okuyunca siler.
export const basvuruOlustur = (id, alanlar) => setDoc(doc(db, 'basvurular', id), alanlar)
export const davetYaz = (id, belge) => setDoc(doc(db, 'davetler', id), belge)
export const davetSil = (id) => deleteDoc(doc(db, 'davetler', id))
export const listenDavetler = (cb, onErr) => onSnapshot(query(collection(db, 'davetler'), limit(300)),
  (s) => cb(new Set(s.docs.map((d) => d.id))), (e) => onErr && onErr(e.code || e.message))

// Kilitsiz (yalnız betikli) okul, v2.19: imzalı okul paketi ve tahtaların yazdığı sonuçlar.
// Tahta paketi açılışta bir kez okur; sonucu yalnız paketi uyguladığında yazar.
export const betikPaketOku = async (okul) => { const s = await getDocFromServer(doc(db, 'betikPaket', okul)); return s.exists() ? s.data() : null }
export const betikPaketYaz = (okul, alanlar) => setDoc(doc(db, 'betikPaket', okul), alanlar)
// Kilitsiz tahtayı panelden siler (v2.24): sonucu ve tahtaya özel paketi. Tahta açılınca okul paketini uygularsa yeniden görünür.
export const betikTahtaSil = async (kimlik) => { await deleteDoc(doc(db, 'betikDurum', kimlik)); await deleteDoc(doc(db, 'betikPaket', kimlik)); await deleteDoc(doc(db, 'betikPaket', kimlik + '--ad')) }
export const betikDurumlari = async (okul) => (await getDocs(query(collection(db, 'betikDurum'), where('okul', '==', okul), limit(200)))).docs.map((d) => d.data())
