// Çoklu okul: adres yolu -> okul, okul -> ayar belgesi. Pano (Windows 7 / Chrome 109) de bunu yükler; yeni JS özelliği kullanma.
const TR = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' }
export const RESERVED = ['assets', 'panel', 'api', 'emoji', 'ac']

// "Karahüyük Ali Akkanat Ortaokulu" -> "karahuyuk-ali-akkanat-ortaokulu"
export const slugify = (s) => String(s || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase()
  .replace(/[çğıöşüâîû]/g, (c) => TR[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
export const validSlug = (s) => typeof s === 'string' && s.length <= 40 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && RESERVED.indexOf(s) < 0

// Ana okul (adres kökü) eski belgeyi kullanır: config/pano. Diğerleri config/pano-<yol>.
export const cfgIdOf = (yol) => (yol ? 'pano-' + yol : 'pano')
// Okulun adresi (okullar/{id}.yol) sonradan değişebilir; belge kimliği (id) hiç değişmez: yetkiler, tahtalar ve yedekler ona bağlı.
// Adres -> okul kimliği; yalnız şimdiki adres açılır, eskisi kapanır. Bulunamazsa ''.
export const okulBul = (liste, yol) => {
  if (!yol) return 'pano'
  const x = (liste || []).filter((o) => o.yol === yol)[0]
  return x ? x.id : ''
}
// Bu adresi kullanan başka okul; yoksa null.
export const adresSahibi = (liste, yol, haricId) => (liste || []).filter((o) => o.id !== haricId && o.yol === yol)[0] || null
// Yeni okulun kimliği: adresi değişmiş eski bir okul bu kimliği tutuyorsa sonuna sayı eklenir.
export const bosKimlik = (dolu, yol) => {
  let id = cfgIdOf(yol)
  for (let n = 2; dolu.indexOf(id) >= 0; n++) id = cfgIdOf(yol.slice(0, 36) + '-' + n)
  return id
}
export const okulFromPath = (path, base) => {
  let p = path || '/'
  if (base && p.indexOf(base) === 0) p = p.slice(base.length)
  else p = p.replace(/^\/+/, '')
  let s = ''
  try { s = decodeURIComponent(p.split('/')[0] || '').toLowerCase() } catch (e) { s = '' }
  return validSlug(s) ? s : ''
}

// Ayar içindeki görsel kimlikleri (images/{id}): logoId, imgId ve veri adresi olmayan img
const IMG_KEYS = ['logoId', 'imgId', 'img']
const isRef = (k, v) => IMG_KEYS.indexOf(k) >= 0 && typeof v === 'string' && v !== '' && !/^(data:|https?:|blob:)/.test(v)
export const imageRefs = (o, out) => {
  out = out || []
  if (Array.isArray(o)) o.forEach((x) => imageRefs(x, out))
  else if (o && typeof o === 'object') Object.keys(o).forEach((k) => { const v = o[k]; if (isRef(k, v)) { if (out.indexOf(v) < 0) out.push(v) } else imageRefs(v, out) })
  return out
}
export const replaceRefs = (o, map) => JSON.parse(JSON.stringify(o), (k, v) => (isRef(k, v) && Object.prototype.hasOwnProperty.call(map, v) ? map[v] : v))

// Başka okulun ayarları bu okulun üstüne (v2.61). Okula özel alanlar hedefte ne ise o kalır, hedefte yoksa kaynaktan da gelmez.
// rev hedefin kalır: Yayınla'daki "başka cihazdan yayın" denetimi bozulmasın.
export const OKULA_OZEL = ['name', 'logo', 'logoId', 'slogan', 'url', 'al', 'rev']
export const ayarKopyala = (hedef, kaynak) => {
  const y = JSON.parse(JSON.stringify(kaynak))
  OKULA_OZEL.forEach((k) => { if (hedef && hedef[k] !== undefined) y[k] = hedef[k]; else delete y[k] })
  return y
}

// Onaylı kullanıcının yetkili olduğu okullar (alan yoksa yalnızca ana okul)
export const userSchools = (me) => (me && Array.isArray(me.okullar) ? me.okullar : ['pano'])
