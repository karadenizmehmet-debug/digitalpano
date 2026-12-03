// KAYNAK: tahta-kilit/shared/imza.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Ed25519 imzala / doğrula (tweetnacl). dogrula asla fırlatmaz.
import nacl from 'tweetnacl'
import util from 'tweetnacl-util'
import { kanonik } from './kanonik.js'

const { encodeBase64, decodeBase64, decodeUTF8 } = util

export function anahtarUret() {
  const k = nacl.sign.keyPair()
  return { acik: encodeBase64(k.publicKey), gizli: encodeBase64(k.secretKey) }
}

export function imzala(govde, gizliB64) {
  const imza = nacl.sign.detached(decodeUTF8(kanonik(govde)), decodeBase64(gizliB64))
  return { govde, imza: encodeBase64(imza) }
}

export function dogrula(zarf, acikB64) {
  try {
    if (!zarf || typeof zarf !== 'object' || typeof zarf.imza !== 'string') return null
    if (!zarf.govde || typeof zarf.govde !== 'object' || Array.isArray(zarf.govde)) return null
    const acik = decodeBase64(acikB64), imza = decodeBase64(zarf.imza)
    if (acik.length !== nacl.sign.publicKeyLength || imza.length !== nacl.sign.signatureLength) return null
    return nacl.sign.detached.verify(decodeUTF8(kanonik(zarf.govde)), imza, acik) ? zarf.govde : null
  } catch { return null }
}
