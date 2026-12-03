// Öğretmen sayfası (/ac). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import nacl from 'tweetnacl'
import { adresCoz, firestoreAlanlari, firestoreOku, paketAc } from '../src/ac/mantik.js'
import { validSlug, okulFromPath } from '../src/lib/okul.js'

test('adresCoz', () => {
  assert.deepEqual(adresCoz('#t=nnihoo-6a&n=0123456789abcdef&p=x7-nnihoo-6a&o=pano'), { t: 'nnihoo-6a', n: '0123456789abcdef', p: 'x7-nnihoo-6a', o: 'pano' })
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
