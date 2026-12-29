// Öğretmen sayfası (/ac). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import nacl from 'tweetnacl'
import { kodAyir, adresCoz, acikCoz, tahtaAdi, firestoreAlanlari, firestoreOku, paketAc, sureAdim, sureYazi, betikAdresi, yarimCoz } from '../src/ac/mantik.js'
import { validSlug, okulFromPath } from '../src/lib/okul.js'

test('adresCoz', () => {
  assert.deepEqual(adresCoz('#t=nnihoo-6a&n=0123456789abcdef&p=x7-nnihoo-6a&o=pano'), { t: 'nnihoo-6a', n: '0123456789abcdef', p: 'x7-nnihoo-6a', o: 'pano', d: 40 })
  assert.equal(adresCoz(''), null)
  assert.equal(adresCoz('#t=a&n=0123456789abcdef'), null)
  assert.equal(adresCoz('#t=a&n=zz&p=b&o=c'), null)
  assert.equal(adresCoz('#t=a&n=0123456789abcdef&p=../x&o=c'), null)
})
test('Firestore REST alanları gidip gelir', () => {
  const f = firestoreAlanlari({ ad: 'Ayşe', zaman: 5, durum: 'bekliyor' })
  assert.deepEqual(f, { ad: { stringValue: 'Ayşe' }, zaman: { integerValue: '5' }, durum: { stringValue: 'bekliyor' } })
  assert.deepEqual(firestoreOku({ fields: { ...f, no: { integerValue: '7' }, paket: { mapValue: { fields: { a: { stringValue: 'b' } } } } } }), { ad: 'Ayşe', zaman: 5, durum: 'bekliyor', no: 7, paket: { a: 'b' } })
})
test('onay paketi kutudan çıkar, başka anahtarla açılmaz', () => {
  const ogr = nacl.box.keyPair(), gec = nacl.box.keyPair(), b = (u) => Buffer.from(u).toString('base64')
  const nonce = nacl.randomBytes(24)
  const sifreli = nacl.box(new TextEncoder().encode(JSON.stringify({ no: 7 })), nonce, ogr.publicKey, gec.secretKey)
  const paket = { sifreli: b(sifreli), nonce: b(nonce), gondericiAcik: b(gec.publicKey) }
  assert.deepEqual(paketAc(paket, b(ogr.secretKey)), { no: 7 })
  assert.equal(paketAc(paket, b(nacl.box.keyPair().secretKey)), null)
  assert.equal(paketAc({}, b(ogr.secretKey)), null)
})
test('ac okul adresi olamaz', () => {
  assert.equal(validSlug('ac'), false)
  assert.equal(okulFromPath('/ac', '/'), '')
})

test('adresCoz: QR varsayılan süreyi (d) taşıyabilir; yoksa ya da bozuksa 40', () => {
  assert.equal(adresCoz('#t=nnihoo-6a&n=0123456789abcdef&p=x7-nnihoo-6a&o=pano&d=30').d, 30)
  assert.equal(adresCoz('#t=nnihoo-6a&n=0123456789abcdef&p=x7-nnihoo-6a&o=pano').d, 40)
  assert.equal(adresCoz('#t=nnihoo-6a&n=0123456789abcdef&p=x7-nnihoo-6a&o=pano&d=abc').d, 40)
})
test('sureAdim: 5 dk adım, 5 ile 240 arası', () => {
  assert.equal(sureAdim(40, 1), 45); assert.equal(sureAdim(40, -1), 35)
  assert.equal(sureAdim(5, -1), 5); assert.equal(sureAdim(240, 1), 240)
})
test('sureYazi: kalan saniye → dk:ss / sa', () => {
  assert.equal(sureYazi(null), 'süresiz'); assert.equal(sureYazi(65), '1:05'); assert.equal(sureYazi(3725), '1:02:05')
})

