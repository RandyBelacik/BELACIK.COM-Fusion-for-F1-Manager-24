# BELACIK.COM Fusion (for F1 Manager 24) – maturitná práca

Tento repozitár je **praktická časť maturitnej práce** autora Randy Belacik (GitHub
[RandyBelacik](https://github.com/RandyBelacik)).

**Téma práce:** *Databázový a analytický systém pre spracovanie dát z motoršportu*
(v osnove pod pracovným názvom aplikácie *Motorsport Lens*, dnes **BELACIK.COM Fusion**).

**Cieľ práce:** vytvoriť systém na získavanie, ukladanie, spracovanie a analýzu dát z pretekárskych
simulátorov. Prvou podporovanou hrou je F1 Manager 24. Systém sa postupne rozširuje o štatistiky,
grafy, porovnávanie jazdcov a tímov a experimentálne funkcie strojového učenia.

Výsledkom je webová aplikácia **BELACIK.COM Fusion**. Hráč do nej nahrá uloženú hru (`.sav`) z
F1 Manager 24 a aplikácia z nej zostaví relačnú databázu jeho kariéry: jazdcov, tímy, kalendár,
tréningy, kvalifikácie, výsledky pretekov, zastávky v boxoch, zmluvy, financie, budovy a vývoj
súčiastok auta. Z nich počíta poradie šampionátu, porovnania jazdcov a tímov, štatistiky zastávok,
finančnú históriu tímov a grafy vývoja sezóny.

| | |
|---|---|
| Typ práce | maturitná práca, praktická časť (softvérový projekt) |
| Aplikácia | Next.js 16, React 19, TypeScript, PostgreSQL (Neon), Drizzle ORM, Apache ECharts |
| Zdroj dát | uložené hry F1 Manager 24 (Frontier Developments, 2024) |
| Nasadenie | Vercel, každý návštevník má vlastný súkromný pracovný priestor |
| Verzie | `Build 0.1.N`, kde N je počet commitov v histórii (zobrazené v pätičke stránky) |

## Osnova a stav kapitol

Kapitoly tohto dokumentu presne kopírujú schválenú osnovu práce. Stav hovorí, čo je v aplikácii
naozaj hotové (overené k Build 0.1.20).

| Kapitola | Obsah | Stav |
|---|---|---|
| **1 Teoretická časť** | | |
| 1.1 Motoršport a význam dátovej analýzy | dáta v motoršporte, hodnotenie výkonu, rozhodovanie | napísané |
| 1.2 Pretekárske simulátory a F1 Manager 24 | hra ako zdroj dát, štruktúra uloženej hry | napísané |
| 1.3 Databázy a spracovanie údajov | relačný model, väzby, operácie, čistenie a konzistentnosť | napísané |
| 1.4 Analýza existujúcich riešení a technologický stack | state of the art vrátane DatabaseEditor, zvolené technológie | napísané |
| 1.5 Data visualization a športové štatistiky | tabuľky, grafy, porovnávacie ukazovatele | napísané |
| 1.6 Artificial Intelligence (AI) a Machine Learning (ML) | princípy AI/ML, vzorce, predikčné modely, obmedzenia | napísané (teória) |
| **2 Praktická časť** | | |
| 2.1 System architecture | časti aplikácie, tok dát, bezpečnosť, nasadenie | implementované |
| 2.2 Data extraction | čítanie uloženej hry F1 Manager 24 | implementované, overené na reálnej uloženej hre |
| 2.3 Database design a implementácia | schéma, import, aktualizácia, kontrola správnosti | implementované |
| 2.4 User interface (UI) a správa dát | prezeranie, filtrovanie, vyhľadávanie, správa importov | implementované |
| 2.5 Data analytics | štatistiky, porovnania, vizualizácie, zistenia | implementované |
| 2.6 AI/ML analytický modul | vzorce v dátach, odpovede na otázky používateľa | **plánované**, zatiaľ neimplementované |
| 2.7 Predictive analytics a hypotetické scenáre | predikcie a scenáre s vyhodnotením presnosti | **plánované**, zatiaľ neimplementované |
| 2.8 Testing a vyhodnotenie systému | testy, výsledky, ďalšie rozšírenie | implementované |

Text je pripravený tak, aby sa dal prevziať do oficiálnej práce a upraviť štylisticky. Všetky čísla v
praktickej časti pochádzajú z kódu v tomto repozitári alebo z overenia na reálnej uloženej hre; pri
tvrdeniach, ktoré overené nie sú, je to výslovne uvedené. Kapitoly 2.6 a 2.7 opisujú návrh, nie hotovú
funkciu. Technická dokumentácia (v angličtine) je v priečinku [`docs/`](docs/).

---

## Úvod

Motoršport patrí k športom, ktoré produkujú najviac dát: každé auto Formuly 1 posiela počas pretekov
telemetriu, tímy vyhodnocujú časy kôl, zastávky v boxoch aj financie a výsledky sa uchovávajú
desaťročia. Manažérske simulácie, napríklad F1 Manager 24, tento svet napodobňujú. Hráč vedie tím,
rozhoduje o stratégii, vývoji auta, zmluvách a rozpočte, a hra si pritom ukladá veľké množstvo údajov.
Tie však zostávajú skryté v súbore uloženej hry a samotná hra ich ukazuje len po častiach.

Práca sa zaoberá tým, ako tieto dáta získať, uložiť do relačnej databázy a premeniť na prehľadné
štatistiky. Praktickým výstupom je verejná webová aplikácia, do ktorej ktokoľvek nahrá svoju uloženú
hru a uvidí analýzu vlastnej kariéry bez inštalácie a programovania. S rastom projektu sa má rozšíriť
o experimentálne metódy strojového učenia a predikcie, ktorých návrh a obmedzenia práca tiež opisuje.

## Ciele práce

1. Analyzovať formát uloženej hry F1 Manager 24 a zistiť, ktoré údaje obsahuje.
2. Navrhnúť relačný dátový model, ktorý tieto údaje uloží bez straty historickej presnosti.
3. Implementovať import, ktorý dáta overí a uloží celé alebo vôbec (transakčne).
4. Definovať a implementovať štatistické ukazovatele s jasnými pravidlami (chýbajúca hodnota nie je
   nula).
5. Vytvoriť webové rozhranie, ktoré dáta zobrazí prehľadne podľa zásad vizualizácie dát.
6. Zabezpečiť, aby si každý používateľ videl len svoje dáta, a overiť funkčnosť automatickými testami.
7. Navrhnúť a experimentálne overiť modul strojového učenia a jednoduché predikcie vrátane
   vyhodnotenia ich presnosti (rozsah podľa množstva a kvality dát; zatiaľ len návrh).

## Stav: čo je hotové

- **Implementované:** čítanie uloženej hry priamo v prehliadači, mapovanie tabuliek hry na vlastný
  dátový model, validácia na serveri, uloženie v jednej transakcii, súkromné pracovné priestory,
  poradie jazdcov a konštruktérov, detail pretekov (vrátane tréningov a zastávok), jazdca (hodnotenia,
  zmluva, celková kariéra), tímu (financie, personál, budovy, vývoj auta) a sezóny, sekcia *Operations*
  (zmluvy a trh jazdcov, financie, vývoj auta, budovy, posádky v boxoch), porovnania, grafy, analytický
  pracovný priestor (vypočítané ukazovatele po kolách v synchronizovaných grafoch), zistenia sezóny,
  verejná úvodná stránka a dokumentácia oddelené od aplikácie.
- **Overené:** mapovanie bolo overené na reálnej uloženej hre (build hry 1.11.0). Body vypočítané z
  importovaných výsledkov sa zhodujú s tabuľkou šampionátu, ktorú si ukladá samotná hra, pre každého
  jazdca. Túto kontrolu aplikácia opakuje pri každom importe.
- **Čiastočne:** podporovaný je len F1 Manager 24; iné buildy hry môžu mať inú schému (import vtedy
  skončí chybou so zoznamom nájdených tabuliek, nič sa neodhaduje). Význam niektorých kódov (pozície
  6 a 7 v tíme, jednotky hodnôt súčiastok) nie je overený a aplikácia to pri nich uvádza.
- **Plánované:** AI/ML modul (2.6), predikcie a hypotetické scenáre (2.7), používateľské účty (zatiaľ
  súkromný odkaz), ďalšie simulátory ako zdroje dát.

Podrobnosti: [`docs/DEVELOPMENT_PROGRESS.md`](docs/DEVELOPMENT_PROGRESS.md),
[`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

---

## 1 Teoretická časť

### 1.1 Motoršport a význam dátovej analýzy

**Aké dáta motoršport produkuje.** V motoršporte, a najmä vo Formule 1, vzniká niekoľko vrstiev dát:

| Vrstva | Príklady | Typická granularita |
|---|---|---|
| Výsledky | poradie v cieli, štartová pozícia, počet kôl, stav (dokončil, DNF, DSQ), body | jeden riadok na jazdca a podujatie |
| Kvalifikácia a tréningy | poradie, najrýchlejšie kolo, odstup od najlepšieho, počet kôl | jeden riadok na jazdca a časť podujatia |
| Časovanie | časy kôl a sektorov, zastávky v boxoch, typ pneumatík | jeden riadok na kolo alebo zastávku |
| Telemetria | rýchlosť, otáčky, plyn, brzda, prevodový stupeň, poloha na trati | desiatky vzoriek za sekundu |
| Tím a podnik | zmluvy, platy, rozpočet, budovy, vývoj súčiastok | jeden riadok na zmluvu, transakciu, súčiastku |
| Kontext | kalendár, okruhy, tímy, prestupy jazdcov, pravidlá bodovania | podľa sezóny |

Aplikácia pracuje s výsledkami, kvalifikáciou a tréningami, so zastávkami v boxoch, s údajmi o tíme a
s kontextom, pretože tie uloženie hry F1 Manager 24 obsahuje v ucelenej podobe (pozri 1.2).
Telemetriu ani jednotlivé kolá uložená hra v použiteľnej podobe neobsahuje.

**Ako dáta pomáhajú hodnotiť výkon.** Samotný počet bodov hovorí o výsledku, nie o výkone. Preto sa
používajú odvodené ukazovatele, napríklad:

- priemerná cieľová a štartová pozícia a ich rozdiel (získané alebo stratené pozície),
- podiel dokončených pretekov (spoľahlivosť),
- súboj s tímovým kolegom v kvalifikácii a v pretekoch (rovnaké auto, teda najférovejšie porovnanie),
- body na štart, počet víťazstiev, pódií a pole position,
- vývoj kumulatívnych bodov počas sezóny,
- medián času zastávky v boxoch (výkon mechanikov),
- vývoj zostatku na účte tímu a rozdelenie príjmov a výdavkov.

Definície všetkých ukazovateľov sú na jednom mieste v kóde (`src/lib/analytics`) a opísané v
[`docs/ANALYTICS_METHODOLOGY.md`](docs/ANALYTICS_METHODOLOGY.md) aj v dokumentácii aplikácie (stránka *Methodology*).
Dôležité pravidlo: chýbajúca hodnota sa nikdy nepočíta ako nula (napr. jazdec bez štartu nemá
priemernú pozíciu 0, ale „—“).

**Dáta pri rozhodovaní.** Tímy F1 využívajú dáta pri voľbe stratégie (kedy zastaviť v boxoch, na aké
pneumatiky), pri vývoji auta a pri hodnotení jazdcov. Dáta sa dostávajú aj k fanúšikom: Formula 1 a
Amazon Web Services spolupracujú na grafikách „F1 Insights“, ktoré počas prenosu ukazujú
napr. pravdepodobnosti stratégií a porovnania výkonu [6]. V manažérskej hre robí hráč podobné
rozhodnutia (stratégia, vývoj auta, výber jazdcov, rozpočet) a analýza jeho vlastnej kariéry mu
ukazuje, ktoré rozhodnutia fungovali.

**Pravidlá sa menia, dáta s nimi.** Príkladom je bod za najrýchlejšie kolo: v sezóne 2024 ho dostal
jazdec v prvej desiatke, od sezóny 2025 ho FIA zrušila [7]. Analytický systém preto musí poznať
pravidlá platné v danej sezóne. Aplikácia body neodhaduje podľa pravidiel, ale berie ich z uloženej
hry a výsledok kontroluje voči tabuľke šampionátu, ktorú si vedie hra.

### 1.2 Pretekárske simulátory a F1 Manager 24

**Hra.** F1 Manager 24 je manažérska simulácia Formuly 1 od štúdia Frontier Developments, vydaná
23. júla 2024 pre PC a konzoly [1]. Hráč neriadi auto, ale tím: stratégiu, vývoj, financie a jazdcov.
Verzia 24 pridala možnosť vytvoriť vlastný tím. Hra je licencovaná, preto obsahuje skutočné tímy,
jazdcov a okruhy sezóny 2024 a k tomu juniorské série F2 a F3.

**Prečo je to vhodný zdroj dát.** Na rozdiel od skutočnej F1 sú tu dáta kariéry *hráča*: alternatívna
história, ktorú nikde inde nenájde. Hra ich zároveň uchováva štruktúrovane, v relačnej databáze.

**Štruktúra uloženej hry** (zistené analýzou reálneho súboru, build hry 1.11.0, podrobne v
[`docs/DATA_EXTRACTION.md`](docs/DATA_EXTRACTION.md)):

1. Súbor `.sav` začína hlavičkou formátu GVAS (ukladací formát Unreal Engine) s verziou hry.
2. Za ňou je prúd dát komprimovaný algoritmom zlib (RFC 1950 [9]).
3. Po dekompresii obsahuje dve celé databázy **SQLite** [8]: aktuálny stav kariéry (331 tabuliek) a
   staršiu kópiu tej istej kariéry. Aplikácia vyberie tú, ktorá má viac výsledkov pretekov.

**Typy údajov, ktoré aplikácia využíva:**

| Tabuľky hry (výber) | Obsah | Využitie |
|---|---|---|
| `Races`, `Races_Tracks` | kalendár, okruh, stav podujatia, deň konania | sezóny a podujatia |
| `Races_Results`, `Races_QualifyingResults`, `Races_SprintResults` | poradie, štart, kolá, body, časy | výsledky a kvalifikácie |
| `Races_PracticeResults` | najlepšie kolo a počet kôl v tréningoch FP1–FP3 | tréningy |
| `Races_PitStopTimings`, `Races_PitStopResults` | trvanie jednotlivých fáz zastávky, ocenenie za najrýchlejšiu zastávku | zastávky v boxoch |
| `Staff_BasicData`, `Staff_DriverData`, `Staff_GameData` | meno, dátum narodenia, národnosť, číslo, predajnosť, agresivita | jazdci a personál |
| `Staff_PerformanceStats` | hodnotenia (napr. brzdenie, predbiehanie; u inžinierov napr. aerodynamika) | hodnotenia ľudí |
| `Staff_Contracts` | tím, pozícia, plat, bonusy, koniec zmluvy | zmluvy |
| `Staff_Driver_RaceRecord…` | kariérne štatistiky jazdca pred začiatkom hry a po sezónach | celková kariéra |
| `Finance_TeamBalance`, `Finance_Transactions` | zostatok na účte, každá príjmová a výdavková položka | financie |
| `Buildings_HQ`, `Buildings` | budovy sídla tímu, ich úroveň a stav | budovy |
| `Parts_Designs`, `Parts_Designs_StatValues`, `Parts_CarLoadout` | návrhy súčiastok, ich vlastnosti, čo je namontované | vývoj auta |
| `Teams`, `Teams_Colours` | názov, farby (ARGB), séria (F1/F2/F3) | tímy, farby v grafoch |
| `Races_DriverStandings` | poradie šampionátu podľa hry | kontrola správnosti importu |
| `Player`, `Player_State` | tím hráča, začiatok kariéry, aktuálny deň v hre | rozsah importu, dátum stavu |

**Zistené špecifiká, ktoré treba ošetriť:** dátumy sú uložené ako poradové číslo dňa (epocha
30. 12. 1899, napr. 45353 = 2. 3. 2024); mená sú buď lokalizačné kľúče, alebo doslovné reťazce;
výsledky F2 a F3 sú v rovnakých tabuľkách ako F1 a musia sa odfiltrovať; sezóny pred začiatkom
kariéry obsahujú len čiastočnú históriu, a preto sa neimportujú; auto bez zastávky má v tabuľke
ocenení ako čas najväčšie možné číslo s pohyblivou čiarkou (približne 3,4 · 10^38), ktoré treba
čítať ako „bez času“. Každý takýto predpoklad aplikácia pri importe vypíše ako upozornenie.

### 1.3 Databázy a spracovanie údajov

**Relačný model.** Relačný model navrhol E. F. Codd v roku 1970 [2]. Dáta sú v tabuľkách (reláciách),
riadok je jeden záznam a vzťahy medzi tabuľkami vyjadrujú hodnoty kľúčov, nie fyzické ukazovatele.
Základné pojmy:

- **primárny kľúč** jednoznačne identifikuje riadok (napr. `drivers.id`),
- **cudzí kľúč** odkazuje na riadok inej tabuľky (napr. `race_results.driver_id → drivers.id`),
- **väzby** 1:N (sezóna má veľa pretekov) a M:N cez spojovaciu tabuľku (jazdec jazdí za rôzne tímy
  v rôznych sezónach),
- **normalizácia**: každý fakt je uložený raz, aby nevznikali rozpory.

**Dátový model aplikácie** (PostgreSQL, schéma v `src/db/schema.ts`, opis v
[`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md)):

```
workspaces 1─N data_sources 1─N seasons 1─N races 1─N race_results N─1 drivers
                    │                          │  │                 └──N─1 teams
                    └─1─N imports              │  ├─1─N qualifying_results
                                               │  ├─1─N practice_results
                                               │  ├─1─N pit_stops 1─N pit_stop_stages
                                               │  └─1─N pit_stop_awards
                                               └─N─1 circuits
data_sources 1─N contracts (jazdec ALEBO člen personálu) N─1 teams
data_sources 1─N finance_transactions, team_facilities, part_designs 1─N part_design_stats
```

Rozhodnutia, ktoré majú teoretický základ:

- **Výsledok ukladá tím z daného podujatia**, nie aktuálny tím jazdca. Inak by prestup jazdca
  spätne zmenil históriu.
- **Poradie šampionátu sa neukladá, ale vždy odvodzuje** z výsledkov. Uložené poradie by sa mohlo
  rozísť s výsledkami (porušenie normalizácie).
- **Každý záznam patrí k jednému zdroju dát** (`data_sources`) a ten k jednému pracovnému priestoru.
  Kariéry rôznych hráčov sa nikdy nemiešajú.
- **Zmluva patrí buď jazdcovi, alebo členovi personálu**, nikdy obom (tzv. exkluzívny oblúk). Databáza to
  vynucuje obmedzením `CHECK (num_nonnulls(driver_id, staff_id) = 1)`.

**Základné operácie** sú SELECT, INSERT, UPDATE a DELETE (CRUD). Import robí *upsert* (vlož alebo
aktualizuj podľa kľúča zo zdroja), všetko v **jednej transakcii**: buď sa uloží celý import, alebo nič.

**Čistenie a konzistentnosť dát.** Kvalita dát nie je len presnosť; Wang a Strong [3] ju opisujú
viacerými rozmermi, napr. úplnosť, konzistentnosť, aktuálnosť a interpretovateľnosť. V aplikácii sa
to premieta takto:

| Rozmer | Riešenie v aplikácii |
|---|---|
| Správnosť formátu | každý záznam prechádza schémou (knižnica Zod), dáta z prehliadača sa považujú za nedôveryhodné |
| Konzistentnosť | relačné kontroly (napr. dve rôzne autá nemôžu mať rovnakú cieľovú pozíciu, víťazstiev nemôže byť viac ako štartov), obmedzenia `CHECK`, `UNIQUE` a cudzie kľúče v databáze |
| Úplnosť | chýbajúca hodnota zostane `NULL` a zobrazí sa ako „—“, nikdy nie ako 0 |
| Aktuálnosť | každý import si pamätá dátum stavu uloženej hry; stavové údaje (zmluvy, financie) sa pri novom importe nahradia celé |
| Duplicity | rovnaký súbor (odtlačok SHA-256) sa neimportuje dvakrát |
| Overiteľnosť | body z výsledkov sa porovnajú s tabuľkou šampionátu z hry |

### 1.4 Analýza existujúcich riešení a technologický stack

**Existujúce riešenia (state of the art):**

| Riešenie | Čo robí | Dáta | Rozdiel oproti tejto práci |
|---|---|---|---|
| **DatabaseEditor** (IUrreta) [4] | editor uloženej hry F1 Manager 23/24: úprava jazdcov, zmlúv, kalendára | uložená hra, sql.js + pako | slúži na *úpravu* hry, nie na analýzu kariéry; licencia GPL-3.0 (v `package.json` uvedené LGPL-3.0-or-later), preto sa jeho kód nepreberá, len sa z neho čerpá ako z referencie |
| **F1-Manager-2022-SaveFile-Repacker** (xAranaktu) | rozbalenie a zabalenie uloženej hry F1 Manager 2022 | uložená hra | nástroj na formát súboru, bez analýzy |
| **Racing League Tools** | nahrávanie telemetrie z hier F1 (UDP) pre ligy | telemetria hier F1 (nie Manager) | iná hra aj iný typ dát |
| **FastF1** [5] | knižnica v Pythone: výsledky, časovanie a telemetria skutočnej F1 | oficiálne časovanie, Jolpica-F1 | skutočná F1, nie kariéra v hre; určená programátorom |
| **Jolpica-F1** | otvorené API s historickými výsledkami F1, nástupca rozhrania Ergast | databáza skutočných výsledkov | skutočná F1; inšpirácia pre dátový model |

Medzera, ktorú práca rieši: neexistuje verejná webová aplikácia, ktorá by z uloženej hry
F1 Manager 24 zostavila databázu kariéry a ukázala štatistiky bez inštalácie a programovania.

**Technologický stack** (podrobne s dôvodmi v [`docs/TECHNOLOGY_STACK.md`](docs/TECHNOLOGY_STACK.md)):

| Oblasť | Voľba | Dôvod |
|---|---|---|
| Jazyk | TypeScript (strict) | typová kontrola od databázy po UI |
| Webový framework | Next.js 16 (React 19) | serverové komponenty: databáza je dostupná len zo servera |
| Databáza | PostgreSQL (Neon), lokálne PGlite | relačná integrita, obmedzenia, transakcie; testy bežia na rovnakom SQL |
| ORM | Drizzle ORM | schéma ako kód, blízko SQL, bez generovania klienta |
| Validácia | Zod | kontrola dát z nedôveryhodného zdroja |
| Čítanie uloženej hry | DecompressionStream + sql.js (SQLite vo WebAssembly), vo Web Workeri | súbor sa neodosiela na server; Vercel Hobby prijme max. 4,5 MB |
| Grafy | Apache ECharts [10] | interaktívne grafy s mnohými sériami |
| Štýly | Tailwind CSS 4 | jednotné dizajnové tokeny |
| Testy | Vitest, Playwright | jednotkové a integračné testy, kontrola v prehliadači |
| Vývoj a nasadenie | Git, GitHub, Vercel | každá zmena cez pull request, automatické nasadenie |

### 1.5 Data visualization a športové štatistiky

**Princípy.** Tufte [11] odporúča, aby väčšina „atramentu“ grafu zobrazovala dáta (pomer data-ink)
a aby graf neobsahoval ozdoby bez informácie (chartjunk). Cleveland a McGill [12] experimentálne
ukázali, že ľudia najpresnejšie porovnávajú pozíciu na spoločnej osi a dĺžku, menej presne uhol a
plochu. Z toho vyplýva: na porovnanie čísel stĺpce alebo body na spoločnej osi, nie koláčové grafy.

**Ako sa to uplatňuje v aplikácii:**

| Otázka | Zobrazenie | Prečo |
|---|---|---|
| Kto vedie a o koľko? | tabuľka poradia s bodmi a odstupom | presné hodnoty sa čítajú z tabuľky, nie z grafu |
| Ako sa vyvíjal šampionát? | čiarový graf kumulatívnych bodov po kolách | čas na osi x, poradie je vidieť z výšky čiar |
| Koľko bodov v ktorom kole? | stĺpcový graf | porovnanie dĺžok na spoločnej osi |
| Ktorý tím má najrýchlejších mechanikov? | vodorovné stĺpce zoradené podľa mediánu | poradie aj rozdiely sú vidieť na jednej osi |
| Kde sa v zastávke stráca čas? | rozložený pruh podľa fáz zastávky | dĺžka každej fázy na spoločnej osi |
| Ako sa menil rozpočet tímu? | schodový čiarový graf zostatku | zostatok sa mení skokovo pri každej transakcii |
| Aký je profil jazdca? | radarový graf a pruhy hodnotení | radar ukáže tvar profilu, pruhy presné hodnoty (radar sám je pre presné porovnanie slabší, preto sú pri ňom aj pruhy) |
| Kto je lepší z dvoch jazdcov? | porovnávacia matica a súboj s kolegom | rovnaké metriky vedľa seba, najlepšia hodnota zvýraznená |
| Ktorý tím je ktorý? | farba tímu z hry pri mene a v grafoch | farba nesie význam, nie ozdobu |

Ďalšie pravidlá v UI: čísla majú tabulárne číslice, aby boli stĺpce zarovnané; čísla sú zarovnané
doprava; P1–P3 majú jemné odlíšenie; chýbajúce hodnoty sa zobrazujú ako „—“. Ak by jedna hodnota
ostatné v grafe „sploštila“ (napr. vlastný tím hráča s mnohonásobne väčším rozpočtom), graf ju
vynechá a napíše to pod seba; tabuľka ju uvádza vždy.

### 1.6 Artificial Intelligence (AI) a Machine Learning (ML)

**Pojmy.** Russell a Norvig [21] chápu umelú inteligenciu ako návrh *agentov*, ktorí vnímajú
prostredie a konajú tak, aby dosiahli čo najlepší (pri neistote čo najlepší očakávaný) výsledok.
Strojové učenie je jej časť: Mitchell [22] hovorí, že program sa učí zo skúsenosti *E* vzhľadom na
úlohu *T* a mieru výkonu *P*, ak sa jeho výkon na úlohe *T* meraný *P* so skúsenosťou *E* zlepšuje.
V tejto práci by *E* boli dáta kariéry, *T* napríklad odhad poradia v ďalších pretekoch a *P* presnosť
tohto odhadu.

**Základné typy úloh:**

| Typ | Čo robí | Príklad na dátach z hry |
|---|---|---|
| Učenie s učiteľom: regresia | odhaduje číslo zo známych príkladov | cieľová pozícia podľa kvalifikácie a hodnotení jazdca |
| Učenie s učiteľom: klasifikácia | priraďuje triedu | dokončí / nedokončí, bodovaná pozícia áno / nie |
| Učenie bez učiteľa: zhlukovanie | hľadá skupiny podobných záznamov (rozpoznávanie vzorcov) | typy jazdcov podľa profilu hodnotení |
| Modely párového porovnania | z výsledkov súbojov odhadne „silu“ každého účastníka | Bradley–Terry [24]: pravdepodobnosť, že jazdec A skončí pred jazdcom B |

**Predikčný model a jeho overenie.** Model sa naučí na jednej časti dát a overuje sa na inej, ktorú
pri učení nevidel; inak nameraná presnosť klame. Hastie, Tibshirani a Friedman [23] opisujú hlavné
riziko, *preučenie* (overfitting): zložitý model si zapamätá náhodu v trénovacích dátach a na nových
dátach je horší než jednoduchý. Bežnou ochranou je krížová validácia a porovnanie s jednoduchou
základnou metódou (baseline), napríklad „poradie bude rovnaké ako v aktuálnom šampionáte“. Keď model
predpovedá pravdepodobnosti, ich kvalitu meria napr. Brierovo skóre [25]: priemer štvorcov rozdielu
medzi predpovedanou pravdepodobnosťou a skutočným výsledkom (0 je dokonalé).

**Otázky v prirodzenom jazyku.** Veľké jazykové modely vedia odpovedať na otázky, ale môžu vytvoriť
vierohodne znejúcu odpoveď, ktorá v dátach nie je. Pri štatistikách je preto bezpečnejšie, aby model
otázku len priradil k pripravenému dotazu do databázy a odpoveď vznikla výpočtom z dát, s odkazom na
stránku, kde sa dá overiť.

**Možnosti a obmedzenia pri dátach zo simulátora:**

- *Malá vzorka.* Overená uložená hra obsahuje 7 odohraných pretekov jednej sezóny s 11 tímami.
  Na spoľahlivý model treba viac sezón alebo viac uložených hier tej istej kariéry.
- *Model sa učí hru, nie realitu.* Výsledky vytvára simulačný model hry so skrytými pravidlami a
  hodnoteniami; naučený model teda opisuje správanie hry, nie skutočnú Formulu 1.
- *Rozhodnutia hráča.* Stratégia a vývoj auta hráčovho tímu menia výsledky, takže dáta nie sú
  nezávislé pozorovania.
- *Chýbajú časy kôl a telemetria* (pozri 1.1), teda dáta, na ktorých stojí väčšina analytiky v
  skutočnom motoršporte.
- *Oddelenie od meraných údajov.* Predpoveď nie je fakt. Aplikácia doteraz ukazuje len namerané a
  vypočítané hodnoty; každý odhad musí byť oddelený a označený (pozri 2.6).

---

## 2 Praktická časť

### 2.1 System architecture - návrh architektúry systému

**Funkčné požiadavky:**

| # | Požiadavka | Stav |
|---|---|---|
| F1 | Import uloženej hry F1 Manager 24 cez webový prehliadač | hotové |
| F2 | Poradie jazdcov a konštruktérov, odvodené z výsledkov | hotové |
| F3 | Detail sezóny, pretekov (výsledky, kvalifikácia, tréningy, zastávky), jazdca a tímu | hotové |
| F4 | Porovnanie jazdcov a tímov | hotové |
| F5 | Zmluvy, hodnotenia, financie, budovy, vývoj auta a zastávky v boxoch | hotové |
| F6 | História importov s počtami vložených, zmenených a nezmenených záznamov | hotové |
| F7 | Súkromný pracovný priestor pre každého návštevníka, otvoriteľný odkazom na inom zariadení | hotové |

**Nefunkčné požiadavky:** súbor sa neodosiela na server (veľkosť aj súkromie), import je transakčný,
chybný alebo neznámy súbor skončí zrozumiteľnou chybou, aplikácia beží na bezplatných službách
(Vercel Hobby, Neon Free), rozhranie je čitateľné aj na mobile a spĺňa kontrast podľa WCAG 2.2 AA.

**Architektúra a tok dát** od uloženej hry po zobrazenie:

```
Prehliadač                                   Server (Vercel)                    Databáza (Neon)
───────────                                  ───────────────                    ───────────────
.sav súbor
  └─ Web Worker: GVAS → zlib → SQLite
       └─ adaptér F1M24 → kanonický dataset ─▶ Server Action: veľkosť, gzip,
          (JSON, gzip)                          schéma Zod, kontroly konzistencie
                                                └─ 1 transakcia ─────────────────▶ PostgreSQL
Stránky (React Server Components) ◀───────────── služby s obmedzením na pracovný priestor ◀─┘
```

- **Adaptér** (`src/ingestion/adapters/f1m24`) prevedie tabuľky hry na *kanonický dataset*,
  formát nezávislý od hry. Nový zdroj dát (iná hra) znamená nový adaptér, nie zmenu databázy.
- **Server** dataset znova celý overí, pretože všetko z prehliadača je nedôveryhodné.
- **Služby** (`src/services`) sú jediné miesto, ktoré číta databázu. Každý dotaz je obmedzený na
  pracovný priestor používateľa (funkcia `scoped()`), aj vyhľadanie podľa čísla záznamu.
- **Analytika** (`src/lib/analytics`) sú čisté funkcie bez prístupu k databáze, preto sa dajú
  jednoducho testovať.

**Bezpečnosť a ochrana súkromia.**

- Uložená hra je osobný údaj: spracuje sa v prehliadači a na server ide len vybraný obsah.
- Súbor ani dáta z prehliadača sa nikdy nespúšťajú; server ich považuje za nedôveryhodné a celé overí.
- Prístup k dátam má len držiteľ tajného odkazu pracovného priestoru (128 náhodných bitov, cookie
  `httpOnly`). Pracovné priestory neotvorené 90 dní sa zmažú.
- Prihlasovacie údaje k databáze sú len v premenných prostredia na serveri, nikdy v repozitári ani v
  kóde pre prehliadač. Pre núdzové situácie existuje vypínač importov (`DISABLE_WEB_IMPORTS=1`).

**Nasadenie a verzovanie.** Kód je na GitHube, každá zmena prechádza pull requestom do vetvy `main`. Vercel po zlúčení
automaticky zostaví aplikáciu, spustí migrácie databázy a nasadí novú verziu. Číslo verzie
`Build 0.1.N` sa počíta z počtu commitov a zobrazuje sa v pätičke spolu s identifikátorom commitu,
takže je vždy jasné, ktorá verzia beží.

### 2.2 Data extraction - získavanie dát z F1 Manager 24

Formát uloženej hry bol preskúmaný na reálnom súbore (pozri 1.2). Projekt DatabaseEditor [4] slúžil
len ako orientácia, čo uložená hra obsahuje; jeho kód sa nepreberá (licencia GPL-3.0) a každé zistenie
bolo overené samostatne. Vlastný parser hľadá v súbore hlavičku zlib a databázu SQLite podľa ich
špecifikácií [8], [9].

Postup v prehliadači (Web Worker, aby sa stránka nezasekla):

1. Overenie, že súbor je GVAS alebo priamo SQLite (podľa obsahu, nie prípony), limit veľkosti.
2. Vyhľadanie hlavičky zlib (kontrola podľa RFC 1950), dekompresia s limitom na veľkosť výsledku.
3. Nájdenie databáz SQLite podľa ich hlavičky, výber tej s najviac výsledkami.
4. Kontrola, že existujú potrebné tabuľky a stĺpce; inak chyba so zoznamom nájdených tabuliek.
5. Mapovanie na kanonický dataset a lokálne kontroly konzistencie.
6. Odoslanie komprimovaného JSON na server.

Zistenia o rozšírených údajoch (overené na reálnej uloženej hre):

- Čas zastávky v boxoch je súčet jej fáz (zdvihnutie auta, povolenie kolies, … uvoľnenie). Pre každú
  ocenenú zastávku prvých pretekov sa tento súčet zhoduje s časom, ktorý hra uvádza v tabuľke
  ocenení (napr. 2,468 s). Prípadné zdržanie pri chybe mechanikov je uložené zvlášť.
- Kniha transakcií začína 1. 1. 2024 a obsahuje každý deň pre všetky tímy F1; zostatok na účte je
  uložený k dátumu uloženej hry. Z toho sa dá spätne vypočítať zostatok v každý deň (pozri 2.5).
- Pri zmluvách jazdcov znamená pozícia 1 a 2 závodnú sedačku, 3 náhradníka. Hodnoty 6 a 7 sa
  vyskytujú, ich význam však nie je overený; aplikácia ich zobrazí ako „Position 6 (unverified)“.
- Pri vlastnostiach súčiastok hra ukladá dve hodnoty (`Value`, `UnitValue`). Jednotky nie sú overené,
  preto aplikácia porovnáva tímy len v rámci jedného stĺpca.

### 2.3 Database design a implementácia databázy

Databáza má 26 tabuliek: 10 základných (pracovné priestory, zdroje, importy, jazdci, tímy, okruhy,
sezóny, preteky, výsledky a kvalifikácie) a 16 tabuliek rozšírených údajov:

| Tabuľka | Obsah |
|---|---|
| `source_snapshots` | dátum stavu uloženej hry a tím hráča |
| `driver_profiles`, `driver_attributes` | profil jazdca a jeho deväť hodnotení |
| `staff_members`, `staff_attributes` | technický riaditeľ, závodní inžinieri, šéf aerodynamiky, športový riaditeľ a ich hodnotenia |
| `contracts` | aktuálne zmluvy (jazdec alebo personál) |
| `driver_career_records` | kariérne štatistiky z hry: pred začiatkom uloženej hry (F1, F2, F3) a po sezónach |
| `practice_results` | tréningy FP1–FP3 |
| `pit_stops`, `pit_stop_stages`, `pit_stop_awards` | zastávky, ich fázy a ocenenia |
| `team_finances`, `finance_transactions` | zostatok a všetky transakcie |
| `team_facilities` | budovy sídla, úroveň a stav |
| `part_designs`, `part_design_stats` | návrhy súčiastok, náklady, vlastnosti, namontovanie |

Výsledky sa pri opakovanom importe *aktualizujú* (upsert, aplikácia spočíta vložené, zmenené a
nezmenené riadky). Rozšírené údaje opisujú stav v jednom okamihu, preto sa pri každom importe toho
istého zdroja v rámci tej istej transakcie celé zmažú a vložia znova. Tak nikdy nezostane stará zmluva
alebo súčiastka, ktorá už v hre neexistuje.

Obmedzenia v databáze (výber): body ≥ 0; cieľová pozícia existuje práve vtedy, keď jazdec dokončil;
úroveň budovy 0–20 a stav 0–1; zmluva patrí práve jednému človeku; v jedných pretekoch je každá
pozícia ocenenia len raz.

**Import, aktualizácia a kontrola správnosti.** Server dataset z prehliadača overí schémou (Zod) a
relačnými kontrolami (napr. dve autá nemajú rovnakú cieľovú pozíciu) a uloží ho v jednej transakcii:
pri akejkoľvek chybe sa neuloží nič. Rovnaký súbor (odtlačok SHA-256) sa druhýkrát neimportuje. Po
uložení sa poradie šampionátu vypočíta z výsledkov a porovná s tabuľkou z hry; nezhoda sa v správe o
importe vypíše aj s príkladom jazdca.

### 2.4 User interface (UI) a správa dát

**Stránky:** prehľad sezóny, sezóny, preteky (výsledky, kvalifikácia, tréningy FP1–FP3, zastávky
s rozkladom na fázy, ocenenia), jazdci (štatistiky, súboj s kolegom, hodnotenia, zmluva, profil,
celková kariéra, tréningy, zastávky), tímy (štatistiky, financie, personál, vývoj auta, budovy),
*Operations* (zmluvy a trh jazdcov, financie všetkých tímov, vývoj auta, budovy, posádky v boxoch),
porovnania a správa dát (import, história, zdroje). Mimo aplikácie je verejná úvodná stránka (`/`),
dokumentácia (`/docs`: začíname, súkromie, metodika, prehľad dát) a stránka o projekte (`/about`).

**Informačná architektúra.** Navigácia je usporiadaná podľa úloh používateľa do skupín
*Championship* (prehľad, sezóny, kalendár a výsledky), *Drivers*, *Constructors*, *Analysis*
(pracovný priestor a porovnania), *Operations* (údaje o chode tímov, ktoré sú len v uloženej hre) a
*Data* (import, história, zdroje). V aplikácii je to stály ľavý panel so všetkými stránkami, podobne
ako v nástrojoch Grafana [18] alebo v databázových klientoch; horná lišta ukazuje cestu (skupina,
stránka, pri detaile meno jazdca či názov pretekov) a vyhľadávanie. Nadpisy stránok používajú rovnaké
slová ako navigácia. Ak žiadna kariéra v pracovnom priestore nemá prevádzkové údaje, skupina
*Operations* je stlmená s poznámkou, že potrebuje skutočnú uloženú hru. Navigácia je definovaná na
jednom mieste (`components/layout/nav.ts`), z ktorého sa tvorí panel, mobilná ponuka, cesta aj
vyhľadávanie. Adresy stránok sa nezmenili (skupiny trás v Next.js).

**Vizuálny štýl.** Verejná stránka a dokumentácia sú svetlé („papier“), samotná aplikácia je tmavá
grafitová pracovná plocha, aby husté tabuľky a grafy pôsobili ako inžiniersky nástroj a nie ako
webová stránka. Verzie 0.1.16 – 0.1.19 boli celé svetlé s paletou prevzatou z témy Redwood (Oracle
JET 21.1.1 [13]); verzia 0.1.20 ju po vizuálnom audite (`docs/design/VISUAL_AUDIT.md`) nahradila.
Písmo je Archivo s osou šírky: zúžený rez pre nadpisy a čísla, bežný pre text, čísla s rovnakou
šírkou číslic; JetBrains Mono len pre identifikátory. Kontrast každej farby textu voči každej
tmavej ploche bol vypočítaný podľa WCAG 2.2 [14]; najnižší je 4,99 : 1 (tlmený text na vybranom
riadku). Farba má pevné významy: modrozelená len interakcia, fialová len najlepšia hodnota v
porovnávanej skupine (zvyk z časomiery F1), zlatá, strieborná a bronzová len 1. – 3. miesto, červená
len bodka značky a aktívna položka navigácie.

**Farby v grafoch.** Farby tímov sa v grafe použijú, len ak sa dajú rozlíšiť: pre každú dvojicu sa
počíta vzdialenosť v percepčnom farebnom priestore OKLab [19] (najmenej 15) a aj po simulácii
protanopie a deuteranopie podľa modelu Machado a kol. [20] (najmenej 8). Inak sa celý graf prepne na
overenú kategorickú paletu a povie to. Porovnávaní kolegovia z jedného tímu dostanú vždy rôzne farby.

**Práca s dátami.** Dlhé zoznamy (jazdci, tímy, trh jazdcov) majú panel nástrojov podľa vzoru
podnikových dátových mriežok, napr. Interactive Grid v Oracle APEX [15]: vyhľadávanie, filtre, výber
stĺpcov, kompaktné riadky a export zobrazených riadkov do CSV. Voľby stĺpcov si prehliadač pamätá.
Na stránke sezóny je mriežka výsledkov (jazdci × kolá): farba bunky ukazuje výsledok (víťaz, 2. a 3.
miesto, body, bez bodov, nedokončil), tučné číslo pole position, kurzíva najrýchlejšie kolo. Tento
spôsob zobrazenia sezóny používajú encyklopedické prehľady sezón aj komunitný nástroj DatabaseEditor [4].
Globálne vyhľadávanie (Ctrl+K) nájde jazdca, tím, preteky, sezónu aj stránku a dá sa ovládať len
klávesnicou; klávesové skratky zobrazí kláves „?“. Funkcie, ktoré by potrebovali zápis do dát
(úpravy v tabuľke, hromadné akcie), aplikácia zámerne nemá, lebo uloženú hru len číta.

**Vizuálna identita.** Aplikácia nemá logo: značkou je názov produktu vysádzaný písmom („BELACIK.COM“
polotučne, „Fusion“ bežným rezom, bodka v značkovej červenej). Plochy sú ploché s tenkými okrajmi,
bez prechodov farieb, „sklenených“ kariet, žiar a tieňov panelov. Ikony (lucide) majú jednotnú
veľkosť a hrúbku čiary a používajú sa len v navigácii a tlačidlách. Návrh posudzoval nezávislý
kritik podľa váženej hodnotiacej tabuľky v niekoľkých kolách; výsledky aj nedostatky, ktoré zostali,
sú v `docs/design/CRITIC_REVIEW.md`.

**Prepojené zobrazenia.** Na stránke sezóny je tabuľka poradia jazdcov prepojená s grafom bodov:
zaškrtnutím riadku sa jazdec pridá do grafu, ukázaním na riadok sa jeho krivka zvýrazní.

**Pohyb.** Animácie zostali len pri otvorení ponuky a dialógu (100 ms) a pri načítaní stránky
(čiara pod položkou navigácie); grafy sa animujú 300 ms. Ak má používateľ v systéme zapnuté
obmedzenie pohybu (`prefers-reduced-motion`), všetko sa vypne.

**Analytický pracovný priestor.** Pred jeho návrhom bol preskúmaný profesionálny softvér na analýzu
dát v motoršporte a dátovú analytiku: ATLAS (McLaren Applied) [16], RaceWatch (Catapult) [17],
F1 Insights powered by AWS [6], Grafana [18] a ďalšie; podrobný rozbor s rozlíšením overených
funkcií a tvrdení výrobcov je v [`docs/research/motorsport-software-analysis.md`](docs/research/motorsport-software-analysis.md).
Profesionálne nástroje pracujú s telemetriou (stovky senzorov, údaje po kolách a metroch trate),
ktorú uložená hra F1 Manager 24 neobsahuje. Aplikácia preto prevzala princípy, nie konkrétne
analýzy: z ATLAS vypočítané („virtuálne“) parametre a zobrazenie viacerých grafov pod sebou so
spoločným kurzorom a súhrnom za zvolený úsek, z Grafany zdieľaný kurzor, priblíženie a stav zobrazenia
v adrese URL, z RaceWatch spojenie rôznych údajov (poradie, kvalifikácia, výsledky, udalosti) na jednej
časovej osi. Osou je kolo šampionátu. Každý parameter je označený ako *nameraný* (uložený v hre) alebo
*vypočítaný* (so vzorcom v kapitole 2.5 a v dokumentácii, stránka Methodology); nič sa neodhaduje ani nepredpovedá
a chýbajúca hodnota je v grafe medzera. Na prehľade sezóny sú krátke zistenia (napr. najrýchlejší
jazdec na jedno kolo, najvyrovnanejšie výsledky, najtesnejší súboj kolegov), ktoré sa zobrazia, len
ak majú minimálnu vzorku, a odkazujú do pracovného priestoru.

**Stavy:** každá stránka má kostru pri načítaní v tvare stránky, prázdny stav s ďalším krokom (napr.
„Import the save again“ pri kariére importovanej pred pridaním rozšírených údajov, alebo návrhy
dvojíc na porovnanie jazdcov) a chybovú stránku s odkazmi späť do aplikácie.

**Správa dát.** Sekcia *Data* obsahuje import uloženej hry so správou o overení, históriu importov
(počty vložených, zmenených a nezmenených riadkov) a zoznam kariér v pracovnom priestore, kde sa dá
kariéra zmazať a skopírovať súkromný odkaz na otvorenie toho istého priestoru na inom zariadení.
Novšia uložená hra tej istej kariéry sa importuje pod rovnakým názvom a záznamy aktualizuje.

### 2.5 Data analytics - štatistiky a porovnávanie výkonu

Výber definícií (úplný zoznam v [`docs/ANALYTICS_METHODOLOGY.md`](docs/ANALYTICS_METHODOLOGY.md)):

| Ukazovateľ | Definícia |
|---|---|
| Štarty | výsledky hlavných pretekov okrem DNS; šprinty nie sú štarty |
| Priemerná cieľová pozícia | priemer pozícií len z dokončených pretekov (nedokončené sa nedopočítavajú) |
| Podiel DNF | počet DNF ÷ počet štartov |
| Súboj s kolegom | v pretekoch, kde štartovali obaja: dokončenie vyhráva nad nedokončením; ak nedokončil ani jeden, bod nedostane nikto |
| Poradie šampionátu | body zostupne, pri rovnosti viac víťazstiev, potom viac druhých miest atď. |
| Medián čistej zastávky | medián času zastávok bez zdržania; medián preto, lebo pár veľmi pomalých zastávok by priemer skreslil |
| Pohár mechanikov | súčet bodov za ocenenie najrýchlejšej zastávky v sezóne |
| Body, ktoré ešte zostávajú | zostávajúce hlavné preteky × najviac bodov za jedny hlavné preteky v tejto sezóne + zostávajúce šprinty × najviac bodov za šprint; jazdec môže titul ešte získať, ak jeho body + tento súčet dosiahnu body lídra |
| Víťazstvá z pole position | počet hlavných pretekov, ktoré vyhral jazdec z 1. miesta kvalifikácie, z pretekov so známym pole aj víťazom |
| Forma | posledných päť výsledkov hlavných pretekov jazdca v poradí kôl |
| Zostatok v čase | zostatok na konci dňa *d* = zostatok k dátumu uloženia − súčet transakcií po dni *d* |
| Odstup od pole position | (najlepšie kolo jazdca v kvalifikácii − najrýchlejšie kolo kvalifikácie) ÷ najrýchlejšie kolo × 100 %; len ak sú známe oba časy |
| Odstup od tímového kolegu | (kolo jazdca − kolo kolegu) ÷ kolo kolegu × 100 %; záporná hodnota = rýchlejší. Porovnanie v rovnakom aute, preto menej závisí od kvality auta |
| Z kvalifikácie do cieľa | pozícia v kvalifikácii − cieľová pozícia, len dokončené preteky; na rozdiel od získaných pozícií začína od kvalifikácie, takže penalizácia na štarte sa počíta jazdcovi |
| Odjazdená dĺžka pretekov | odjazdené kolá ÷ kolá víťaza × 100 %, pre každého štartujúceho; ukazuje, ako ďaleko sa dostal jazdec, ktorý nedokončil |
| Rozptyl zastávok (IQR) | horný kvartil − dolný kvartil času čistých zastávok tímu (od štyroch zastávok); menej = vyrovnanejšia posádka |
| Podiel zastávok so zdržaním | zastávky so zdržaním ÷ všetky zastávky tímu |
| Priemer cieľovej pozície za 3 kolá | priemer dokončených pozícií v danom kole a dvoch predchádzajúcich; nedokončené preteky sa vynechávajú |
| Hodnotenie (náš priemer) | priemer hodnotení prepočítaných na 0–100; nejde o celkové hodnotenie z hry, ktorého váhy v uloženej hre nie sú |

**Porovnávanie a súvislosti.** Porovnanie jazdcov aj tímov ukazuje rovnaké ukazovatele vedľa seba
(do šiestich naraz, za sezónu alebo celú kariéru) a zvýrazní najlepšiu hodnotu. Súvislosti v dátach
hľadajú zistenia sezóny (napr. najtesnejší súboj kolegov) a analytický pracovný priestor (2.4), kde sa
dajú ukazovatele zobraziť pod sebou na spoločnej osi kôl. Ide o opis odohranej časti sezóny; korelácia
sa nevydáva za príčinu.

### 2.6 AI/ML analytický modul

**Stav: plánované, zatiaľ neimplementované.** Aplikácia dnes neobsahuje žiadny model strojového učenia.
Modul sa doplní, keď bude k dispozícii dosť dát (pozri obmedzenia v 1.6). Navrhovaný postup:

1. **Rozpoznávanie vzorcov bez predpovedí.** Zhlukovanie jazdcov podľa ich deviatich hodnotení
   (`driver_attributes`) na typy, napríklad „silný v kvalifikácii“ a „silný v pretekoch“, a overenie,
   či sa typy líšia aj vo výsledkoch.
2. **Sila jazdcov a tímov.** Model Bradley–Terry [24] z párových súbojov v každých pretekoch (kto
   skončil pred kým). Výstupom je odhad sily s mierou neistoty; pri malej vzorke bude neistota veľká a
   aplikácia ju musí ukázať.
3. **Odpovede na otázky používateľa.** Pevná sada otázok (napr. „kto získal najviac pozícií od
   kvalifikácie?“), každá priradená k existujúcemu výpočtu v `src/lib/analytics`. Odpoveď je vždy
   výpočet z dát s odkazom na stránku, kde sa dá overiť; prípadný jazykový model by otázku len
   priradil k dotazu, nikdy by nevytváral čísla.

Pravidlá: experimentálne výstupy budú v samostatnej, zreteľne označenej časti aplikácie, nikdy medzi
nameranými údajmi; model sa vyhodnotí na dátach, ktoré pri učení nevidel, a porovná sa so základnou
metódou. Ak model základnú metódu neprekoná, práca to uvedie ako výsledok.

### 2.7 Predictive analytics a hypotetické scenáre

**Stav: plánované, zatiaľ neimplementované.**

- **Hypotetické scenáre bez predpovede.** Aplikácia už počíta, koľko bodov ešte zostáva a kto môže
  titul ešte získať (2.5). Na to nadviaže scenár „čo ak“: používateľ zadá výsledky zvyšných pretekov a
  aplikácia podľa pravidiel bodovania danej sezóny prepočíta poradie. Ide o výpočet, nie odhad.
- **Predikcia výsledkov.** Z odhadnutej sily (2.6) sa simuláciou mnohých možných priebehov zvyšných
  pretekov (metóda Monte Carlo) určí pravdepodobnosť umiestnenia v šampionáte.
- **Vyhodnotenie presnosti.** Model sa naučí na prvých *k* kolách a predpovedá kolo *k + 1*; postupne
  pre všetky kolá. Presnosť sa meria Brierovým skóre [25] a porovná s jednoduchou predpoveďou podľa
  aktuálneho poradia. Na to sú vhodné opakované importy tej istej kariéry, ktoré aplikácia už uchováva.
- **Obmedzenia** sa zobrazia pri každej predpovedi: veľkosť vzorky, neistota a to, že model opisuje
  simuláciu hry, nie skutočnú Formulu 1.

### 2.8 Testing a vyhodnotenie systému

Automatické testy (Vitest) bežia na skutočnom SQL (PGlite, PostgreSQL vo WebAssembly):

| Oblasť | Príklady testov |
|---|---|
| Analytika | štarty bez DNS, nedokončené preteky sa nedopočítavajú, poradie pri rovnosti bodov, súboj s kolegom, medián zastávok, spätný výpočet zostatku |
| Formát súboru | kontrola hlavičky zlib, viac databáz v jednom prúde, limit dekompresie, poškodený súbor |
| Adaptér | syntetická uložená hra so všetkými špecifikami, zhoda s tabuľkou šampionátu z hry |
| Import | transakčný návrat pri chybe, duplicitný súbor, historický tím jazdca, oddelenie pracovných priestorov, nahradenie rozšírených údajov pri opakovanom importe, zmluva s dvoma vlastníkmi je odmietnutá na úrovni aplikácie aj databázy |
| Vyhľadávanie | index vyhľadávania obsahuje len záznamy aktuálneho pracovného priestoru |
| Parametre a zistenia | body v kole so šprintom, poradie po kole, odstupy len z časov kôl, medzery pri nedokončených pretekoch, kvartily, zistenia len nad minimálnou vzorkou |
| Farby a najlepšia hodnota | rozlíšiteľnosť farieb tímov aj po simulácii porúch farebného videnia, rôzne farby pre kolegov z tímu, určenie najlepšej hodnoty pri zhode na zobrazenú presnosť |

Stav k 18. 12. 2026 (Build 0.1.20): **95 testov prešlo**; test na reálnej uloženej hre sa spúšťa len
lokálne cez premennú `F1M24_SAMPLE_SAV`, lebo uložená hra sa do repozitára neukladá (naposledy prešiel
v Build 0.1.16; verzie 0.1.17 – 0.1.20 import nemenia). Okrem toho
kontrola typov (`tsc`), lint a produkčný build bez chýb a vizuálna kontrola stránok v prehliadači
(Playwright).

**Výsledky na reálnej uloženej hre.** Import reálnej uloženej hry (kariéra s vlastným tímom, stav k 20. 5. 2024, odohraných 7 z 24 pretekov):

| Údaj | Počet |
|---|---|
| jazdci / tímy F1 | 31 / 11 |
| členovia personálu / zmluvy | 55 / 86 |
| kariérne záznamy jazdcov | 24 |
| riadky tréningov | 374 |
| zastávky v boxoch / ocenenia | 276 / 154 |
| finančné transakcie | 2 604 |
| budovy / návrhy súčiastok | 175 / 189 |
| spolu vložených riadkov | 8 460 |

Body vypočítané z výsledkov sa zhodovali s tabuľkou šampionátu z hry pre všetkých jazdcov a import
nehlásil žiadnu chybu konzistencie.

**Obmedzenia a ďalší vývoj.**

- Podporovaná je len hra F1 Manager 24 (overené na builde 1.11.0).
- Význam niektorých hodnôt (pozície 6 a 7 v zmluvách, jednotky vlastností súčiastok) nie je overený.
- Účty používateľov nahrádza súkromný odkaz; pri jeho strate sa k dátam nedá dostať.
- Možný ďalší vývoj: podpora F1 Manager 23, export do CSV, porovnanie dvoch kariér, vývoj hodnotení
  jazdcov medzi dvoma importmi.
- Podpora ďalších simulátorov: nový zdroj znamená nový adaptér, ktorý vytvorí rovnaký kanonický
  dataset (2.1); databáza, analytika ani rozhranie sa nemenia.
- Kapitoly 2.6 a 2.7 (AI/ML a predikcie) podľa návrhu vyššie.

---

## Záver

Cieľom práce bolo navrhnúť a vytvoriť systém, ktorý z uloženej hry F1 Manager 24 zostaví relačnú
databázu kariéry a ukáže z nej štatistiky. Analýzou formátu sa zistilo, že uložená hra obsahuje
komprimované databázy SQLite, z ktorých aplikácia číta výsledky, tréningy, zastávky v boxoch, zmluvy,
financie, budovy aj vývoj súčiastok. Dátový model v PostgreSQL uchováva historickú príslušnosť jazdcov
k tímom, poradia odvodzuje z výsledkov a integritu vynucuje obmedzeniami priamo v databáze. Správnosť
importu potvrdila zhoda bodov s tabuľkou šampionátu z hry a 95 automatických testov. Výsledkom je
verejná webová aplikácia, v ktorej si každý hráč bez inštalácie pozrie analýzu vlastnej kariéry.
Modul strojového učenia a predikcie (kapitoly 2.6 a 2.7) sú zatiaľ navrhnuté, ale neimplementované;
ich realizácia a vyhodnotenie presnosti sú hlavným krokom ďalšieho vývoja.

*(Záver je návrh; pred odovzdaním ho treba doplniť o vlastné hodnotenie a prínos práce.)*

---

## Zdroje

Bibliografické údaje zdrojov [2], [3], [10], [11], [12], [21] – [25] boli overené vyhľadaním (december 2026).
Pred citovaním v texte práce ich treba prečítať a citovať konkrétne strany.

1. Frontier Developments. *F1 Manager 24*. Videohra, vydaná 23. 7. 2024. Dátum vydania napr.
   GamingBolt: „F1 Manager 24 is Coming to PC and Consoles on July 23“,
   https://gamingbolt.com/f1-manager-2024-is-coming-to-pc-and-consoles-on-july-23
2. CODD, E. F. A Relational Model of Data for Large Shared Data Banks. *Communications of the ACM*,
   1970, roč. 13, č. 6, s. 377–387. DOI 10.1145/362384.362685.
3. WANG, R. Y., STRONG, D. M. Beyond Accuracy: What Data Quality Means to Data Consumers.
   *Journal of Management Information Systems*, 1996, roč. 12, č. 4, s. 5–33.
4. URRETA, I. *DatabaseEditor* [softvér]. GitHub, https://github.com/IUrreta/DatabaseEditor
   (README, LICENSE a package.json prečítané 17. 12. 2026; zoznam funkcií v README znovu prečítaný
   17. 12. 2026).
5. *FastF1* [softvér]. GitHub, https://github.com/theOehrly/Fast-F1; *Jolpica-F1* [softvér]. GitHub,
   https://github.com/jolpica/jolpica-f1 (README prečítané 17. 12. 2026).
6. Amazon Web Services. *Formula 1 and AWS*. https://aws.amazon.com/sports/f1/
7. Formula 1. „Fastest lap point to be scrapped in 2025 after latest FIA World Motor Sport Council
   meeting“. formula1.com, október 2024.
8. SQLite. *Database File Format*. https://www.sqlite.org/fileformat.html
9. DEUTSCH, P., GAILLY, J.-L. *RFC 1950: ZLIB Compressed Data Format Specification version 3.3*.
   IETF, 1996. https://www.rfc-editor.org/rfc/rfc1950
10. LI, D. et al. ECharts: A declarative framework for rapid construction of web-based
    visualization. *Visual Informatics*, 2018, roč. 2, č. 2, s. 136–146.
11. TUFTE, E. R. *The Visual Display of Quantitative Information*. Cheshire, CT: Graphics Press, 1983.
12. CLEVELAND, W. S., McGILL, R. Graphical Perception: Theory, Experimentation, and Application to
    the Development of Graphical Methods. *Journal of the American Statistical Association*, 1984,
    roč. 79, č. 387, s. 531–554.
13. Oracle. *Oracle JET* 21.1.1 [softvér], npm balík `@oracle/oraclejet`, súbor
    `oj.redwood.cssvars.settings.css` (téma Redwood). https://www.npmjs.com/package/@oracle/oraclejet
    (prečítané 17. 12. 2026).
14. W3C. *Web Content Accessibility Guidelines (WCAG) 2.2*. W3C Recommendation, 2023.
    https://www.w3.org/TR/WCAG22/
15. Oracle. *Oracle APEX 24.2 JavaScript API Reference: interactiveGrid*. Oracle Help Center.
    https://docs.oracle.com/en/database/oracle/apex/24.2/aexjs/interactiveGrid.html

16. McLaren Applied / Motion Applied. *ATLAS Product Suite documentation* (Displays, Using parameters,
    Functions, Virtual Parameter Service). https://docs.atlas.mclarenapplied.com (prečítané 18. 12. 2026).
17. Catapult. *RaceWatch*. https://www.catapult.com/solutions/racewatch (prečítané 18. 12. 2026).
18. Grafana Labs. *Grafana documentation: Dashboards, Variables, Time series*.
    https://grafana.com/docs/grafana/latest/dashboards/ (prečítané 18. 12. 2026).
19. OTTOSSON, B. *A perceptual color space for image processing* [blog], 2020.
    https://bottosson.github.io/posts/oklab/
20. MACHADO, G. M., OLIVEIRA, M. M., FERNANDES, L. A. F. A Physiologically-based Model for Simulation
    of Color Vision Deficiency. *IEEE Transactions on Visualization and Computer Graphics*, 2009,
    15(6), s. 1291 – 1298.
21. RUSSELL, S., NORVIG, P. *Artificial Intelligence: A Modern Approach*. 4. vyd. Hoboken: Pearson,
    2020. ISBN 978-0-13-461099-3.
22. MITCHELL, T. M. *Machine Learning*. New York: McGraw-Hill, 1997.
23. HASTIE, T., TIBSHIRANI, R., FRIEDMAN, J. *The Elements of Statistical Learning: Data Mining,
    Inference, and Prediction*. 2. vyd. New York: Springer, 2009. DOI 10.1007/978-0-387-84858-7.
24. BRADLEY, R. A., TERRY, M. E. Rank Analysis of Incomplete Block Designs: I. The Method of Paired
    Comparisons. *Biometrika*, 1952, roč. 39, č. 3/4, s. 324–345.
25. BRIER, G. W. Verification of Forecasts Expressed in Terms of Probability. *Monthly Weather
    Review*, 1950, roč. 78, č. 1, s. 1–3.

Zoznam konzultovaných technických zdrojov s poznámkou, čo sa z nich prevzalo:
[`docs/RESEARCH_SOURCES.md`](docs/RESEARCH_SOURCES.md).

## Upozornenie

Projekt nie je spojený s Frontier Developments, Formula One Group, Oracle ani FIA. Názvy tímov,
jazdcov a okruhov pochádzajú z uloženej hry používateľa. Uložené hry sú osobné dáta a do repozitára
sa nikdy neukladajú.
