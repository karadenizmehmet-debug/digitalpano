# Mimari ve değişiklik rehberi

Mehmet Karadeniz, 2026-2027

Bu belge, yeni bir şey eklerken mevcut olanı bozmamak için hangi dosyaya dokunulacağını anlatır.

## Dosya haritası
| Yer | Ne işe yarar |
|---|---|
| `src/App.jsx` | Yönlendirme (`#/panel` = panel, diğeri = pano), Firestore dinleme, gece 03:00 yenileme |
| `src/Stage.jsx` | 1600×900 sahneyi çizer; modülleri yerleştirir; tam ekran (`.fsa`) ve kayan yazı |
| `src/Panel.jsx` | Panelin ana kabuğu: sekmeler, taslak (`draft`) durumu, Yayınla |
| `src/panel/*.jsx` | Panelin parçaları (aşağıya bakın). Her biri tek sorumluluk |
| `src/modules/*.jsx` | Pano modülleri. Her dosya bir modül, otomatik kaydolur |
| `src/lib/reflow.js` | Otomatik yerleşim (sütunlar, yan panel tasarımları) |
| `src/lib/themes.js` | `THEMES` (renk paletleri), `DESIGNS` (tasarımlar), `DESIGN_META` (küçük önizleme verisi) |
| `src/lib/trans.js` | Manşet / tam ekran geçiş efektleri listesi |
| `src/lib/fsa.js` | Aralıklı tam ekran ("Öne Çıkan") zamanlaması |
| `src/lib/firebase.js` | Firestore + Auth + görseller |
| `src/legacy.css` | Pano görünümü: temel stiller, paletler, tasarımlar, efektler |
| `src/panel.css` | Yalnızca panel arayüzü stilleri |

### `src/panel/` içeriği
- `common.jsx` – ortak sabitler (`ICO`, `TONES`, `DUR`…) ve küçük bileşenler (`NumIn`, `Mini`, `Thumb`), tarih yardımcıları
- `Slides.jsx` – manşet/öne çıkan öğe listesi (`SlidesEditor`, `SlideCard`, `FsaEditor`)
- `AnnEditor.jsx` – kayan duyurular
- `Field.jsx` – modül ayar alanlarını türüne göre çizen `Field`
- `BellEditor.jsx`, `SchedEditor.jsx`, `QuoteEditor.jsx`, `SpecialEditor.jsx` – ilgili modüle özel editörler (`SpecialEditor` = Ayarlar → Özel günler ekranı)
- `ThemeEditor.jsx` – Ayarlar → Tema ve renkler ekranı: palet/tasarım seçici, `chooseDesign`, `SIDE_KEEP`
- `LayoutEditor.jsx` – Ayarlar → Düzen ekranı: yan panel sırası, sürükle-bırak önizleme, otomatik yerleşim
- `Modules.jsx` – modül kutucukları ve tek modül ayar sayfası
- `Backups.jsx`, `Account.jsx` – yedekler, şifre, acil duyuru
- `Ikon.jsx` – çizgi simgeler (emoji yerine; `currentColor`)
- `Tahtalar.jsx` – Kilit-Pano (yalnız yönetici): kabuk, tahta bağlantıları (`TahtaBag`), tahta tablosu, Tahta ekle / QR okuyucu
- `kp/` – Kilit-Pano parçaları: `ortak.jsx` (diyalog, bildirim, süreli Aç düğmesi, durum yardımcıları), `yardim.js` (kasa/USB yardımcıları), `Detay.jsx`, `Ogretmenler.jsx`, `Usb.jsx`, `Ayarlar.jsx`, `Kasa.jsx`
- `kilitpano.css` – Kilit-Pano görünümü; yalnız `.kp-app` altında geçerli, `panel.css`'e (Pano paneline) dokunmaz. `prompt`/`confirm` yerine `useDiyalog()` kullanılır.
- `tema.css` – panelin ortak tasarım dili (v2.9 "Kurumsal Canlı"): renk değişkenleri, gerçek gece modu (`html.p-dark` değişkenleri; ters çevirme filtresi yok), ortak parçalar (`.kp-ui`: üst bant, düğme, diyalog, bildirim, menü). Pano paneli ve Kilit-Pano aynı üst bandı (`UstBant`, `kp/ortak.jsx`) ve aynı diyaloğu kullanır. Renk kuralı: yeşil/amber/kırmızı yalnız tahta durumu ve Aç (yeşil) / Kilitle (kırmızı) düğmeleri; bölüm simgeleri çivit/gök/mor/arduvaz.

## Veri
Firestore `config/pano` belgesi tek kaynaktır; görseller `images/{id}`. Yazma yalnızca sahip hesaba açıktır (`firestore.rules`). Panelde değişiklikler `draft` içinde birikir, **Yayınla** ile yazılır.

## Sık yapılan işler
**Yeni modül:** `src/modules/` altına `ad.jsx` ekle. `export const meta = { label, minH, fields… }` ve `export default function ({data, now, T, cfg, wx})`. Başka dosyaya dokunma. Panelde simgesi için `ICO` (`panel/common.jsx`).

