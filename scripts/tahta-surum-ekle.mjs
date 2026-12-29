// Tahta paketini panelin sürüm listesine ekler; en yeni 3 sürüm kalır. Mehmet Karadeniz, 2026-2027
// Kullanım: node scripts/tahta-surum-ekle.mjs /yol/tahta-kilit-X.Y.Z.tar.gz "Ne değişti (kısa)"
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { betikDosyaSurum, betikDosyasiAyikla } from '../src/tahta/betikOkul.js'
import { guncellemeDosyasi } from '../src/tahta/toplu.js'
import { PAKETLER } from '../src/tahta/paketler.js'
import { paketAdi, surumListesiCoz } from '../src/tahta/surumler.js'

const [yol, not] = process.argv.slice(2)
if (!yol || !not) { console.error('Kullanım: node scripts/tahta-surum-ekle.mjs <paket.tar.gz> "ne değişti"'); process.exit(1) }
const veri = readFileSync(yol), gd = guncellemeDosyasi(basename(yol), veri.length)
if (gd.hata) { console.error(gd.hata); process.exit(1) }
const betik = betikDosyaSurum(new TextDecoder().decode((await betikDosyasiAyikla(new Uint8Array(veri))).subarray(0, 1024)))
if (!betik) { console.error('Pakette Tahta Ayar betiği yok.'); process.exit(1) }
const dizin = join(import.meta.dirname, '../public/tahta-surum'), liste = join(dizin, 'liste.json')
mkdirSync(dizin, { recursive: true })
const eski = existsSync(liste) ? surumListesiCoz(JSON.parse(readFileSync(liste, 'utf8'))) : []
const tarih = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' })
const hepsi = surumListesiCoz({ surumler: [{ surum: gd.surum, betik, tarih, boyut: veri.length, sha256: createHash('sha256').update(veri).digest('hex'), not }, ...eski.filter((s) => s.surum !== gd.surum)] })
copyFileSync(yol, join(dizin, paketAdi(gd.surum)))
for (const s of hepsi.slice(3)) rmSync(join(dizin, paketAdi(s.surum)), { force: true })
writeFileSync(liste, JSON.stringify({ surumler: hepsi.slice(0, 3) }, null, 2) + '\n')
// Panel tahtada tek numara gösterir: betik sürümünden uygulama sürümüne
const tablo = join(import.meta.dirname, '../src/tahta/paketler.js'), P = { ...PAKETLER, [betik]: gd.surum }, satir = Object.entries(P).map(([b, s]) => "  '" + b + "': '" + s + "',")
writeFileSync(tablo, readFileSync(tablo, 'utf8').split('export const')[0] + 'export const PAKETLER = {\n' + satir.join('\n') + '\n}\n')
console.log('Liste: ' + hepsi.slice(0, 3).map((s) => 'v' + s.surum + ' (betik v' + s.betik + ')').join(', '))
