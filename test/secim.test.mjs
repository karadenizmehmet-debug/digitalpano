import test from 'node:test'
import assert from 'node:assert/strict'
import { secimPlani, secimSayi, secimSonucYazi } from '../src/tahta/secim.js'
const K = (id, d) => ({ t: { id, ad: id }, d: { durum: 'bağlı', surum: '1.0.64', betik: { surum: '2.20.0' }, ...d } }), B = (ad, betik = '2.20.0', acik = true) => ({ x: { tahta: ad, betik }, ad, acik })
const kisa = (p) => [p.komutlar.map((x) => x.id + ':' + x.komut), p.ziller.map((x) => x.ad), p.paketler.map((x) => x.ad), p.atlanan.map((x) => x.ad + ':' + x.neden)]
const dene = (is, v, k, b) => kisa(secimPlani(is, v, k, b))
test('seçilen kilitli ve betikli tahtalara ortak iş', () => {
  assert.deepEqual(dene('mesaj', { metin: 'a' }, [K('k1'), K('k2', { durum: 'ulaşılamıyor' })], [B('b1'), B('b2', '2.20.0', false), B('b3', '2.10.0')]), [['k1:mesaj'], ['b1'], [], ['k2:bağlı değil', 'b2:açık değil', 'b3:önce güncelleyin']])
  assert.deepEqual(dene('uygula', { adimlar: ['chrome'] }, [K('k1', { betik: null })], [B('b1'), B('b2', '2.20.0', false)]), [[], [], ['b1', 'b2'], ['k1:betik kurulu değil']], 'kapalı betikli tahta paketi bekler')
  const p = secimPlani('geri', { adimlar: ['chrome', 'duzen'] }, [K('k1'), K('k2', { surum: '1.0.63' })], [B('b1'), B('b2', '2.19.0')])
  assert.deepEqual(p.komutlar[0].veri, { tur: 'secili', adimlar: ['chrome', 'duzen'] }); assert.deepEqual(p.paketler[0].alan, { sifirla: ['chrome', 'duzen'] })
  assert.deepEqual(p.atlanan.map((x) => x.ad), ['k2', 'b2'], 'eski sürüm hepsini silmesin'); assert.equal(secimSayi(p), 2)
  assert.deepEqual(secimPlani('sistem', { sistemZaman: 'hemen' }, [], [B('b1')]).paketler[0].alan, { sistem: true, sistemZaman: 'hemen' })
  assert.deepEqual(dene('kapat', {}, [K('k1')], [B('b1')]), [['k1:kapat'], ['b1'], [], []])
  assert.equal(secimSonucYazi(2, [{ ad: 'b1', neden: 'açık değil' }]), '✓ 2 tahtada tamam. Olmayan: b1 (açık değil).')
})