**Hazır içerikli modüller** (Günün Sözü, Kelimesi, Görevi, Tarihte Bugün): içerik `src/lib/*Data.js` dosyalarındadır (Firestore'a yazılmaz, belge küçük kalır); modül yalnızca günün sırasına göre seçer. Yeni hazır modül panelde bir kez KAPALI olarak otomatik listelenir: `Panel.jsx` içindeki `['word','task','history']` listesine tür ekle (`offered` alanı tekrar eklenmesini önler).

**Aralıklı tam ekran modül:** Her modülün ayar sayfasındaki "⭐ Aralıklı tam ekran göster" kutusu `m.fsFull` alanını açar; `Stage.jsx` bu modülleri `fsaState` listesine `{mod: id}` olarak ekler ve `fsMod()` ile ekrana sığacak kadar büyütüp çizer. Süre/aralık Öne Çıkan sekmesinden gelir.

**Yeni modül ayar türü:** `panel/Field.jsx` içindeki `Field` zincirine bir `kind` ekle.

**Yeni renk paleti:** `THEMES` sonuna ekle. Tasarımlar rengi `--cr` (vurgu), `--nv` (koyu), `--gd` (ikinci vurgu) değişkenlerinden alır; yeni CSS'te sabit vurgu rengi yazma, bu değişkenleri kullan.

**Yeni tasarım (3 sütunlu standart düzen):**
1. `DESIGNS` sonuna `[ad, açıklama]`, `DESIGN_META` sonuna aynı sırada önizleme satırı ekle. **İkisinin sırası aynı olmalı**, indeks = tasarım numarası.
2. `src/legacy.css` sonuna `.stg .stage[data-dsg="N"] …` kuralları ekle (yalnızca bu seçiciyle başla, diğer tasarımlar etkilenmesin). En kolayı komşu bir tasarımın bloğunu kopyalayıp renkleri değiştirmek.
3. Yerleşimi değişen (yan panelli) tasarım ise ayrıca `reflow.js` içindeki `SIDE_DSG`, `DESIGN_COLS`, `DESIGN_SLIDE` tablolarına ekle ve `panel/ThemeEditor.jsx` içindeki `SIDE_KEEP`'e hangi modüllerin açılacağını yaz.

**Yeni geçiş efekti:** `trans.js` listesine anahtar ekle, `legacy.css` içine `data-tr="anahtar"` kuralları ve `t-` önekli keyframes yaz.

## Eski bilgisayar (Windows 7 / Chrome 109) kuralları
Okuldaki bilgisayar Chrome 109 çalıştırır. Şunları **kullanma**:
- `color-mix()`, `oklch()`, `light-dark()`, CSS iç içe yazım (`&`), `@container`, `@starting-style`
- Önek olmadan `mask-image` / `mask-size` (hepsinde `-webkit-` kullan)
- JS: `toSorted`, `toReversed`, `findLast`, `Object.hasOwn`, `Object.groupBy`, `Array.at`, `structuredClone`'a güvenme
Renk karıştırmak için `src/lib/util.js` içindeki `mix()` var.

Kontrol: `npm run build` sonrası
```
for f in dist/assets/*.js; do npx esbuild $f --target=chrome109 --outfile=/dev/null; done
```
Hata vermemeli.

## Bozmadan değiştirme kontrol listesi
1. `git pull --rebase origin main`
2. `npm run build` hatasız bitmeli
3. Panelde ilgili ekranı aç; yeni tasarım/efekt ise pano ekranında da bak
4. Eski tasarımların bozulmadığını bir iki tanesinde kontrol et (özellikle `legacy.css`'e eklediysen)
5. Push: `main`'e gidince GitHub Pages ve Firebase Hosting otomatik yenilenir (1–3 dk)

## MEB haberleri (kayan yazı)
Duyuru yokken kayan yazıda (varsayılan: Konya MEM duyuruları, `src/lib/newsDefault.js`) RSS başlıkları gösterilir. RSS tarayıcıdan doğrudan okunamaz (CORS), bu yüzden `scripts/haber.mjs` GitHub Actions'ta (`deploy.yml`, her 30 dk) RSS'i çekip `public/haber.json` yazar; pano bu dosyayı aynı alan adından okur. Firestore kotası kullanılmaz. Ayarlar panelde: Ayarlar → Modüller → RSS (kaynak listesi `src/lib/newsDefault.js` → `SOURCES`) (`rssList`: ad, adres, açık/kapalı; kaynak eklenip silinebilir).

## Bilinen sınırlar
- Yan panelli tasarımlarda (12–14) sürükle-bırak düzen yok; sıra "Yan panel modülleri" kartından ayarlanır.
- Sığmayan yan panel modülleri kırpılmaz, içeriğiyle birlikte küçültülür (`reflow.js` → `zs`).
- Yayın/yükleme gibi Firebase'e bağlı işlemler yerel denemede çalışmaz; canlıda denenmelidir.

## Haber başlıkları (RSS)
- `scripts/haber.mjs` RSS'leri çeker. `.github/workflows/haber.yml` bunu 30 dakikada bir çalıştırıp sonucu Firestore `config/haber` belgesine yazar; site yeniden yayınlanmaz.
- Pano `src/lib/news.js` ile bu belgeyi canlı dinler. Belge boşsa siteyle yayınlanan `haber.json` yedeği kullanılır.
- Kaynak seçili değilken eski liste silinmez; RSS yeniden açılınca başlıklar hemen görünür.

## Sınamalar
- `npm test` (Node'un kendi sınayıcısı, ek paket yok). Dosyalar `test/*.test.mjs`.
- `test/win7.test.mjs` Chrome 109'da olmayan özellikleri kodda arar. Deploy ve Pages işleri derlemeden önce `npm test` çalıştırır; kırmızıysa yayın durur.

## Giriş ve yetki (v1.4)
- Panel girişi **Google ile** (`loginGoogle`, açılır pencere; engellenirse yönlendirme). E-posta/şifre girişi v1.5.1'de kaldırıldı (Firebase'de de kapalı).
- **Yönetici** sabit UID'dir: `src/lib/firebase.js` → `ADMINS` ve `firestore.rules` → `admin()`. İkisi aynı tutulmalı.
- Diğer herkes ilk girişte `kullanicilar/{uid}` kaydını `durum: 'bekliyor'` olarak açar ve "Onay bekleniyor" ekranını görür.
- Yönetici Ayarlar > 👥 Kullanıcılar'dan **Onayla / Reddet / Yetkiyi kaldır / Sil** yapar. Karar canlı dinlenir; onaylanan kişinin paneli kendiliğinden açılır.
- Kurallar: `config/*` ve `images/*` herkese açık okunur, yazma `admin() || onayli()`. `kullanicilar` kayıtlarını yalnızca yönetici ve kişinin kendisi okur; durumu yalnızca yönetici değiştirir.
- **Menü yetkileri (v2.39):** `src/lib/yetki.js`. `kullanicilar/{uid}.yetki` = menü başına `yok/gor/yaz` (alan yoksa hepsi `yaz`), `alanlar` = yazabildiği ayar alanları (kural bunu denetler). Panel gizli menüyü çizmez, `gor` menüsünü `Sar` ile kapalı çizer, yayında yalnız izinli alanları yazar. Yeni ayar alanı eklenince `MENULER` güncellenir. `mods` alanını birkaç menü paylaşır; kural bunları birbirinden ayıramaz.
- `firestore.rules` otomatik yayınlanmaz (Deploy yalnızca hosting). Değişince Firebase Console > Firestore > Rules'a elle yapıştırılır.

## Çoklu okul (v1.5)
- Okul adres yolundan seçilir: `digitalpano-84947.web.app/` = ana okul (`config/pano`), `/<yol>` = `config/pano-<yol>`. Panel aynı okulda `/<yol>#/panel`.
- Saf mantık `src/lib/okul.js` (slugify, okulFromPath, görsel kimliği kopyalama), sınaması `test/okul.test.mjs`. `firebase.js` → `OKUL`, `CFG_ID`, `schoolUrl`.
- Okul listesi `okullar/{CFG_ID}`: `{ ad, yol, zaman }`. Herkes okur, yalnızca yönetici yazar. Ana okul kaydı ilk okul eklenirken oluşur.
- Ayarlar > 🏫 Okullar (yönetici): okul ekle (seçilen okulun ayarlarını ve görsellerini kopyalar, ad değişir, logo gelmez; acil duyuru kapalı), panoyu aç, paneline geç, adresi kopyala, sil.
- Kullanıcı yetkisi `kullanicilar/{uid}.okullar` (CFG_ID listesi; alan yoksa `['pano']`). Onaylarken okul seçilir; sonradan Kullanıcılar ekranından değiştirilir. Kural: `okulYetki(id)`.
- Panel üst bandındaki okul simgesi yetkili olunan okullar arasında geçiş yapar (sayfa yeniden yüklenir; v2.37'den beri sekmelerde okul başlığı yok).
- **Uzaktan başlatma (v2.40, kilit 1.0.46+):** `src/tahta/uyandir.js`. Kapalı tahtaya uyandırma paketini aynı okulda, aynı alt ağda açık bir tahta yollar: kilitli tahta `uyandir` komutuyla, betikli tahta (v2.41, betik 2.9.0+) imzalı `wol` ziliyle. MAC ve ağ `yonetim/ayarlar` içinde `aglar` alanındadır, yalnız değişince yazılır.
- **Adres değiştirme (v2.37):** Okullar > Adresi değiştir yalnız `okullar/{id}.yol` alanını yazar. Belge kimliği (`CFG_ID`) hiç değişmez; yetkiler, tahtalar ve yedekler ona bağlıdır. Eski adres kapanır (v2.37.1). Adres → kimlik: `okulBul` (`okul.js`), açılışta `okulDinle` (`App.jsx`).
- Görseller ortak `images` koleksiyonunda; kopyalanan okul kendi kopyalarını alır.
- Yedek iş akışı her okul için `yedek/ayarlar-<kimlik>.json` yazar; panelin yedek listesi açık okulun dosyasını okur.
