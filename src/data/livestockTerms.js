// The animals of the livestock markets ("Stočna pijaca"), as the words the page copy
// uses (titles and descriptions of those markets, see utils/seoCopy.js). No imports:
// the build, the edge function and the browser all read it.
//
// key        one kind of animal; two sheet names can share it (both Tovljenici and
//            Krmače za klanje are pigs, and the title says "svinja" once)
// rank       order in a title: pigs first, then piglets, lambs, ...
// title      the animal in the title ("cene svinja, prasadi, jagnjadi") - genitive plural
// name       the product in a description ("tovljenici 230–250")
// descRank   order of the price ranges quoted in a description
//
// "Tovljenici" are FATTENING PIGS (Serbian: svinje u tovu); the English display name
// (data/productNamesEn.js) says so too. The URL word of the English page still comes
// from the locale file's dictionary ("Fattening cattle") and stays as it is.
export const LIVESTOCK_TERMS = {
  Tovljenici: { key: 'pig', rank: 1, descRank: 1, title: { sr: 'svinja', en: 'pigs' }, name: { sr: 'tovljenici', en: 'fattening pigs' } },
  'Krmače za klanje': { key: 'pig', rank: 1, descRank: 5, title: { sr: 'svinja', en: 'pigs' }, name: { sr: 'krmače za klanje', en: 'sows for slaughter' } },
  Prasad: { key: 'piglet', rank: 2, descRank: 2, title: { sr: 'prasadi', en: 'piglets' }, name: { sr: 'prasad', en: 'piglets' } },
  Jagnjad: { key: 'lamb', rank: 3, descRank: 3, title: { sr: 'jagnjadi', en: 'lambs' }, name: { sr: 'jagnjad', en: 'lambs' } },
  Ovca: { key: 'sheep', rank: 4, descRank: 4, title: { sr: 'ovaca', en: 'sheep' }, name: { sr: 'ovce', en: 'sheep' } },
  'Krave za klanje': { key: 'cow', rank: 5, descRank: 6, title: { sr: 'krava', en: 'cows' }, name: { sr: 'krave za klanje', en: 'cows for slaughter' } },
  Telad: { key: 'calf', rank: 6, descRank: 7, title: { sr: 'teladi', en: 'calves' }, name: { sr: 'telad', en: 'calves' } },
  Junad: { key: 'young', rank: 7, descRank: 8, title: { sr: 'junadi', en: 'young cattle' }, name: { sr: 'junad', en: 'young cattle' } },
  Bikovi: { key: 'bull', rank: 8, descRank: 9, title: { sr: 'bikova', en: 'bulls' }, name: { sr: 'bikovi', en: 'bulls' } },
  Koze: { key: 'goat', rank: 9, descRank: 10, title: { sr: 'koza', en: 'goats' }, name: { sr: 'koze', en: 'goats' } },
  Jarad: { key: 'kid', rank: 10, descRank: 11, title: { sr: 'jaradi', en: 'kids' }, name: { sr: 'jarad', en: 'kids' } },
  Šilježad: { key: 'yearling', rank: 11, descRank: 12, title: { sr: 'šilježadi', en: 'yearling sheep' }, name: { sr: 'šilježad', en: 'yearling sheep' } },
  Dviske: { key: 'heifer', rank: 12, descRank: 13, title: { sr: 'junica', en: 'heifers' }, name: { sr: 'dviske', en: 'heifers' } },
}

// The explanation shown on livestock markets and on the pages of Tovljenici
// (locale key marketDetails.tovljeniciNote has the same words).
export const TOVLJENICI = 'Tovljenici'
