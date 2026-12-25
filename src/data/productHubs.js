// The product groups behind the "price of a product in all of Serbia" pages
// (/cena/<slug> in Serbian, /price/<slugEn> in English). Read by the build
// (scripts/generate-data.mjs, scripts/generate-seo-map.mjs) and the tests; the browser
// never imports this file - it gets what it needs from the generated hub files
// (public/data/hubs/<slug>.json) and from the "hubs" list inside latest.json, so the
// start bundle does not grow with it.
//
// One entry is one group (one page):
//   slug, slugEn   the stable URL words - never derived from a name, so renaming a
//                  product cannot move a URL. Unique across the whole list.
//   sr, en         the group's name in each language (title case, no "(sve sorte)")
//   gen            Serbian genitive for "Cena kupusa u Srbiji" (H1) and "Cena kupusa
//                  na pijacama u Srbiji" (title). Missing: "Kupus – cena u Srbiji".
//   category       key of src/constants/categories.js, for the index page /cena
//   names          the sheet's own product names that belong to the group (exact
//                  text, JKP and STIPS spellings together)
//   synonyms       other names people search for ({ sr: [...], en: [...] })
//   variants       products of the group that sell at a clearly different price get
//                  their own section ({ key, sr, en, names }); names of the group that
//                  are in no variant form the "rest" section (labelled by `rest`)
//   main           key of the variant ('rest' included) the intro, the description and the
//                  chart are about; the others get their own sections. Default: the group
//                  has one section per unit (and weight class) and no main variant.
//   intro          'range': the group has no main variant - the intro gives the range of
//                  the varieties' medians (apples, pears, grapes, beans, peppers, potatoes)
//
// Every product name of the sheet belongs to exactly one group; a name that no group
// lists gets a group of its own at build time (and the build says so), so a product a
// scraper adds later never breaks anything. Units of measure are never mixed: a group
// that is sold per kg and per piece is shown in separate sections (utils/productHub.js).
//
// Groups marked "extension" are not in the task's merge list: they follow the same
// pattern (the JKP name together with its "(sve sorte)" twin, or with all STIPS
// varieties) - without them there would be two competing pages for one search such as
// "cena tikvica". Delete the entry's extra names (or the line) to split them again.
export const PRODUCT_HUBS = [
  { slug: "ananas", slugEn: "pineapple", sr: "Ananas", en: "Pineapple", gen: "ananasa", category: "fruit", names: ["Ananas (sve sorte)"] },
  { slug: "banana", slugEn: "banana", sr: "Banana", en: "Banana", gen: "banane", category: "fruit", names: ["Banana (sve sorte)"] },
  { slug: "beli-sir-masni", slugEn: "white-cheese-full-fat", sr: "Beli sir (masni)", en: "White cheese (full-fat)", gen: "belog sira (masnog)", category: "dairy", names: ["Beli sir (masni)"] },
  { slug: "beli-sir-polumasni", slugEn: "white-cheese-semi-fat", sr: "Beli sir (polumasni)", en: "White cheese (semi-fat)", gen: "belog sira (polumasnog)", category: "dairy", names: ["Beli sir (polumasni)"] },
  { slug: "bikovi", slugEn: "bulls", sr: "Bikovi", en: "Bulls", gen: "bikova", category: "meat", names: ["Bikovi"] },
  { slug: "blitva", slugEn: "chard", sr: "Blitva", en: "Chard", gen: "blitve", category: "vegetables", names: ["Blitva (sve sorte)"] },
  { slug: "boranija", slugEn: "green-beans", sr: "Boranija", en: "Green beans", gen: "boranije", category: "vegetables", names: ["Boranija","Boranija (olovka)","Boranija (šarena)","Boranija (žuta)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "borovnica", slugEn: "blueberry", sr: "Borovnica", en: "Blueberry", gen: "borovnice", category: "fruit", names: ["Borovnica (sve sorte)"] },
  { slug: "breskva", slugEn: "peach", sr: "Breskva", en: "Peach", gen: "breskve", category: "fruit", names: ["Breskva","Breskva (sve sorte)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "brokola", slugEn: "broccoli", sr: "Brokola", en: "Broccoli", gen: "brokolija", category: "vegetables", names: ["Brokola (sve sorte)"] },
  { slug: "celer", slugEn: "celery", sr: "Celer", en: "Celery", gen: "celera", category: "vegetables", names: ["Celer (sve sorte)"] },
  { slug: "crni-luk", slugEn: "onion", sr: "Crni luk", en: "Onion", gen: "crnog luka", category: "vegetables", names: ["Luk crni","Luk crni (sve sorte)","Luk crni (mladi)"], variants: [{"key":"mladi","sr":"Mladi crni luk","en":"Young onion","names":["Luk crni (mladi)"]}], rest: {"sr":"Crni luk (sve sorte)","en":"Onion (all varieties)"}, main: "rest" },
  { slug: "cvekla", slugEn: "beetroot", sr: "Cvekla", en: "Beetroot", gen: "cvekle", category: "vegetables", names: ["Cvekla (sve sorte)"] },
  { slug: "dinja", slugEn: "melon", sr: "Dinja", en: "Melon", gen: "dinje", category: "fruit", names: ["Dinja","Dinja (sve sorte)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "dunja", slugEn: "quince", sr: "Dunja", en: "Quince", gen: "dunje", category: "fruit", names: ["Dunja (sve sorte)"] },
  { slug: "dviske", slugEn: "heifers", sr: "Dviske", en: "Heifers", gen: "dviski", category: "meat", names: ["Dviske"] },
  { slug: "grasak-sve-sorte-u-mahuni", slugEn: "peas-in-pod-all-varieties", sr: "Grašak (sve sorte u mahuni)", en: "Peas (in pod, all varieties)", gen: "graška u mahuni", category: "vegetables", names: ["Grašak (sve sorte u mahuni)"] },
  { slug: "grasak-sve-sotre-bez-mahune", slugEn: "peas-shelled-all-varieties", sr: "Grašak (sve sotre bez mahune)", en: "Peas (shelled, all varieties)", gen: "graška bez mahune", category: "vegetables", names: ["Grašak (sve sotre bez mahune)"] },
  { slug: "grejpfrut", slugEn: "grapefruit", sr: "Grejpfrut", en: "Grapefruit", gen: "grejpfruta", category: "fruit", names: ["Grejpfrut (sve sorte)"] },
  { slug: "grozdje", slugEn: "grapes", sr: "Grožđe", en: "Grapes", gen: "grožđa", category: "fruit", names: ["Grožđe","Grožđe (belo Afuz Ali)","Grožđe (belo Italija)","Grožđe (belo ostale)","Grožđe (belo Smederevka)","Grožđe (crno Hamburg)","Grožđe (crno Kardinal)","Grožđe (crno ostale)"], variants: [{"key":"belo-afuz-ali","sr":"Grožđe belo Afuz Ali","en":"Grapes white Afuz Ali","names":["Grožđe (belo Afuz Ali)"]},{"key":"belo-italija","sr":"Grožđe belo Italija","en":"Grapes white Italija","names":["Grožđe (belo Italija)"]},{"key":"belo-ostale","sr":"Grožđe belo ostale sorte","en":"Grapes white other varieties","names":["Grožđe (belo ostale)"]},{"key":"belo-smederevka","sr":"Grožđe belo Smederevka","en":"Grapes white Smederevka","names":["Grožđe (belo Smederevka)"]},{"key":"crno-hamburg","sr":"Grožđe crno Hamburg","en":"Grapes black Hamburg","names":["Grožđe (crno Hamburg)"]},{"key":"crno-kardinal","sr":"Grožđe crno Kardinal","en":"Grapes black Kardinal","names":["Grožđe (crno Kardinal)"]},{"key":"crno-ostale","sr":"Grožđe crno ostale sorte","en":"Grapes black other varieties","names":["Grožđe (crno ostale)"]}], rest: {"sr":"Grožđe (bez navedene sorte)","en":"Grapes (variety not specified)"}, intro: "range" }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "jabuka", slugEn: "apple", sr: "Jabuka", en: "Apple", gen: "jabuke", category: "fruit", names: ["Jabuka","Jabuka (Ajdared)","Jabuka (Delišes ruž.)","Jabuka (Delišes zlatni)","Jabuka (Gloster)","Jabuka (Greni Smit)","Jabuka (Jonagold)","Jabuka (Melrouz)","Jabuka (Mucu)","Jabuka (ostale)"], variants: [{"key":"ajdared","sr":"Jabuka Ajdared","en":"Apple Ajdared","names":["Jabuka (Ajdared)"]},{"key":"delises-ruz","sr":"Jabuka Delišes ruž.","en":"Apple Delišes ruž.","names":["Jabuka (Delišes ruž.)"]},{"key":"delises-zlatni","sr":"Jabuka Delišes zlatni","en":"Apple Delišes zlatni","names":["Jabuka (Delišes zlatni)"]},{"key":"gloster","sr":"Jabuka Gloster","en":"Apple Gloster","names":["Jabuka (Gloster)"]},{"key":"greni-smit","sr":"Jabuka Greni Smit","en":"Apple Greni Smit","names":["Jabuka (Greni Smit)"]},{"key":"jonagold","sr":"Jabuka Jonagold","en":"Apple Jonagold","names":["Jabuka (Jonagold)"]},{"key":"melrouz","sr":"Jabuka Melrouz","en":"Apple Melrouz","names":["Jabuka (Melrouz)"]},{"key":"mucu","sr":"Jabuka Mucu","en":"Apple Mucu","names":["Jabuka (Mucu)"]},{"key":"ostale","sr":"Jabuka ostale sorte","en":"Apple other varieties","names":["Jabuka (ostale)"]}], rest: {"sr":"Jabuka (bez navedene sorte)","en":"Apple (variety not specified)"}, intro: "range" },
  { slug: "jagnjad", slugEn: "lambs", sr: "Jagnjad", en: "Lambs", gen: "jagnjadi", category: "meat", names: ["Jagnjad"] },
  { slug: "jagoda", slugEn: "strawberry", sr: "Jagoda", en: "Strawberry", gen: "jagode", category: "fruit", names: ["Jagoda (sve sorte)"] },
  { slug: "jaja", slugEn: "eggs", sr: "Jaja", en: "Eggs", gen: "jaja", category: "eggsPoultry", names: ["Jaja","Jaja (L)","Jaja (M)","Jaja (S)","Jaja (XL)"], main: "l", variants: [{"key":"l","sr":"Jaja (L)","en":"Eggs (L)","names":["Jaja (L)"]},{"key":"m","sr":"Jaja (M)","en":"Eggs (M)","names":["Jaja (M)"]},{"key":"s","sr":"Jaja (S)","en":"Eggs (S)","names":["Jaja (S)"]},{"key":"xl","sr":"Jaja (XL)","en":"Eggs (XL)","names":["Jaja (XL)"]}], rest: {"sr":"Jaja (bez navedene klase)","en":"Eggs (size not specified)"} },
  { slug: "jarad", slugEn: "kids-goats", sr: "Jarad", en: "Kids (goats)", gen: "jaradi", category: "meat", names: ["Jarad"] },
  { slug: "junad", slugEn: "young-cattle", sr: "Junad", en: "Young cattle", gen: "junadi", category: "meat", names: ["Junad"] },
  { slug: "kajmak", slugEn: "kajmak-clotted-cream", sr: "Kajmak", en: "Kajmak (clotted cream)", gen: "kajmaka", category: "dairy", names: ["Kajmak"] },
  { slug: "kajsija", slugEn: "apricot", sr: "Kajsija", en: "Apricot", gen: "kajsije", category: "fruit", names: ["Kajsija","Kajsija (sve sorte)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "karfiol", slugEn: "cauliflower", sr: "Karfiol", en: "Cauliflower", gen: "karfiola", category: "vegetables", names: ["Karfiol","Karfiol (sve sorte)"] },
  { slug: "kelj", slugEn: "kale", sr: "Kelj", en: "Kale", gen: "kelja", category: "vegetables", names: ["Kelj (sve sorte)"] },
  { slug: "kelj-pupcar", slugEn: "brussels-sprouts", sr: "Kelj pupčar", en: "Brussels sprouts", gen: "kelja pupčara", category: "vegetables", names: ["Kelj pupčar (sve sorte)"] },
  { slug: "kivi", slugEn: "kiwi", sr: "Kivi", en: "Kiwi", gen: "kivija", category: "fruit", names: ["Kivi (sve sorte)"] },
  { slug: "koze", slugEn: "goats", sr: "Koze", en: "Goats", gen: "koza", category: "meat", names: ["Koze"] },
  { slug: "krastavac", slugEn: "cucumber", sr: "Krastavac", en: "Cucumber", gen: "krastavca", category: "vegetables", names: ["Krastavac","Krastavac (salatar)","Krastavac (Kornišon)"], main: "rest", variants: [{"key":"kornison","sr":"Kornišon","en":"Gherkin","names":["Krastavac (Kornišon)"]}], rest: {"sr":"Krastavac (salatar)","en":"Cucumber (salad)"} }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "krave-za-klanje", slugEn: "cows-for-slaughter", sr: "Krave za klanje", en: "Cows (for slaughter)", gen: "krava za klanje", category: "meat", names: ["Krave za klanje"] },
  { slug: "krmace-za-klanje", slugEn: "sows-for-slaughter", sr: "Krmače za klanje", en: "Sows (for slaughter)", gen: "krmača za klanje", category: "meat", names: ["Krmače za klanje"] },
  { slug: "krompir", slugEn: "potato", sr: "Krompir", en: "Potato", gen: "krompira", category: "vegetables", names: ["Krompir","Krompir (beli)","Krompir (crveni)"], variants: [{"key":"beli","sr":"Beli krompir","en":"White potato","names":["Krompir (beli)"]},{"key":"crveni","sr":"Crveni krompir","en":"Red potato","names":["Krompir (crveni)"]}], rest: {"sr":"Krompir (bez navedene sorte)","en":"Potato (variety not specified)"}, intro: "range" },
  { slug: "krompir-mladi", slugEn: "potato-new", sr: "Krompir (mladi)", en: "Potato (new)", gen: "mladog krompira", category: "vegetables", names: ["Krompir (mladi )"] },
  { slug: "kruska", slugEn: "pear", sr: "Kruška", en: "Pear", gen: "kruške", category: "fruit", names: ["Kruška","Kruška (ostale)","Kruška (Viljamovka)"], variants: [{"key":"ostale","sr":"Kruška ostale sorte","en":"Pear other varieties","names":["Kruška (ostale)"]},{"key":"viljamovka","sr":"Kruška Viljamovka","en":"Pear Viljamovka","names":["Kruška (Viljamovka)"]}], rest: {"sr":"Kruška (bez navedene sorte)","en":"Pear (variety not specified)"}, intro: "range" },
  { slug: "kukuruz-novi-rod-okrunjen-vestacki-susen", slugEn: "corn-new-crop-shelled-kiln-dried", sr: "Kukuruz (novi rod, okrunjen, veštački sušen)", en: "Corn (new crop, shelled, kiln-dried)", gen: "kukuruza (novi rod)", category: "grains", names: ["Kukuruz (novi rod, okrunjen, veštački sušen)"] },
  { slug: "kukuruz-okrunjen-prirodno-susen", slugEn: "corn-shelled-naturally-dried", sr: "Kukuruz (okrunjen, prirodno sušen)", en: "Corn (shelled, naturally dried)", gen: "kukuruza (prirodno sušenog)", category: "grains", names: ["Kukuruz (okrunjen, prirodno sušen)"] },
  { slug: "kukuruz-okrunjen-vestacki-susen", slugEn: "corn-shelled-kiln-dried", sr: "Kukuruz (okrunjen, veštački sušen)", en: "Corn (shelled, kiln-dried)", gen: "kukuruza (veštački sušenog)", category: "grains", names: ["Kukuruz (okrunjen, veštački sušen)"] },
  { slug: "kukuruz-u-klipu", slugEn: "corn-on-the-cob", sr: "Kukuruz (u klipu)", en: "Corn (on the cob)", gen: "kukuruza u klipu", category: "grains", names: ["Kukuruz (u klipu)"] },
  { slug: "kupina", slugEn: "blackberry", sr: "Kupina", en: "Blackberry", gen: "kupine", category: "fruit", names: ["Kupina (sve sorte)"] },
  { slug: "kupus", slugEn: "cabbage", sr: "Kupus", en: "Cabbage", gen: "kupusa", category: "vegetables", names: ["Kupus","Kupus (sve sorte)"] },
  { slug: "kupus-mladi", slugEn: "cabbage-young", sr: "Kupus (mladi)", en: "Cabbage (young)", gen: "mladog kupusa", category: "vegetables", names: ["Kupus (mladi)"] },
  { slug: "lesnik", slugEn: "hazelnut", sr: "Lešnik", en: "Hazelnut", gen: "lešnika", category: "fruit", names: ["Lešnik (očišćen)"] },
  { slug: "limun", slugEn: "lemon", sr: "Limun", en: "Lemon", gen: "limuna", category: "fruit", names: ["Limun","Limun (sve sorte)"] },
  { slug: "lubenica", slugEn: "watermelon", sr: "Lubenica", en: "Watermelon", gen: "lubenice", category: "fruit", names: ["Lubenica","Lubenica (sve sorte)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "lucerka-seno-u-balama", slugEn: "alfalfa-baled-hay", sr: "Lucerka (seno u balama)", en: "Alfalfa (baled hay)", gen: "lucerke (seno u balama)", category: "grains", names: ["Lucerka (seno u balama)"] },
  { slug: "lucerkino-brasno", slugEn: "alfalfa-meal", sr: "Lucerkino brašno", en: "Alfalfa meal", gen: "lucerkinog brašna", category: "grains", names: ["Lucerkino brašno (min 15% proteina)"] },
  { slug: "luk-beli", slugEn: "garlic", sr: "Luk beli", en: "Garlic", gen: "belog luka", category: "vegetables", names: ["Luk beli (sve sorte)"] },
  { slug: "luk-beli-mladi", slugEn: "garlic-young", sr: "Luk beli (mladi)", en: "Garlic (young)", gen: "mladog belog luka", category: "vegetables", names: ["Luk beli (mladi)"] },
  { slug: "malina", slugEn: "raspberry", sr: "Malina", en: "Raspberry", gen: "maline", category: "fruit", names: ["Malina","Malina (sve sorte)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "mandarina", slugEn: "mandarin", sr: "Mandarina", en: "Mandarin", gen: "mandarine", category: "fruit", names: ["Mandarina","Mandarina (sve sorte)"] },
  { slug: "mleko", slugEn: "milk", sr: "Mleko", en: "Milk", gen: "mleka", category: "milk", names: ["Mleko"] },
  { slug: "musmula", slugEn: "medlar", sr: "Mušmula", en: "Medlar", gen: "mušmule", category: "fruit", names: ["Mušmula (sve sorte)"] },
  { slug: "nar", slugEn: "pomegranate", sr: "Nar", en: "Pomegranate", gen: "nara", category: "fruit", names: ["Nar (sve sorte)"] },
  { slug: "nektarina", slugEn: "nectarine", sr: "Nektarina", en: "Nectarine", gen: "nektarine", category: "fruit", names: ["Nektarina (sve sorte)"] },
  { slug: "orah", slugEn: "walnut", sr: "Orah", en: "Walnut", gen: "oraha", category: "fruit", names: ["Orah (očišćen)","Orasi Očišćeni"] },
  { slug: "ovca", slugEn: "sheep", sr: "Ovca", en: "Sheep", gen: "ovaca", category: "meat", names: ["Ovca"] },
  { slug: "ovnovi-za-priplod", slugEn: "rams-breeding", sr: "Ovnovi za priplod", en: "Rams (breeding)", gen: "ovnova za priplod", category: "meat", names: ["Ovnovi za priplod"] },
  { slug: "paprika", slugEn: "pepper", sr: "Paprika", en: "Pepper", gen: "paprike", category: "vegetables", names: ["Paprika","Paprika (Babura)","Paprika (ljuta)","Paprika (ostala)","Paprika (šilja)"], variants: [{"key":"babura","sr":"Babura","en":"Bell pepper","names":["Paprika (Babura)"]},{"key":"ljuta","sr":"Ljuta paprika","en":"Hot pepper","names":["Paprika (ljuta)"]},{"key":"silja","sr":"Šilja","en":"Pointed pepper","names":["Paprika (šilja)"]},{"key":"ostala","sr":"Ostala paprika","en":"Other peppers","names":["Paprika (ostala)"]}], rest: {"sr":"Paprika (bez navedene sorte)","en":"Pepper (variety not specified)"}, intro: "range" },
  { slug: "paradajz", slugEn: "tomato", sr: "Paradajz", en: "Tomato", gen: "paradajza", category: "vegetables", names: ["Paradajz","Paradajz (sve sorte)","Paradajz (chery)","Paradajz (zeleni)"], main: "rest", variants: [{"key":"chery","sr":"Čeri paradajz","en":"Cherry tomato","names":["Paradajz (chery)"]},{"key":"zeleni","sr":"Zeleni paradajz","en":"Green tomato","names":["Paradajz (zeleni)"]}], rest: {"sr":"Paradajz (sve sorte)","en":"Tomato (all varieties)"} }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "paskanat", slugEn: "parsnip", sr: "Paškanat", en: "Parsnip", gen: "paškanata", category: "vegetables", names: ["Paškanat (sve sorte)"] },
  { slug: "pasulj", slugEn: "beans", sr: "Pasulj", en: "Beans", gen: "pasulja", category: "vegetables", names: ["Pasulj","Pasulj (beli gradištanac)","Pasulj (beli tetovac)","Pasulj (beli)","Pasulj (šareni)","Pasulj (žuti)"], variants: [{"key":"beli","sr":"Beli pasulj","en":"White beans","names":["Pasulj (beli)"]},{"key":"gradistanac","sr":"Beli gradištanac","en":"White Gradištanac beans","names":["Pasulj (beli gradištanac)"]},{"key":"tetovac","sr":"Beli tetovac","en":"White Tetovac beans","names":["Pasulj (beli tetovac)"]},{"key":"sareni","sr":"Šareni pasulj","en":"Speckled beans","names":["Pasulj (šareni)"]},{"key":"zuti","sr":"Žuti pasulj","en":"Yellow beans","names":["Pasulj (žuti)"]}], rest: {"sr":"Pasulj (bez navedene sorte)","en":"Beans (variety not specified)"}, intro: "range" },
  { slug: "patlidzan", slugEn: "eggplant", sr: "Patlidžan", en: "Eggplant", gen: "patlidžana", category: "vegetables", names: ["Patlidžan","Patlidžan (sve sorte)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "pecurke", slugEn: "mushrooms", sr: "Pečurke", en: "Mushrooms", gen: "pečuraka", category: "vegetables", names: ["Pečurke","Pečurke (šampinjoni)"] },
  { slug: "persun-korenas", slugEn: "parsley-root", sr: "Peršun (korenaš)", en: "Parsley (root)", gen: "peršuna (korenaša)", category: "vegetables", names: ["Peršun (korenaš)"] },
  { slug: "persun-liscar", slugEn: "parsley-leaf", sr: "Peršun (lišćar)", en: "Parsley (leaf)", gen: "peršuna (lišćara)", category: "vegetables", names: ["Peršun (lišćar)"] },
  { slug: "piletina", slugEn: "chicken", sr: "Piletina", en: "Chicken", gen: "piletine", category: "eggsPoultry", names: ["Piletina (sve rase)"] },
  { slug: "pomorandza", slugEn: "orange", sr: "Pomorandža", en: "Orange", gen: "pomorandže", category: "fruit", names: ["Pomorandža","Pomorandža (sve sorte)"] },
  { slug: "prasad", slugEn: "piglets", sr: "Prasad", en: "Piglets", gen: "prasadi", category: "meat", names: ["Prasad"] },
  { slug: "praziluk", slugEn: "leek", sr: "Praziluk", en: "Leek", gen: "praziluka", category: "vegetables", names: ["Praziluk (sve sorte)"] },
  { slug: "priplodne-junice", slugEn: "heifers-breeding", sr: "Priplodne junice", en: "Heifers (breeding)", gen: "priplodnih junica", category: "meat", names: ["Priplodne junice"] },
  { slug: "priplodne-nazimice", slugEn: "gilts-breeding", sr: "Priplodne nazimice", en: "Gilts (breeding)", gen: "priplodnih nazimica", category: "meat", names: ["Priplodne nazimice"] },
  { slug: "psenica", slugEn: "wheat", sr: "Pšenica", en: "Wheat", gen: "pšenice", category: "grains", names: ["Pšenica"] },
  { slug: "psenica-novi-rod", slugEn: "wheat-new-crop", sr: "Pšenica (novi rod)", en: "Wheat (new crop)", gen: "pšenice (novi rod)", category: "grains", names: ["Pšenica (novi rod)"] },
  { slug: "ren", slugEn: "horseradish", sr: "Ren", en: "Horseradish", gen: "rena", category: "vegetables", names: ["Ren (sve sorte)"] },
  { slug: "ribizla", slugEn: "currant", sr: "Ribizla", en: "Currant", gen: "ribizle", category: "fruit", names: ["Ribizla (sve sorte)"] },
  { slug: "rotkva", slugEn: "black-radish", sr: "Rotkva", en: "Black radish", gen: "rotkve", category: "vegetables", names: ["Rotkva (sve sorte)"] },
  { slug: "rotkvica", slugEn: "radish", sr: "Rotkvica", en: "Radish", gen: "rotkvice", category: "vegetables", names: ["Rotkvica (sve sorte)"] },
  { slug: "sargarepa", slugEn: "carrot", sr: "Šargarepa", en: "Carrot", gen: "šargarepe", category: "vegetables", names: ["Šargarepa","Šargarepa (sve sorte)"] },
  { slug: "siljezad", slugEn: "yearling-sheep", sr: "Šilježad", en: "Yearling sheep", gen: "šilježadi", category: "meat", names: ["Šilježad"] },
  { slug: "sipurak", slugEn: "rose-hip", sr: "Šipurak", en: "Rose hip", gen: "šipurka", category: "fruit", names: ["Šipurak (sve sorte)"] },
  { slug: "sljiva", slugEn: "plum", sr: "Šljiva", en: "Plum", gen: "šljive", category: "fruit", names: ["Šljiva","Šljiva (sve sorte)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "sljiva-suva", slugEn: "plum-dried", sr: "Šljiva (suva)", en: "Plum (dried)", gen: "suve šljive", category: "fruit", names: ["Šljiva (suva)"] },
  { slug: "smokva", slugEn: "fig", sr: "Smokva", en: "Fig", gen: "smokve", category: "fruit", names: ["Smokva (sve sorte)"] },
  { slug: "smokva-suva", slugEn: "fig-dried", sr: "Smokva (suva)", en: "Fig (dried)", gen: "suve smokve", category: "fruit", names: ["Smokva (suva)"] },
  { slug: "sojina-sacma", slugEn: "soybean-meal", sr: "Sojina sačma", en: "Soybean meal", gen: "sojine sačme", category: "grains", names: ["Sojina sačma (44% proteina)"] },
  { slug: "sojino-zrno", slugEn: "soybean-grain", sr: "Sojino zrno", en: "Soybean (grain)", gen: "sojinog zrna", category: "grains", names: ["Sojino zrno"] },
  { slug: "spanac", slugEn: "spinach", sr: "Spanać", en: "Spinach", gen: "spanaća", category: "vegetables", names: ["Spanać (sve sorte)"] },
  { slug: "spargla", slugEn: "asparagus", sr: "Špargla", en: "Asparagus", gen: "špargle", category: "vegetables", names: ["Špargla (sve sorte)"] },
  { slug: "stocni-jecam", slugEn: "feed-barley", sr: "Stočni ječam", en: "Feed barley", gen: "stočnog ječma", category: "grains", names: ["Stočni ječam"] },
  { slug: "stocno-brasno", slugEn: "feed-meal", sr: "Stočno brašno", en: "Feed meal", gen: "stočnog brašna", category: "grains", names: ["Stočno brašno"] },
  { slug: "suncokret-zrno", slugEn: "sunflower-seed", sr: "Suncokret (zrno)", en: "Sunflower (seed)", gen: "suncokreta (zrno)", category: "grains", names: ["Suncokret (zrno)"] },
  { slug: "suncokretova-sacma", slugEn: "sunflower-meal", sr: "Suncokretova sačma", en: "Sunflower meal", gen: "suncokretove sačme", category: "grains", names: ["Suncokretova sačma (33% proteina)"] },
  { slug: "telad", slugEn: "calves", sr: "Telad", en: "Calves", gen: "teladi", category: "meat", names: ["Telad"] },
  { slug: "tikvice", slugEn: "zucchini", sr: "Tikvice", en: "Zucchini", gen: "tikvica", category: "vegetables", names: ["Tikvice","Tikvice (sve sorte)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "tovljenici", slugEn: "fattening-pigs", sr: "Tovljenici", en: "Fattening pigs", gen: "tovljenika", category: "meat", names: ["Tovljenici"], synonyms: {"sr":["svinje"],"en":["pigs","hogs"]} },
  { slug: "tresnja", slugEn: "cherry-sweet-all-varieties", sr: "Trešnja", en: "Cherry (sweet, all varieties)", gen: "trešnje", category: "fruit", names: ["Trešnja (sve sorte)"] },
  { slug: "visnja", slugEn: "cherry-sour-all-varieties", sr: "Višnja", en: "Cherry (sour, all varieties)", gen: "višnje", category: "fruit", names: ["Višnja (sve sorte)"] },
  { slug: "zelen-korenje-za-supu", slugEn: "soup-greens-root", sr: "Zelen (korenje za supu)", en: "Soup greens root", gen: "zeleni za supu", category: "vegetables", names: ["Zelen (sve sorte)"] },
  { slug: "zelena-salata", slugEn: "lettuce", sr: "Zelena salata", en: "Lettuce", gen: "zelene salate", category: "vegetables", names: ["Zelena salata","Zelena salata (sve sorte)"] }, // extension: not in the task list, same pattern as karfiol/limun
  { slug: "zelje", slugEn: "pickling-cabbage", sr: "Zelje", en: "Pickling cabbage", gen: "zelja", category: "vegetables", names: ["Zelje (sve sorte)"] },
]
