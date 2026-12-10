// Yazılan değeri dinleyicilere hemen duyurur. Firestore işlemi (runTransaction) yerelde yansımaz, sunucudan dönen anlık
// görüntü beklenir; telefonda sekme arkaya gidip gelince o akış takılır: "kaydedildi" denir ama ekran da tahta da değişmez.
export function yankiKutusu() {
  const dinleyen = new Set()
  return {
    // baslat(cb) → asıl dinlemeyi kurar, kapatma işlevini döndürür
    dinle(cb, baslat) {
      dinleyen.add(cb)
      const kapat = baslat(cb)
      return () => { dinleyen.delete(cb); kapat() }
    },
    yay(deger) { for (const cb of [...dinleyen]) cb(deger) },
  }
}