test('betikAdresi: yayındaki sayfanın derlenmiş betiği (sürüm değişti mi)', () => {
  assert.equal(betikAdresi('<head><script type="module" crossorigin src="/assets/ac-AbC12.js"></script>'), '/assets/ac-AbC12.js')
  assert.equal(betikAdresi('<script src="/x.js"></script>'), null)
  assert.equal(betikAdresi(''), null)
})
test('adresCoz: kısa QR biçimi (#q) uzun biçimle aynı bilgiyi verir; bozuk olan reddedilir', () => {
  const q = '#q=pano-karahuyuk.7-b.ab12.0123456789abcdef.30'
  assert.deepEqual(adresCoz(q), { t: 'pano-karahuyuk-7-b', n: '0123456789abcdef', p: 'ab12-pano-karahuyuk-7-b', o: 'pano-karahuyuk', d: 30 })
  for (const k of ['#q=', '#q=pano.6-a.ab12.zz.40', '#q=pano.6-a.0123456789abcdef.40', '#q=pano.../x.ab12.0123456789abcdef.40', '#q=pano.6-a.ab12.0123456789abcdef.40.1']) assert.equal(adresCoz(k), null, k)
  assert.equal(adresCoz('#q=pano.6-a.ab12.0123456789abcdef.abc').d, 40)
})
test('tahtanın ürettiği QR adresini telefon sayfası çözer', async () => {
  const { qrAdresi } = await import('../src/tahta/ogretmen.js')
  for (const [t, p, o] of [['pano-vm1', '3c7z-pano-vm1', 'pano'], ['baska', 'x-farkli', 'okul']]) {
    const a = adresCoz(new URL(qrAdresi(t, '0123456789abcdef', p, o, 45)).hash)
    assert.deepEqual(a, { t, n: '0123456789abcdef', p, o, d: 45 })
  }
})
test('acikCoz: saklanan açık tahtalardan bozuk ve süresi dolmuş olanlar atılır', () => {
  const x = { t: 'pano-vm1', n: '0123456789abcdef', p: 'ab-pano-vm1', o: 'pano', ad: 'A', sira: 2, bitis: 5000 }
  const l = [x, { ...x, bitis: null }, { ...x, bitis: 900 }, { ...x, sira: -1 }, { ...x, t: 'a b' }, { ...x, p: undefined }, null]
  assert.deepEqual(acikCoz(JSON.stringify(l), 1000), [x, { ...x, bitis: null }])
  for (const m of [null, '', '{', '{}', '5']) assert.deepEqual(acikCoz(m, 0), [])
})
test('tahtaAdi: okul öneki atılır, büyük harfle yazılır', () => {
  assert.equal(tahtaAdi('pano-6-a', 'pano'), '6-A'); assert.equal(tahtaAdi('baska', 'pano'), 'BASKA')
})

import { ortamTuru, davetMetniCoz, davetSorguCoz } from '../src/ac/mantik.js'
test('ortamTuru: iPhone Safari / ana ekran, uygulama içi tarayıcı, Android', () => {
  const ip = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
  assert.equal(ortamTuru(ip, false), 'ios-tarayici')
  assert.equal(ortamTuru(ip, true), 'ios-uygulama')
  assert.equal(ortamTuru(ip.replace('Safari/604.1', 'Instagram 300.0.0'), false), 'gomulu')
  assert.equal(ortamTuru('Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', false), 'android')
  assert.equal(ortamTuru('Mozilla/5.0 (Linux; Android 14) [FB_IAB/FB4A;FBAV/440.0]', false), 'gomulu')
  assert.equal(ortamTuru('Mozilla/5.0 (Windows NT 10.0) Chrome/120', false), 'diger')
  const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
  assert.equal(ortamTuru(ipad, false, 5), 'ios-tarayici')
  assert.equal(ortamTuru(ipad, true, 5), 'ios-uygulama')
  assert.equal(ortamTuru(ipad, false, 0), 'diger')
})
test('davetSorguCoz: ?d=KOD', () => {
  const k = 'AbCdEfGhIjKlMnOpQrSt_-'
  assert.equal(davetSorguCoz('?d=' + k), k)
  assert.equal(davetSorguCoz('?d=kisa'), null)
  assert.equal(davetSorguCoz(''), null)
})
test('davetMetniCoz: bağlantı, #d= ve çıplak kod', () => {
  const k = 'AbCdEfGhIjKlMnOpQrSt_-'
  assert.equal(davetMetniCoz('https://digitalpano-84947.web.app/ac#d=' + k), k)
  assert.equal(davetMetniCoz('  #d=' + k + '\n'), k)
  assert.equal(davetMetniCoz(k), k)
  assert.equal(davetMetniCoz('Merhaba ' + k), null)
  assert.equal(davetMetniCoz('https://x/ac#d=kisa'), null)
  assert.equal(davetMetniCoz(''), null)
})

test('öğretmen kodu ikişer ayrılır', () => { assert.equal(kodAyir('071234'), '07 12 34') })

test('dosya boyutu ve hata yazıları', async () => {
  const { boyutYazi, dosyaHata } = await import('../src/ac/mantik.js')
  assert.deepEqual([0, 2048, 1572864, 2147483648].map(boyutYazi), ['0 B', '2 KB', '1,5 MB', '2,00 GB'])
  assert.equal(dosyaHata('yer-yok'), 'Tahtada yer yok'); assert.match(dosyaHata('bilinmeyen'), /yeniden/)
})
test('açık tahta kaydı dosya desteğini taşır', async () => {
  const { acikCoz } = await import('../src/ac/mantik.js'), x = { t: 'pano-1', n: 'aa', p: 'x-pano-1', o: 'pano', sira: 0, bitis: null, dosya: true }
  assert.equal(acikCoz(JSON.stringify([x]), 0)[0].dosya, true)
})
test('yarım dosya listesi: bozuk ve 1 günden eski kayıt atılır', () => {
  const g = 24 * 3600 * 1000, x = { t: 'pano-bt', id: 'a1', ad: 'v.mp4', zaman: 2 * g }
  assert.deepEqual(yarimCoz(JSON.stringify([x, { ...x, zaman: g - 1 }, { ...x, ad: '' }, null]), 2 * g), [x])
  assert.deepEqual(yarimCoz('{', 0), []); assert.deepEqual(yarimCoz(null, 0), [])
})
