# Databázový a analytický systém pre spracovanie dát z motoršportu

**Maturitná práca – praktická časť: softvérový projekt BELACIK.COM Fusion (for F1 Manager 24)**

| | |
|---|---|
| Autor | Randy Belacik ([RandyBelacik](https://github.com/RandyBelacik)) |
| Téma | *Databázový a analytický systém pre spracovanie dát z motoršportu* |
| Pracovný názov v osnove | *Motorsport Lens* (dnes BELACIK.COM Fusion) |
| Výstup | verejná webová aplikácia a jej zdrojový kód v tomto repozitári |
| Zdroj dát | uložené hry F1 Manager 24 (Frontier Developments, 2024) |
| Stav dokumentu | 22. 12. 2026; zodpovedá zdrojovému kódu vo vetve `main` |

## Abstrakt

Práca sa zaoberá získavaním, ukladaním a analýzou dát z hry F1 Manager 24, manažérskej simulácie Formuly 1.
Analýzou formátu uloženej hry sa zistilo, že súbor obsahuje komprimované databázy SQLite, ktoré zachytávajú stav
hráčovej kariéry k viacerým dátumom. Na tomto základe vznikla webová aplikácia BELACIK.COM Fusion: uloženú hru
spracuje priamo v prehliadači používateľa, údaje prevedie na vlastný kanonický model, overí ich a v jednej
transakcii uloží do relačnej databázy PostgreSQL. Uchováva pritom aj podrobné údaje skorších sezón, ktoré hra po
skončení sezóny odstraňuje. Z uložených výsledkov odvodzuje poradie šampionátu, porovnania jazdcov a tímov
a štatistiky zastávok v boxoch a zobrazuje ich v analytickom rozhraní inšpirovanom profesionálnym softvérom na
analýzu telemetrie. Každá zobrazená hodnota je buď zaznamenaná hrou, alebo vypočítaná podľa zdokumentovaného vzorca;
polia, ktorých význam sa nepodarilo overiť, sú v aplikácii označené. Správnosť údajov sa pri každom importe overuje
porovnaním vypočítaných bodov s tabuľkou šampionátu, ktorú si vedie samotná hra, a funkčnosť systému overujú
automatické testy.

**Kľúčové slová:** motoršport, Formula 1, relačná databáza, PostgreSQL, extrakcia dát, dátová analytika,
vizualizácia dát, webová aplikácia, F1 Manager 24

## Abstract

The thesis deals with acquiring, storing and analysing data from the Formula 1 management simulation
F1 Manager 24. An analysis of the save format showed that a save file contains compressed SQLite databases that
capture the state of the player's career on several dates. On this basis, the web application BELACIK.COM Fusion was
built: it parses the save in the user's browser, maps it onto its own canonical model, validates it and stores it in
a PostgreSQL database in a single transaction. It also preserves the details of earlier seasons, which the game
deletes when a season ends. From the stored results it derives championship standings, driver and team comparisons
and pit-stop statistics, presented in an analytical interface inspired by professional telemetry software. Every
value shown is either recorded by the game or calculated by a documented formula; fields whose meaning could not be
verified are marked. Every import is checked against the game's own championship table, and the system is covered by
automated tests.

**Keywords:** motorsport, Formula 1, relational database, PostgreSQL, data extraction, data analytics,
data visualisation, web application, F1 Manager 24

---

## Obsah

- [Úvod](#úvod)
- [Ciele práce](#ciele-práce)
- [1 Teoretická časť](#1-teoretická-časť)
  - [1.1 Motoršport a význam dátovej analýzy](#11-motoršport-a-význam-dátovej-analýzy)
  - [1.2 Pretekárske simulátory a F1 Manager 24](#12-pretekárske-simulátory-a-f1-manager-24)
  - [1.3 Databázy a spracovanie údajov](#13-databázy-a-spracovanie-údajov)
  - [1.4 Analýza existujúcich riešení a technologický stack](#14-analýza-existujúcich-riešení-a-technologický-stack)
  - [1.5 Data visualization a športové štatistiky](#15-data-visualization-a-športové-štatistiky)
  - [1.6 Artificial Intelligence (AI) a Machine Learning (ML)](#16-artificial-intelligence-ai-a-machine-learning-ml)
- [2 Praktická časť](#2-praktická-časť)
  - [2.1 System architecture – návrh architektúry systému](#21-system-architecture--návrh-architektúry-systému)
  - [2.2 Data extraction – získavanie dát z F1 Manager 24](#22-data-extraction--získavanie-dát-z-f1-manager-24)
  - [2.3 Database design a implementácia databázy](#23-database-design-a-implementácia-databázy)
  - [2.4 User interface (UI) a správa dát](#24-user-interface-ui-a-správa-dát)
  - [2.5 Data analytics – štatistiky a porovnávanie výkonu](#25-data-analytics--štatistiky-a-porovnávanie-výkonu)
  - [2.6 AI/ML analytický modul](#26-aiml-analytický-modul)
  - [2.7 Predictive analytics a hypotetické scenáre](#27-predictive-analytics-a-hypotetické-scenáre)
  - [2.8 Testing a vyhodnotenie systému](#28-testing-a-vyhodnotenie-systému)
- [Záver](#záver)
- [Zoznam použitých zdrojov](#zoznam-použitých-zdrojov)
- [Príloha A: Stav kapitol a implementácie](#príloha-a-stav-kapitol-a-implementácie)

Názvy kapitol zodpovedajú schválenej osnove práce. Technická dokumentácia projektu (v angličtine) je v
priečinku [`docs/`](docs/README.md); odkazy na ňu v texte slúžia na overenie podrobností.

---

## Úvod

Motoršport patrí k športom, ktoré produkujú najviac dát. Každé auto Formuly 1 počas pretekov odosiela
telemetriu, tímy vyhodnocujú časy kôl, zastávky v boxoch aj hospodárenie a výsledky sa archivujú celé
desaťročia. Manažérske simulácie, napríklad F1 Manager 24, tento svet napodobňujú: hráč vedie tím, rozhoduje
o stratégii, vývoji auta, zmluvách a rozpočte a hra si pritom ukladá veľké množstvo údajov. Tieto údaje však
zostávajú skryté v súbore uloženej hry a samotná hra ich zobrazuje len po častiach, bez možnosti porovnávať
ich v čase alebo medzi jazdcami.

**Motivácia a výber témy.** Téma spája tri oblasti, ktoré sa bežne preberajú oddelene: návrh relačnej
databázy, spracovanie dát z neznámeho binárneho formátu a analytické zobrazenie výsledkov. Hráč manažérskej
simulácie má k dispozícii vlastnú alternatívnu históriu Formuly 1, ktorú nenájde nikde inde. Prieskum
existujúcich riešení (kapitola 1.4) ukázal, že nástroje pre F1 Manager 24 slúžia na *úpravu* uloženej hry,
nie na jej analýzu, a analytické nástroje pre Formulu 1 pracujú so skutočnými pretekmi. Práca preto vypĺňa
konkrétnu medzeru: ponúka verejnú aplikáciu, ktorá z uloženej hry zostaví databázu kariéry a zobrazí z nej
overiteľné štatistiky bez inštalácie a programovania.

Teoretická časť opisuje dáta v motoršporte, formát uloženej hry, relačné databázy, existujúce riešenia,
zásady vizualizácie dát a základy umelej inteligencie a strojového učenia. Praktická časť opisuje návrh a
implementáciu aplikácie od extrakcie dát cez databázu a rozhranie po analytiku a testovanie. Kapitoly 2.6 a
2.7 obsahujú návrh modulu strojového učenia a predikcií, ktoré zatiaľ nie sú implementované.

## Ciele práce

Hlavným cieľom je vytvoriť systém na získavanie, ukladanie, spracovanie a analýzu dát z pretekárskych
simulátorov, pričom prvým podporovaným zdrojom je F1 Manager 24. Čiastkové ciele:

1. Analyzovať formát uloženej hry F1 Manager 24 a zistiť, ktoré údaje obsahuje.
2. Navrhnúť relačný dátový model, ktorý tieto údaje uloží bez straty historickej presnosti.
3. Implementovať import, ktorý dáta overí a uloží buď celé, alebo vôbec nie (transakčne).
4. Definovať a implementovať štatistické ukazovatele s jednoznačnými pravidlami (chýbajúca hodnota nie je
   nula).
5. Vytvoriť webové rozhranie, ktoré dáta zobrazí prehľadne podľa zásad vizualizácie dát.
6. Zabezpečiť, aby každý používateľ videl len svoje dáta, a overiť funkčnosť automatickými testami.
7. Navrhnúť a experimentálne overiť modul strojového učenia a jednoduché predikcie vrátane vyhodnotenia ich
   presnosti (zatiaľ len návrh, pozri 2.6 a 2.7).

---

## 1 Teoretická časť

### 1.1 Motoršport a význam dátovej analýzy

**Dáta v motoršporte.** V motoršporte, a najmä vo Formule 1, vzniká niekoľko vrstiev dát s rôznou
podrobnosťou (tabuľka 1).

*Tabuľka 1: Vrstvy dát v motoršporte*

| Vrstva | Príklady | Typická podrobnosť |
|---|---|---|
| Výsledky | poradie v cieli, štartová pozícia, počet kôl, stav (dokončil, nedokončil, diskvalifikovaný), body | jeden riadok na jazdca a podujatie |
| Kvalifikácia a tréningy | poradie, najrýchlejšie kolo, odstup od najlepšieho, počet kôl | jeden riadok na jazdca a časť podujatia |
| Časovanie | časy kôl a sektorov, zastávky v boxoch, typ pneumatík | jeden riadok na kolo alebo zastávku |
| Telemetria | rýchlosť, otáčky, plyn, brzda, prevodový stupeň, poloha na trati | desiatky až stovky vzoriek za sekundu |
| Tím a podnik | zmluvy, platy, rozpočet, budovy, vývoj súčiastok | jeden riadok na zmluvu, transakciu, súčiastku |
| Kontext | kalendár, okruhy, tímy, prestupy jazdcov, pravidlá bodovania | podľa sezóny |

Aplikácia pracuje s výsledkami, kvalifikáciou, tréningami, zastávkami v boxoch, údajmi o tíme a s kontextom,
pretože práve tie obsahuje uložená hra F1 Manager 24 v ucelenej podobe (pozri 1.2). Telemetria sa v skúmaných
uložených hrách nenašla a tabuľky určené pre časy kôl a sektorov boli prázdne.

**Hodnotenie výkonu.** Samotný počet bodov opisuje výsledok, nie výkon. Preto sa používajú odvodené
ukazovatele, napríklad priemerná cieľová a štartová pozícia a ich rozdiel (získané alebo stratené pozície),
podiel dokončených pretekov, súboj s tímovým kolegom v kvalifikácii a v pretekoch (rovnaké auto, teda
najspravodlivejšie porovnanie jazdcov), body na štart, vývoj kumulatívnych bodov počas sezóny, medián času
zastávky v boxoch ako miera výkonu mechanikov a vývoj zostatku na účte tímu. Všetky ukazovatele aplikácie sú
definované na jednom mieste v kóde (`src/lib/analytics`) a ich presné vzorce uvádza kapitola 2.5. Základným
pravidlom je, že chýbajúca hodnota sa nikdy nepočíta ako nula: jazdec bez dokončených pretekov nemá
priemernú pozíciu 0, ale hodnotu „—“.

**Dáta pri rozhodovaní.** Tímy Formuly 1 využívajú dáta pri voľbe stratégie (kedy zastaviť v boxoch, aké
pneumatiky zvoliť), pri vývoji auta a pri hodnotení jazdcov. Dáta sa dostávajú aj k divákom: Formula 1 a
Amazon Web Services spolupracujú na grafikách „F1 Insights“, ktoré počas prenosu zobrazujú napríklad
pravdepodobnosti stratégií a porovnania výkonu [6]. Hráč manažérskej simulácie robí podobné rozhodnutia a
analýza jeho vlastnej kariéry ukazuje, ktoré z nich boli úspešné.

**Pravidlá sa menia.** Príkladom je bod za najrýchlejšie kolo: v sezóne 2024 ho získaval jazdec v prvej
desiatke, od sezóny 2025 ho FIA zrušila [7]. Analytický systém preto nesmie predpokladať jediný bodovací systém.
Aplikácia body nepočíta podľa pravidiel, ale preberá ich z uloženej hry a výsledok overuje voči tabuľke
šampionátu, ktorú si vedie hra.

### 1.2 Pretekárske simulátory a F1 Manager 24

**Hra.** F1 Manager 24 je manažérska simulácia Formuly 1 od štúdia Frontier Developments, vydaná
23. júla 2024 pre PC a herné konzoly [1]. Hráč neriadi auto, ale tím: stratégiu, vývoj, financie a jazdcov.
Verzia 24 pridala možnosť založiť vlastný tím. Hra je licencovaná, preto obsahuje skutočné tímy, jazdcov a
okruhy sezóny 2024 a k nim juniorské série F2 a F3.

**Hra ako zdroj dát.** Na rozdiel od skutočnej Formuly 1 ide o dáta kariéry *hráča*, teda o alternatívnu
históriu, ktorá inde neexistuje. Hra ich zároveň uchováva štruktúrovane, v relačnej databáze.

**Štruktúra uloženej hry.** Skúmané boli uložené hry dvoch rôznych kariér (verzia hry 1.11.0, podrobne v
[`docs/SAVE_FORMAT.md`](docs/SAVE_FORMAT.md)). Zistilo sa:

1. Súbor `.sav` začína hlavičkou formátu GVAS, ktorý na ukladanie hier používa Unreal Engine. Hlavička
   obsahuje verziu hry, jedinečný identifikátor kariéry a dátum každého uloženého stavu.
2. Za hlavičkou nasleduje prúd dát komprimovaný algoritmom zlib (RFC 1950 [9]).
3. Po dekompresii obsahuje niekoľko úplných databáz SQLite [8], ktoré zachytávajú tú istú kariéru k rôznym
   dátumom. V prvom súbore boli dve (aktuálny stav z 20. 5. 2024 a stav z 18. 2. 2024), v druhom tri
   (3. 7. 2028, 23. 6. 2028 a 20. 2. 2028). Aktuálny stav obsahoval 329, respektíve 326 tabuliek.

Tabuľky, ktoré aplikácia z uloženej hry číta, uvádza tabuľka 2.

*Tabuľka 2: Tabuľky uloženej hry, ktoré aplikácia využíva (výber)*

| Tabuľky hry | Obsah | Využitie |
|---|---|---|
| `Races`, `Races_Tracks` | kalendár, okruh, stav podujatia, deň konania, teplota, dážď, nasadenia safety car | sezóny a podujatia |
| `Races_Results`, `Races_QualifyingResults`, `Races_SprintResults` | poradie, štart, kolá, body, čas pretekov, predbiehania a obrany pozície, časy vo fázach kvalifikácie | výsledky a kvalifikácie |
| `Races_PracticeResults` | najlepšie kolo a počet kôl v tréningoch FP1–FP3 | tréningy |
| `Races_PitStopTimings`, `Races_PitStopResults` | trvanie fáz zastávky, ocenenie za najrýchlejšiu zastávku | zastávky v boxoch |
| `Staff_BasicData`, `Staff_DriverData`, `Staff_GameData` | meno, dátum narodenia, národnosť, číslo, marketingová hodnota, agresivita | jazdci a personál |
| `Staff_PerformanceStats` | hodnotenia (napr. brzdenie, predbiehanie; u inžinierov napr. aerodynamika) | hodnotenia osôb |
| `Staff_Contracts` | tím, pozícia, plat, bonusy, koniec zmluvy | zmluvy |
| `Staff_Driver_RaceRecord…` | kariérne štatistiky jazdca pred začiatkom hry a po sezónach | celková kariéra |
| `Finance_TeamBalance`, `Finance_Transactions` | zostatok na účte, každá príjmová a výdavková položka | financie |
| `Buildings_HQ`, `Buildings` | budovy sídla tímu, ich úroveň a stav | budovy |
| `Parts_Designs`, `Parts_Designs_StatValues`, `Parts_CarLoadout` | návrhy súčiastok, ich vlastnosti, namontované súčiastky a ich stav | vývoj auta, spoľahlivosť |
| `Teams`, `Teams_Colours` | názov, farby (ARGB), séria (F1/F2/F3) | tímy, farby v grafoch |
| `Races_DriverStandings` | poradie šampionátu podľa hry | kontrola správnosti importu |
| `Player`, `Player_State` | tím hráča, začiatok kariéry, aktuálny deň v hre | rozsah importu, dátum stavu, identita kariéry |

**Špecifiká formátu.** Dátumy sú uložené ako poradové číslo dňa s počiatočným dátumom 30. 12. 1899 (napríklad
45353 = 2. 3. 2024). Mená sú buď lokalizačné kľúče, alebo doslovné reťazce. Výsledky F2 a F3 sú v rovnakých
tabuľkách ako výsledky F1 a musia sa odfiltrovať. Sezóny pred začiatkom kariéry obsahujú len čiastočnú
históriu, preto sa ukladajú oddelene a do štatistík samotnej kariéry sa nezapočítavajú. Auto bez zastávky má v tabuľke ocenení ako čas najväčšie číslo typu
s pohyblivou rádovou čiarkou (približne 3,4 · 10³⁸), ktoré treba interpretovať ako „bez času“. Každý
takýto predpoklad aplikácia pri importe vypíše ako upozornenie.

**Obmedzená história.** Uložená hra neuchováva všetky údaje celej kariéry. V súbore zo sezóny 2028 sú výsledky
pretekov zo všetkých odohraných sezón, výsledky kvalifikácií a tréningov, fázy zastávok v boxoch a finančné
transakcie však len z aktuálnej sezóny. Podrobné údaje predchádzajúcich sezón sa preto dajú zachovať iba tak, že sa
uložené hry importujú priebežne a ich obsah sa uchováva v databáze aplikácie. Aplikácia preto odporúča uložiť hru osobitne po poslednom
preteku každej sezóny a všetky takéto súbory pridať k jednej kariére.

**Údaje o kolách.** Databáza obsahuje aj tabuľky určené pre časy kôl a sektorov. Vo všetkých piatich skúmaných
stavoch boli prázdne. Či sa naplnia, keď hráč uloží hru počas pretekov, sa neoverovalo.

### 1.3 Databázy a spracovanie údajov

**Relačný model.** Relačný model navrhol E. F. Codd v roku 1970 [2]. Dáta sú uložené v tabuľkách
(reláciách), riadok predstavuje jeden záznam a vzťahy medzi tabuľkami vyjadrujú hodnoty kľúčov, nie fyzické
smerníky. Základné pojmy:

- **primárny kľúč** jednoznačne identifikuje riadok (napr. `drivers.id`),
- **cudzí kľúč** odkazuje na riadok inej tabuľky (napr. `race_results.driver_id → drivers.id`),
- **väzby** 1 : N (sezóna má veľa pretekov) a M : N cez spojovaciu tabuľku (jazdec jazdí za rôzne tímy
  v rôznych sezónach),
- **normalizácia**: každý fakt je uložený len raz, aby v dátach nevznikali rozpory.

**Základné operácie** sú SELECT, INSERT, UPDATE a DELETE (súhrnne CRUD). **Transakcia** je postupnosť
operácií, ktorá sa vykoná buď celá, alebo sa nevykoná vôbec; databáza zaručuje atomickosť, konzistentnosť, izoláciu a trvalosť
(vlastnosti ACID).

**Stav a udalosť.** Pri návrhu databázy treba rozlišovať dva druhy údajov. *Udalosť*, napríklad výsledok pretekov,
sa po svojom vzniku spravidla nemení a stačí ju uložiť raz. *Stav*, napríklad hodnotenie jazdca, zmluva alebo
zostatok na účte, platí len k určitému dátumu. Ak sa starší stav prepíše novším, jeho vývoj sa už nedá zistiť.
Riešením je *snímka stavu* (snapshot), teda záznam doplnený dátumom platnosti.

**Metadáta.** Metadáta sú údaje o údajoch: názov a typ stĺpca, jednotka, význam, pôvod a miera istoty, s akou je
význam známy. Pri dátach z nezdokumentovaného formátu sú rovnako dôležité ako samotné hodnoty, pretože bez nich
nemožno rozlíšiť overený fakt od domnienky.

**Kvalita dát.** Kvalita dát nie je len ich presnosť. Wang a Strong [3] ju opisujú viacerými rozmermi,
napríklad úplnosťou, konzistentnosťou, aktuálnosťou a interpretovateľnosťou. Tabuľka 3 ukazuje, ako sa tieto
rozmery premietajú do aplikácie.

*Tabuľka 3: Rozmery kvality dát a ich zabezpečenie v aplikácii*

| Rozmer | Riešenie v aplikácii |
|---|---|
| Správnosť formátu | každý záznam prechádza schémou (knižnica Zod); dáta z prehliadača sa považujú za nedôveryhodné |
| Konzistentnosť | relačné kontroly (napr. dve autá nemôžu mať rovnakú cieľovú pozíciu, víťazstiev nemôže byť viac ako štartov), obmedzenia `CHECK`, `UNIQUE` a cudzie kľúče v databáze |
| Úplnosť | chýbajúca hodnota zostane `NULL` a zobrazí sa ako „—“, nikdy nie ako 0 |
| Aktuálnosť | každý stav kariéry sa ukladá s dátumom v hre; import staršej uloženej hry neprepíše novší stav |
| Jedinečnosť | rovnaký súbor (odtlačok SHA-256) sa v tom istom pracovnom priestore neimportuje dvakrát |
| Overiteľnosť | body vypočítané z výsledkov sa porovnajú s tabuľkou šampionátu z hry |

### 1.4 Analýza existujúcich riešení a technologický stack

**Súčasný stav.** Tabuľka 4 porovnáva riešenia, ktoré pracujú s dátami z hier F1 alebo zo skutočnej
Formuly 1.

*Tabuľka 4: Existujúce riešenia*

| Riešenie | Čo robí | Dáta | Rozdiel oproti tejto práci |
|---|---|---|---|
| DatabaseEditor (I. Urreta) [4] | editor uloženej hry F1 Manager 23/24: úprava jazdcov, zmlúv, kalendára | uložená hra (sql.js, pako) | slúži na *úpravu* hry, nie na analýzu kariéry; pre licenciu GPL-3.0 sa jeho kód nepreberá, slúžil len ako orientácia |
| F1-Manager-2022-SaveFile-Repacker | rozbalenie a zabalenie uloženej hry F1 Manager 2022 | uložená hra | nástroj na formát súboru, bez analýzy |
| Racing League Tools | záznam telemetrie z hier série F1 (UDP) pre ligy | telemetria hier F1, nie hry Manager | iná hra aj iný typ dát |
| BTG Site (ThatEd) [27] | web ligy s profilmi jazdcov, poradím a hodnoteniami | vlastná databáza ligy | ukazovatele boli posúdené (2.5), kód sa nepreberá (repozitár nemá licenciu) |
| FastF1 [5] | knižnica pre Python: výsledky, časovanie a telemetria skutočnej F1 | oficiálne časovanie, Jolpica-F1 | skutočná F1, určená programátorom |
| Jolpica-F1 [5] | otvorené rozhranie s historickými výsledkami F1, nástupca rozhrania Ergast | databáza skutočných výsledkov | skutočná F1; inšpirácia pre dátový model |
| ATLAS (McLaren Applied, dnes Motion Applied) [16], [26] | profesionálny softvér na analýzu telemetrie | telemetria áut | vzor pre analytické rozhranie (2.4), nie zdroj dát |

Prieskumom sa nenašla verejná webová aplikácia, ktorá by z uloženej hry F1 Manager 24
zostavila databázu kariéry a zobrazila z nej štatistiky bez inštalácie a programovania.

**Technologický stack.** Tabuľka 5 uvádza zvolené technológie; podrobné zdôvodnenie je v
[`docs/SYSTEM_ARCHITECTURE.md`](docs/SYSTEM_ARCHITECTURE.md).

*Tabuľka 5: Použité technológie*

| Oblasť | Voľba | Dôvod |
|---|---|---|
| Jazyk | TypeScript (prísny režim) | typová kontrola od databázy po používateľské rozhranie |
| Webový framework | Next.js 16 (React 19) | serverové komponenty: databáza je dostupná len zo servera |
| Databáza | PostgreSQL (služba Neon), lokálne PGlite | relačná integrita, obmedzenia, transakcie; testy bežia nad rovnakým SQL |
| ORM | Drizzle ORM | schéma zapísaná ako kód, blízko jazyku SQL |
| Validácia | Zod | kontrola dát z nedôveryhodného zdroja |
| Čítanie uloženej hry | DecompressionStream a sql.js (SQLite vo WebAssembly) vo Web Workeri | súbor sa neodosiela na server; funkcia na platforme Vercel prijme požiadavku s veľkosťou najviac 4,5 MB |
| Grafy | Apache ECharts [10] | interaktívne grafy s mnohými radmi údajov |
| Štýly | Tailwind CSS 4 | jednotné dizajnové tokeny |
| Testy | Vitest; Playwright (ručné kontroly mimo repozitára) | jednotkové a integračné testy; kontrola stránok v prehliadači |
| Vývoj a nasadenie | Git, GitHub, Vercel | každá zmena cez pull request, automatické nasadenie |

### 1.5 Data visualization a športové štatistiky

**Princípy vizualizácie.** Tufte [11] odporúča, aby väčšina „atramentu“ grafu zobrazovala dáta (pomer
data-ink) a aby graf neobsahoval ozdoby bez informačnej hodnoty (tzv. chartjunk). Cleveland a McGill [12]
experimentálne ukázali, že ľudia najpresnejšie porovnávajú polohu na spoločnej osi a dĺžku, menej presne uhol
a plochu. Na porovnanie čísel sa preto hodia stĺpce alebo body na spoločnej osi, nie koláčové grafy.
Tabuľka 6 ukazuje, ako sa tieto princípy uplatňujú v aplikácii.

*Tabuľka 6: Voľba zobrazenia podľa analytickej otázky*

| Otázka | Zobrazenie | Zdôvodnenie |
|---|---|---|
| Kto vedie a o koľko? | tabuľka poradia s bodmi, odstupom a zmenou poradia | presné hodnoty sa čítajú z tabuľky, nie z grafu |
| Ako sa vyvíjal šampionát? | čiarový graf kumulatívnych bodov po kolách | čas na osi x, poradie vyplýva z výšky čiar |
| Koľko bodov v ktorom kole? | stĺpcový graf | porovnanie dĺžok na spoločnej osi |
| Ktorý tím má najrýchlejších mechanikov? | vodorovné stĺpce zoradené podľa mediánu | poradie aj rozdiely na jednej osi |
| Kde sa v zastávke stráca čas? | skladaný pruh podľa fáz zastávky | dĺžka každej fázy na spoločnej osi |
| Ako sa menil rozpočet tímu? | schodový čiarový graf zostatku | zostatok sa mení skokovo pri každej transakcii |
| Aký je profil jazdca? | radarový graf a pruhy hodnotení | radar ukáže tvar profilu, pruhy presné hodnoty |
| Ako sú rozložené výsledky? | krabicový graf s jednotlivými bodmi | medián a variabilita; pri malej vzorke sú viditeľné všetky hodnoty |

**Štatistické pojmy.** Analytika aplikácie používa základné miery polohy a variability [28]:
*aritmetický priemer* (citlivý na extrémne hodnoty), *medián* (prostredná hodnota usporiadaného súboru,
odolný voči extrémom), *kvartily* a *medzikvartilové rozpätie* (rozsah strednej polovice hodnôt) a
*smerodajnú odchýlku* (odmocnina z priemernej štvorcovej odchýlky od priemeru, zjednodušene typická vzdialenosť hodnôt od priemeru). *Trend* sa opisuje smernicou priamky
preloženej metódou najmenších štvorcov. *Korelácia* opisuje súvislosť dvoch veličín, nie príčinu; aplikácia
preto porovnania len zobrazuje a súvislosť nevydáva za príčinný vzťah.

### 1.6 Artificial Intelligence (AI) a Machine Learning (ML)

**Pojmy.** Russell a Norvig [21] chápu umelú inteligenciu ako návrh *agentov*, ktorí vnímajú prostredie a
konajú tak, aby dosiahli čo najlepší (pri neistote čo najlepší očakávaný) výsledok. Strojové učenie je jej
súčasťou: podľa Mitchella [22] sa program učí zo skúsenosti *E* vzhľadom na úlohu *T* a mieru výkonu *P*, ak
sa jeho výkon pri úlohe *T* meraný mierou *P* so skúsenosťou *E* zlepšuje. V tejto práci by skúsenosťou *E*
boli dáta kariéry, úlohou *T* napríklad odhad poradia v ďalších pretekoch a mierou *P* presnosť tohto odhadu.

*Tabuľka 7: Základné typy úloh strojového učenia*

| Typ | Čo robí | Príklad na dátach z hry |
|---|---|---|
| Učenie s učiteľom: regresia | odhaduje číselnú hodnotu zo známych príkladov | cieľová pozícia podľa kvalifikácie a hodnotení jazdca |
| Učenie s učiteľom: klasifikácia | priraďuje triedu | dokončí / nedokončí, bodovaná pozícia áno / nie |
| Učenie bez učiteľa: zhlukovanie | hľadá skupiny podobných záznamov | typy jazdcov podľa profilu hodnotení |
| Modely párového porovnania | z výsledkov súbojov odhadne silu každého účastníka | model Bradley–Terry [24] |

V modeli Bradley–Terry má každý účastník *i* kladnú silu $\pi_i$ a pravdepodobnosť, že účastník *i* skončí
pred účastníkom *j*, je

```math
P(i \succ j) = \frac{\pi_i}{\pi_i + \pi_j}.
```

Tabuľka 7 uvádza základné typy úloh strojového učenia s príkladmi na dátach z hry.

**Overenie modelu.** Model sa učí na jednej časti dát a overuje na inej, ktorú pri učení nevidel; inak je
nameraná presnosť skreslená. Hastie, Tibshirani a Friedman [23] opisujú hlavné riziko, *preučenie*
(overfitting): zložitý model si zapamätá náhodu v trénovacích dátach a na nových dátach je horší než
jednoduchý. Bežnou ochranou je krížová validácia a porovnanie s jednoduchou základnou metódou, napríklad
„poradie bude rovnaké ako v aktuálnom šampionáte“. Kvalitu predpovedaných pravdepodobností meria Brierovo
skóre [25]:

```math
BS = \frac{1}{N} \sum_{t=1}^{N} (f_t - o_t)^2,
```

kde $f_t$ je predpovedaná pravdepodobnosť javu v prípade *t*, $o_t \in \lbrace 0, 1 \rbrace$ skutočný výsledok a *N* počet
predpovedí; hodnota 0 znamená dokonalú predpoveď.

**Otázky v prirodzenom jazyku.** Veľké jazykové modely vedia odpovedať na otázky, môžu však vytvoriť
vierohodnú, no nepravdivú odpoveď bez opory v dátach. Pri štatistikách je preto bezpečnejšie, aby model otázku
len priradil k pripravenému dotazu na databázu a odpoveď vznikla výpočtom z dát s odkazom na stránku, kde sa
dá overiť.

**Obmedzenia dát zo simulátora:**

- *Malá vzorka.* Skúmané boli uložené hry dvoch kariér: prvá obsahuje 7 odohraných pretekov jednej sezóny, druhá
  53 pretekov troch sezón. Ide o dve rôzne kariéry, ich výsledky preto nemožno spájať do jednej vzorky. Navyše sú
  podrobné údaje, napríklad časy z kvalifikácie, dostupné len za poslednú sezónu každej z nich.
- *Model sa učí hru, nie realitu.* Výsledky vytvára simulačný model hry so skrytými pravidlami a
  hodnoteniami; naučený model teda opisuje správanie hry, nie skutočnú Formulu 1.
- *Rozhodnutia hráča.* Stratégia a vývoj auta hráčovho tímu ovplyvňujú výsledky, takže dáta nie sú
  nezávislé pozorovania.
- *Chýbajú časy jednotlivých kôl a telemetria* (pozri 1.2), teda dáta, na ktorých stojí väčšina analytiky v skutočnom
  motoršporte.
- *Oddelenie od nameraných údajov.* Predpoveď nie je fakt. Každý odhad musí byť v aplikácii oddelený od
  nameraných a vypočítaných hodnôt a zreteľne označený (pozri 2.6).

---

## 2 Praktická časť

### 2.1 System architecture – návrh architektúry systému

**Analýza požiadaviek.** Tabuľka 8 uvádza funkčné požiadavky a ich stav.

*Tabuľka 8: Funkčné požiadavky*

| Označenie | Požiadavka | Stav |
|---|---|---|
| F1 | Import uloženej hry F1 Manager 24 cez webový prehliadač | splnená |
| F2 | Poradie jazdcov a konštruktérov odvodené z výsledkov | splnená |
| F3 | Detail sezóny, pretekov (výsledky, kvalifikácia, tréningy, zastávky), jazdca a tímu | splnená |
| F4 | Porovnanie jazdcov a tímov | splnená |
| F5 | Zmluvy, hodnotenia, financie, budovy, vývoj auta a zastávky v boxoch | splnená |
| F6 | História importov s počtami vložených, zmenených a nezmenených záznamov | splnená |
| F7 | Súkromný pracovný priestor pre každého návštevníka, otvoriteľný odkazom na inom zariadení | splnená |
| F8 | Rozpoznanie tej istej kariéry podľa jej identifikátora, nie podľa názvu | splnená |
| F9 | Uchovanie a porovnanie stavov kariéry k rôznym dátumom | splnená |
| F10 | Prehliadanie všetkých tabuliek uloženej hry na zariadení používateľa | splnená |
| F11 | Register polí a prehľad pokrytia dát | splnená |
| F12 | Tlačiteľná správa o sezóne | splnená |

**Nefunkčné požiadavky:** súbor sa neodosiela na server (veľkosť aj súkromie), import je transakčný, chybný
alebo neznámy súbor skončí zrozumiteľnou chybou, aplikácia beží na bezplatných službách (Vercel Hobby, Neon
Free) a rozhranie je čitateľné aj na mobilnom zariadení s kontrastom podľa WCAG 2.2 AA [14].

**Architektúra a tok dát.** Obrázok 1 zobrazuje cestu dát od uloženej hry po zobrazenie v prehliadači.

```mermaid
flowchart LR
  subgraph P["Prehliadač"]
    A[".sav súbor"] --> B["Web Worker:<br/>GVAS → zlib → SQLite"]
    B --> C["Adaptér F1M24:<br/>kanonický dataset"]
    A -. "kópia na požiadanie" .-> X["Prehliadač dát:<br/>pôvodné tabuľky"]
  end
  subgraph S["Server (Vercel)"]
    D["Server Action:<br/>veľkosť, gzip, schéma Zod,<br/>kontroly konzistencie"]
    F["Služby obmedzené<br/>na pracovný priestor"]
    G["Analytika:<br/>čisté funkcie"]
  end
  subgraph DB["Databáza (Neon)"]
    E[("PostgreSQL")]
  end
  C -- "komprimovaný JSON" --> D
  D -- "1 transakcia" --> E
  E --> F --> G --> H["Stránky (React Server Components)"]
```

*Obrázok 1: Architektúra systému a tok dát*

- **Adaptér** (`src/ingestion/adapters/f1m24`) prevedie tabuľky hry na *kanonický dataset*, formát
  nezávislý od konkrétnej hry. Nový zdroj dát (iná hra) znamená nový adaptér, nie zmenu databázy.
- **Server** dataset znova celý overí, pretože všetko, čo prichádza z prehliadača, je nedôveryhodné.
- **Služby** (`src/services`) sú jediné miesto, ktoré číta databázu. Každý dotaz je obmedzený na pracovný
  priestor používateľa (funkcia `scoped()`), a to aj vyhľadanie záznamu podľa identifikátora.
- **Analytiku** (`src/lib/analytics`) tvoria čisté funkcie bez prístupu k databáze, preto sa dajú jednoducho
  testovať.

**Bezpečnosť a ochrana údajov.**

- Uložená hra sa považuje za súkromné údaje používateľa: spracuje sa v prehliadači a na server sa odošle len vybraný
  obsah. Meno profilu hráča, jeho logá a herná pošta sa nečítajú.
- Na server sa okrem vybraného obsahu odosiela *profil súboru*: názvy tabuliek a stĺpcov, počty riadkov a rôznych
  hodnôt a pri číselných stĺpcoch najmenšia a najväčšia hodnota. Textové hodnoty profil neobsahuje a pri tabuľkách
  hráča obsahuje len počty.
- Pre prehliadač dát sa kópia uloženej hry môže uchovať v úložisku IndexedDB na zariadení používateľa, ale len ak si
  to pri importe sám zvolí. Kópie môže kedykoľvek vymazať. Riadky pôvodných tabuliek sa na server neodosielajú.
- Súbor ani dáta z prehliadača sa nikdy nespúšťajú; server ich považuje za nedôveryhodné a celé ich overí. Veľkosť
  a počet hodnôt kontroluje ešte pred spracovaním, aby malý komprimovaný súbor nemohol vyčerpať pamäť servera.
- K dátam má prístup len držiteľ tajného odkazu pracovného priestoru (128 náhodných bitov, súbor cookie
  s príznakom `httpOnly`). Pracovné priestory, ktoré nikto neotvoril 90 dní, sa vymažú pri niektorom z ďalších
  importov.
- Prístupové údaje k databáze sú len v premenných prostredia na serveri, nikdy v repozitári ani v kóde pre
  prehliadač. Pre núdzové situácie existuje vypínač importov (`DISABLE_WEB_IMPORTS=1`).

**Nasadenie a verzovanie.** Zdrojový kód je na GitHube vo vetve `main`; pri každej zmene sa
automaticky kontrolujú typy, štýl kódu, testy a zostavenie (GitHub Actions). Vercel potom spustí migrácie databázy, zostaví aplikáciu a nasadí novú verziu.
Označenie verzie `Build 0.1.N` sa odvodzuje z počtu zmien zapísaných v súbore `CHANGELOG.md` a zobrazuje sa v pätičke verejnej stránky
a v dolnej časti ľavého panela aplikácie, takže je vždy jasné, ktorá verzia beží.

### 2.2 Data extraction – získavanie dát z F1 Manager 24

Formát uloženej hry bol preskúmaný na reálnych súboroch (pozri 1.2). Projekt DatabaseEditor [4] slúžil len ako
orientácia, aké údaje uložená hra obsahuje; jeho kód sa nepreberá a každé zistenie bolo overené samostatne.
Vlastný parser hľadá v súbore hlavičku zlib a databázu SQLite podľa ich špecifikácií [8], [9]. Postup
prebieha v prehliadači vo Web Workeri, aby rozhranie počas spracovania neprestalo reagovať (obrázok 2).

```mermaid
flowchart TB
  S1["1. Overenie typu súboru podľa obsahu<br/>(GVAS alebo SQLite) a limitu veľkosti"] --> S2["2. Vyhľadanie hlavičky zlib (RFC 1950)<br/>a dekompresia s limitom veľkosti výsledku"]
  S2 --> S3["3. Nájdenie všetkých databáz SQLite podľa hlavičky<br/>a určenie dátumu každého stavu"]
  S3 --> S4["4. Kontrola potrebných tabuliek a stĺpcov<br/>(inak chyba so zoznamom nájdených tabuliek)"]
  S4 --> S5["5. Mapovanie na kanonický dataset, profil súboru<br/>a kontrola voči tabuľke šampionátu"]
  S5 --> S6["6. Odoslanie komprimovaného JSON na server"]
```

*Obrázok 2: Postup extrakcie dát z uloženej hry*

**Zistenia o rozšírených údajoch** (overené na reálnych uložených hrách):

- Čas zastávky v boxoch je súčtom jej fáz (zdvihnutie auta, povolenie kolies … uvoľnenie auta). Pre každú
  ocenenú zastávku prvých pretekov sa tento súčet zhoduje s časom, ktorý hra uvádza v tabuľke ocenení
  (napr. 2,468 s). Prípadné zdržanie pri chybe mechanikov je uložené zvlášť.
- Kniha transakcií sa začína 1. januára aktuálnej sezóny a obsahuje transakcie všetkých tímov F1; zostatok na účte je
  uložený k dátumu uloženia hry. Časť peňazí presúva hra bez záznamu v knihe transakcií, preto sa zostatok nedá
  spoľahlivo spätne vypočítať (pozri 2.5). Históriu zostatku možno zostaviť iba z viacerých importovaných stavov.
- Pri zmluvách jazdcov znamenajú pozície 1 a 2 miesto pretekárskeho jazdca a pozícia 3 náhradníka. Hodnoty 6 a 7 sa
  vyskytujú, ich význam však nie je overený; aplikácia ich zobrazí číslom a označí.
- Pri vlastnostiach súčiastok hra ukladá dve hodnoty (`Value`, `UnitValue`). Ich jednotky nie sú overené,
  preto aplikácia porovnáva tímy len v rámci jedného stĺpca.

**Register polí.** Autor nenašiel oficiálnu dokumentáciu významu tabuliek a stĺpcov uloženej hry. Súčasťou projektu je
preto register polí, ktorý ku každému stĺpcu uvádza typ, jednotku, význam a stav poznania: *potvrdený*,
*pravdepodobný*, *neznámy* alebo *zastaraný*. Za potvrdený sa význam považuje len vtedy, ak ho dokladá kontrola voči
iným údajom, napríklad zhoda s inou tabuľkou hry. Samostatne sa eviduje pôvod údajov (data lineage): v ktorom stĺpci
databázy je pole uložené, ktoré ukazovatele sa z neho počítajú a na ktorých stránkach sa zobrazuje. Register opisuje
333 tabuliek a 2 279 stĺpcov, z ktorých je 1 242 potvrdených, 853 pravdepodobných, 168 neznámych a 16 zastaraných.
Import z nich číta 263 stĺpcov zo 49 tabuliek. Z registra sa generuje dátový slovník
([`docs/DATA_DICTIONARY.md`](docs/DATA_DICTIONARY.md)) a automatický test zlyhá, ak adaptér číta pole, ktoré v registri
chýba.

**Pôvodné a vypočítané údaje.** Adaptér preberá z uloženej hry len uložené hodnoty (pozície, body, najlepšie časy kôl
v kvalifikácii a tréningoch, stav, trvanie fáz zastávok, transakcie). Odvodené hodnoty, napríklad poradie šampionátu alebo
odstupy, sa neukladajú, ale počítajú pri každom zobrazení (kapitola 2.5). V rozhraní sú
parametre označené ako *Stored* (uložené hrou) alebo *Calculated* (vypočítané).

### 2.3 Database design a implementácia databázy

**Dátový model.** Databáza PostgreSQL má 42 tabuliek: 11 základných (pracovné priestory, zdroje dát, importy,
jazdci, tímy, okruhy, sezóny, preteky, výsledky, kvalifikácie a ich fázy), 23 tabuliek rozšírených údajov, 4 tabuľky
pre stavy kariéry a profily súborov a 4 tabuľky pre obdobie pred začiatkom kariéry. Schéma je
v súbore `src/db/schema.ts`, podrobný opis v [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md).
Obrázok 3 zobrazuje hlavné entity a ich väzby, tabuľka 9 tabuľky rozšírených údajov.

```mermaid
erDiagram
  WORKSPACES ||--o{ DATA_SOURCES : "vlastní"
  DATA_SOURCES ||--o{ IMPORTS : "eviduje"
  DATA_SOURCES ||--o{ SEASONS : "obsahuje"
  SEASONS ||--o{ RACES : "má"
  CIRCUITS ||--o{ RACES : "hostí"
  RACES ||--o{ RACE_RESULTS : "má"
  RACES ||--o{ QUALIFYING_RESULTS : "má"
  RACES ||--o{ QUALIFYING_STAGES : "má"
  RACES ||--o{ PRACTICE_RESULTS : "má"
  RACES ||--o{ PIT_STOPS : "má"
  PIT_STOPS ||--o{ PIT_STOP_STAGES : "skladá sa z"
  DRIVERS ||--o{ RACE_RESULTS : "dosiahol"
  TEAMS ||--o{ RACE_RESULTS : "za tím"
  DATA_SOURCES ||--o{ CONTRACTS : "obsahuje"
  TEAMS ||--o{ CONTRACTS : "uzatvára"
  DATA_SOURCES ||--o{ FINANCE_TRANSACTIONS : "obsahuje"
  DATA_SOURCES ||--o{ PART_DESIGNS : "obsahuje"
  PART_DESIGNS ||--o{ PART_DESIGN_STATS : "má"
  DATA_SOURCES ||--o{ CAREER_SNAPSHOTS : "stavy k dátumu"
  CAREER_SNAPSHOTS ||--o{ DRIVER_SNAPSHOT_STATES : "obsahuje"
  CAREER_SNAPSHOTS ||--o{ TEAM_SNAPSHOT_STATES : "obsahuje"
```

*Obrázok 3: Hlavné entity dátového modelu (zjednodušené)*

*Tabuľka 9: Tabuľky rozšírených údajov a stavov kariéry*

| Tabuľka | Obsah |
|---|---|
| `career_snapshots`, `driver_snapshot_states`, `team_snapshot_states` | stavy kariéry k jednotlivým dátumom: hodnotenia, zmluvy a platy jazdcov, zostatky a budovy tímov |
| `import_profiles` | profil importovaného súboru (názvy tabuliek a stĺpcov, počty, číselné rozsahy) |
| `source_snapshots` | odkaz na najnovší stav kariéry a tím hráča |
| `driver_profiles`, `driver_attributes` | profil jazdca a jeho deväť hodnotení |
| `staff_members`, `staff_attributes` | technický riaditeľ, pretekárski inžinieri, šéf aerodynamiky, športový riaditeľ a ich hodnotenia |
| `contracts` | aktuálne zmluvy (jazdca alebo člena personálu) |
| `driver_career_records` | kariérne štatistiky z hry: pred začiatkom kariéry (F1, F2, F3) a po sezónach |
| `practice_results` | tréningy FP1–FP3 |
| `pit_stops`, `pit_stop_stages`, `pit_stop_awards`, `pit_crew_attributes` | zastávky, ich fázy, ocenenia a hodnotenia mechanikov v boxoch |
| `team_finances`, `finance_transactions` | zostatok na účte a všetky transakcie |
| `team_budgets`, `team_objectives` | rozpočty tímov a ciele vedenia po sezónach |
| `team_facilities`, `facility_history` | budovy sídla, ich úroveň, stav a dátumy vylepšení |
| `part_designs`, `part_design_stats`, `team_expertise` | návrhy súčiastok, náklady, vlastnosti, úroveň know-how |
| `car_parts`, `powertrain_usage` | namontované súčiastky a ich stav, použité pohonné jednotky |
| `past_standings`, `past_races`, `past_results`, `past_team_totals` | obdobie pred začiatkom kariéry: konečné poradia, preteky, výsledky a súhrny tímov |

**Návrhové rozhodnutia:**

- **Výsledok uchováva tím z daného podujatia**, nie aktuálny tím jazdca. Inak by prestup jazdca spätne
  zmenil históriu.
- **Poradie šampionátu sa neukladá, ale vždy odvodzuje** z výsledkov. Uložené poradie by sa mohlo rozísť
  s výsledkami, čo by porušilo zásadu normalizácie. Výnimkou sú konečné poradia sezón pred začiatkom kariéry: odvodiť sa
  nedajú, pretože väčšina výsledkov, z ktorých vznikli, v uloženej hre chýba.
- **Každý záznam patrí jednému zdroju dát** (`data_sources`) a ten jednému pracovnému priestoru. Kariéry
  rôznych hráčov sa nikdy nemiešajú.
- **Zmluva patrí buď jazdcovi, alebo členovi personálu**, nikdy obom (tzv. exkluzívny oblúk). Databáza to
  vynucuje obmedzením `CHECK (num_nonnulls(driver_id, staff_id) = 1)`.

Ďalšie integritné obmedzenia (výber): body sú nezáporné; cieľová pozícia existuje práve vtedy, keď jazdec
dokončil preteky; úroveň budovy je v rozsahu 0–20 a jej stav v rozsahu 0–1; v jedných pretekoch je každá
pozícia ocenenia len raz.

**Identita kariéry.** Názov kariéry na jej rozpoznanie nestačí, pretože dve rôzne kariéry môžu mať rovnaký tím aj
názov. Aplikácia preto používa identifikátor, ktorý hra ukladá do hlavičky súboru (`CareerID`); ak chýba, použije
dvojicu hodnôt `Player.UniqueSeed` a `Player.FirstGameDay`. Ani identifikátor však nie je jedinečný: kariéry založené
z toho istého zdieľaného súboru (napríklad z úpravy hry pre inú sezónu) ho majú spoločný. Aplikácia preto porovnáva aj
kalendár a odjazdené preteky; ak dve kariéry nemajú spoločné preteky, ostanú oddelené. Ak má súbor rovnaký identifikátor, ale odlišný výsledok už
uložených pretekov, hráč načítal staršiu uloženú hru a pokračoval inak. Taký súbor sa uloží ako samostatná časová línia,
aby nevznikla sezóna, ktorá sa v skutočnosti neodohrala.

**Import a aktualizácia.** Používateľ pri importe volí jednu z troch možností: nová uložená hra nahradí uloženú kariéru
(predvolená možnosť), doplní kariéru, do ktorej patrí, alebo ostane ako samostatná kariéra. Pri dopĺňaní sa výsledky pretekov ukladajú operáciou upsert (vloženie alebo aktualizácia podľa kľúča zo
zdroja); aplikácia pritom spočíta vložené, zmenené a nezmenené riadky. Údaje opisujúce stav sa ukladajú ako snímka
s dátumom v hre. Jeden import môže pridať viac snímok, pretože uložená hra obsahuje aj staršie stavy kariéry. Pre
opakovaný import platia tri pravidlá:

1. aktuálny stav kariéry určuje snímka s najnovším dátumom v hre, nie posledný import,
2. import staršej uloženej hry históriu doplní, novšie údaje však nezmení,
3. ak novšia uložená hra už neobsahuje podrobné údaje skoršej sezóny, údaje uložené v databáze zostanú zachované.

Celý import prebieha v jednej transakcii so zámkom na pracovný priestor, takže ani dva súčasné importy nevytvoria tú istú
kariéru dvakrát. Pravidlá podrobne opisuje [`docs/SNAPSHOTS.md`](docs/SNAPSHOTS.md).

**Overenie správnosti.** Server dataset z prehliadača overí schémou (Zod) a relačnými kontrolami a uloží
ho v jednej transakcii: pri akejkoľvek chybe sa neuloží nič. Rovnaký súbor (odtlačok SHA-256) sa v tom istom
pracovnom priestore druhýkrát neimportuje, pokiaľ sa medzitým nezmenila verzia adaptéra. Už pri mapovaní v prehliadači sa body každého jazdca sčítané
z výsledkov porovnajú s tabuľkou šampionátu z hry (ak ju uložená hra obsahuje); prípadná nezhoda sa v správe
o importe vypíše aj s príkladom jazdca.

### 2.4 User interface (UI) a správa dát

**Stránky.** Aplikácia sa začína obrazovkou *The Core*, ktorá zobrazuje celú kariéru ako jeden graf. Ďalej obsahuje prehľad sezóny, zoznam sezón, kalendár a výsledky pretekov (odstupy, postup zo štartu
do cieľa, kvalifikácia po fázach, tréningy, zastávky rozložené na fázy), stránky jazdcov a tímov, analytický pracovný
priestor, stránky *Qualifying* a *Reliability*, porovnania, sekciu *Operations* (inžiniersky pohľad na auto, zmluvy a trh jazdcov,
financie, vývoj auta, budovy, posádky v boxoch) a správu dát. Mimo aplikácie je verejná úvodná stránka (`/`), dokumentácia (`/docs`)
a stránka o projekte (`/about`). Pojem *kolo šampionátu* v ďalšom texte označuje poradie podujatia v sezóne, *kolo* bez
prívlastku jeden okruh trate.

**Informačná architektúra.** Navigácia je usporiadaná podľa úloh používateľa do skupín *Core*, *Championship*, *Analysis*,
*Operations* a *Data*. V aplikácii je to stály ľavý panel so všetkými stránkami, podobne ako v nástroji Grafana [18]
alebo v databázových klientoch; horná lišta ukazuje cestu, zvolenú kariéru a sezónu a vyhľadávanie. Zvolená sezóna sa
prenáša v adrese, takže prechod zo šampionátu na tím, jazdca a konkrétne preteky zostáva v tej istej sezóne. Stránky
s podrobnosťami sa začínajú súhrnom a ďalšie údaje majú na kartách. Navigácia je definovaná na jednom mieste
(`src/components/layout/nav.ts`), z ktorého sa tvorí panel, mobilná ponuka, cesta aj vyhľadávanie.

**Vizuálny štýl.** Vzhľad vychádza z názvu projektu: kariéra je znázornená ako plazma vo fúznom reaktore a ostatné stránky pôsobia
ako jeho ovládacie pulty. Aplikácia aj verejná stránka sú tmavé, s jednou výraznou ružovou farbou; používateľ môže v aplikácii zvoliť aj
svetlý vzhľad a iný odtieň. Každá stránka sa otvára obrazom na celú šírku, ktorý je nakreslený z jej vlastných údajov: preteky ako súbeh svetelných stôp k cieľu, sezóna ako
koruna bodov, jazdec ako koleso s lúčom za každé preteky, financie ako svetlá nad vodou. Každá značka v obraze je uložená alebo vypočítaná hodnota, krátka veta pod ním hovorí, ako
sa číta, a všetky jeho údaje sú na stránke aj ako text. V svetlom vzhľade je ten istý obraz kreslený tušom na papieri. Pod obrazom sú tabuľky a grafy striedme a bez rámov,
pretože slúžia na dlhé čítanie. Staršie vzhľady a ich hodnotenia sú v `docs/archive/design`. Písmo Archivo sa používa na názvy a
text, neproporcionálne písmo JetBrains Mono na číslice, hlavičky stĺpcov a identifikátory, takže číslice sú v stĺpcoch zarovnané.
Kontrast každej farby textu voči každej ploche v tmavom aj svetlom vzhľade počíta automatický test podľa WCAG 2.2 [14] a je najmenej
4,5 : 1. Farby majú pevné významy: zvýrazňovacia farba označuje interaktívne a zvolené prvky, oranžovočervená stratu, fialová len
najlepšiu hodnotu v porovnávanej skupine (zvyklosť z časomiery F1), zlatá, strieborná a bronzová len 1. až 3. miesto.

**Vizuálna identita.** Produkt BELACIK.COM Fusion vystupuje pod značkou BELACIK.COM. Úvodná stránka a
README repozitára používajú dodané logotypy (biely variant pre tmavé plochy, svetlý a tmavý variant README
podľa farebnej témy GitHubu); v aplikácii je značka vysadená písmom, pretože logotyp by v úzkej lište bol
nečitateľný. Šikmý rez a purpurová farba logotypu patria len tomuto nápisu.

**Obrazovka The Core.** Každá entita kariéry (sezóna, preteky, okruh, jazdec, tím, zamestnanec, návrh súčiastky) je uzol grafu a každý
uložený riadok je záznam, ktorý uzly spája. Tie isté body možno usporiadať dvadsiatimi štyrmi spôsobmi, v ktorých má poloha vždy určený
význam, napríklad dátum po obvode prstenca, umiestnenie v cieli ako výšku, tímy ako štvrte mesta s vežou pre každého jazdca alebo okruhy na mieste, kde na Zemi ležia. V jednom z usporiadaní si
používateľ sám zvolí, ktoré tri hodnoty výsledku určujú polohu. Ďalšia vrstva ukazuje polia uloženej hry a to, ktoré z nich
aplikácia číta. Po výbere uzla sa otvorí jeho spis s grafmi, väzbami a záznamami. Výber možno zrušiť opakovaným kliknutím, krížikom, kliknutím do prázdna alebo klávesom Esc. Konzola odpovedá na otázky zapísané anglickými slovami
(napríklad *most wins 2025*), pričom vždy uvedie, ako otázku pochopila. Otázku zodpovie celú, alebo ju odmietne a pomenuje slovo, ktorému nerozumie; nič nevynechá
bez upozornenia. Nula sa uvedie len vtedy, ak existujú záznamy, v ktorých sa dalo počítať, inak hodnota chýba. Zistenia sú
pravidlá nad uloženými záznamami a každé uvádza svoje pravidlo. Nejde o umelú inteligenciu ani o jazykový model: slová sa priraďujú k názvom,
ukazovateľom a poliam podľa pevných pravidiel. Obraz sa kreslí technológiou WebGL 2 bez knižnice; bez nej zostáva dostupný zoznam, spisy
aj konzola. Zámernou nevýhodou je, že obrazovku sa treba naučiť používať, preto obsahuje návod a všetky údaje sú dostupné
aj na bežných stránkach. Stránky jazdca, tímu, pretekov a sezóny majú v záhlaví prstenec z vlastných výsledkov: každé preteky sú jedna
slučka a lepšie umiestnenie ju zväčšuje, takže každý jazdec má vlastný tvar. Na týchto stránkach sú aj zistenia, ktoré sa počítajú v prehliadači podľa rovnakých pravidiel.

Nad obrazom možno otvoriť okná s tabuľkami a grafmi, takže *The Core* môže slúžiť ako hlavné pracovné miesto celej aplikácie. K dispozícii je 54 druhov okien, od poradia
šampionátu cez kvalifikáciu a financie až po ľubovoľnú otázku ako graf. Okno pomenuje jeden riadok textu, napríklad *standings 2026 constructors*; ten istý riadok sa dá napísať do
konzoly, poslať ako odkaz alebo uložiť v zostave okien. Hodnoty sa počítajú v prehliadači rovnakými funkciami ako na bežných stránkach a zhodu s poradím šampionátu overuje
test. Ukázanie na jazdca ho zvýrazní vo všetkých oknách aj v obraze. Terminál prijíma viac príkazov za sebou, odovzdáva výsledok ďalej (napríklad *most wins | chart*)
a umožňuje pomenovať vlastné príkazy. Body možno vybrať rámom, výber sa spočíta podľa druhu, jazdca, tímu, sezóny a výsledku a dá sa ďalej zužovať.

Množstvo textu v obraze závisí od vzdialenosti kamery. Zďaleka sú viditeľné len názvy. Pri priblížení sa obraz sústredí na jednu vec, ktorá je kamere najbližšie: jej záznamy zostanú
svietiť a dostanú hodnoty, niekoľko susedov si ponechá názov a zvyšok ustúpi. Voľba sa nemení, kým nie je iná vec zreteľne bližšie, takže popisy pri pohybe neskáču. Postup vychádza z výskumu
popisov v interaktívnych obrazoch [34], [35]. Otázka alebo meno sa v obraze rozsvieti už počas písania a čiara spojí napísaný
text s bodom, ktorého sa týka.

Súboj dvoch jazdcov, tímov alebo sezón v obraze prebieha ako jazda dvoch svetiel tými istými pretekmi; kamera ich sleduje a pri každých pretekoch sa zmení stav medzi nimi. Rovnako je
postavený aj sprievodca kariérou, ktorý ju rozpráva ako krátky film.

**Zdieľanie bez účtov a bez servera.** Používateľ môže svoj *Core* zdieľať ako obrázok v štyroch formátoch: živý obraz kariéry s názvom, najviac štyrmi číslami a čiarou, v ktorej je každé
preteky jeden ťah vysoký podľa bodov z víkendu. K obrázku patrí odkaz. Nesie len názvy, sezóny a pri každých pretekoch umiestnenia a body, skomprimované v časti adresy za znakom `#`,
ktorú prehliadač na server neposiela. Kto odkaz otvorí, vidí kartu a môže vedľa nej položiť vlastnú kariéru; dve rôzne dlhé kariéry sa porovnávajú po rovnakom počte pretekov.
Údaje z odkazu sú cudzí vstup, preto sa kontroluje ich veľkosť, tvar aj každá hodnota a nesprávna karta sa odmietne celá. Obmedzenie, ktoré z toho vyplýva, stránka uvádza:
pravdivosť čísel na karte overiť nemožno.

Otázku možno napísať aj bežnými slovami, napríklad *who can still win the title*. Ak riadok nie je menom ani presným dotazom, tridsaťtri pravidiel v ňom hľadá
kľúčové slová a otvorí okno, ktoré na otázku odpovedá; konzola vždy vypíše, ako otázku prečítala. Ani tu nejde o jazykový model.

**Jednotné rozhranie.** Bežné stránky a okná nad obrazom tvoria ten istý nástroj. Pod záhlavím každej stránky sa na širokej obrazovke kreslí stlmený graf kariéry, v ktorom
svieti to, čoho sa stránka týka, a na dolnom okraji je konzola, ktorá otvára okná priamo nad stránkou. Stránky *Patterns and records* a *Compare seasons* sú okná
usporiadané ako stránka, takže každý výpočet je v programe zapísaný len raz. Pozadie sa dá vypnúť v nastaveniach.

Kariéru možno prehrať v čase s poradím šampionátu ku každému dňu, prejsť ako sprievodcu po scénach, pripnúť veci na nástenku s poznámkami a uložiť ako obrázok,
video alebo tabuľku CSV. Pri importe obrazovka najprv ukazuje tabuľky uloženej hry, ktoré sa rozsvietia po prečítaní, a potom rast grafu podľa dátumu. Graf pri
importe aj graf z databázy vytvára tá istá funkcia a zhodu overuje test. Poloha a obrys okruhov a obrys pevniny nepochádzajú z uloženej hry, ale z otvorených
zdrojov f1-circuits a Natural Earth, čo je pri okruhu uvedené. Podrobnosti sú v [`docs/CORE.md`](docs/CORE.md).

**Farby v grafoch.** Farby tímov sa v grafe použijú, len ak sa dajú od seba rozlíšiť: pre každú dvojicu sa
počíta vzdialenosť v percepčnom farebnom priestore OKLab [19] (najmenej 15) a aj po simulácii protanopie a
deuteranopie podľa modelu Machada a kol. [20] (najmenej 8). Inak dostane neskôr
zvolený jazdec alebo tím farbu z overenej palety, ktorá je od ostatných čiar najvzdialenejšia; farby ostatných sa nezmenia.
To isté platí pre kolegov z jedného tímu.

**Vlastný vzhľad a export grafov.** Pri každom grafe možno zmeniť farby, čiary, body, mriežku, osi, popisy, legendu, veľkosť písma a
výšku, nastavenie uložiť alebo použiť pre všetky grafy. Graf sa dá uložiť ako obrázok PNG na tmavom, svetlom alebo priehľadnom
podklade. Obrázok sa nevytvára kópiou obrazovky: graf sa nakreslí znova ako SVG s nadpisom a legendou a prehliadač ho prevedie na
PNG. Nastavenia zostávajú v prehliadači používateľa.

**Inžiniersky pohľad na auto.** Stránka *Car engineering* zobrazuje auto ako technický výkres vlastnej tvorby, na ktorom sa dá vybrať
každá časť. Údaje sú rozdelené podľa pôvodu: hodnota uložená hrou, vypočítaná hodnota, vysvetlenie na skutočnom aute a to, čo sa
zmerať alebo prepočítať nedá. Hodnoty častí sú polohou na stupnici hry, preto sa neprevádzajú na fyzikálne jednotky a nespájajú do
jedného hodnotenia auta; na oboje v uloženej hre chýbajú údaje.

**Práca s dátami.** Dlhé zoznamy majú panel nástrojov podľa vzoru podnikových dátových mriežok, napríklad
Interactive Grid v Oracle APEX [15]: vyhľadávanie, filtre, výber stĺpcov, kompaktné riadky a export
zobrazených riadkov do CSV. Na stránke sezóny je mriežka výsledkov (jazdci × kolá šampionátu), v ktorej farba bunky
vyjadruje výsledok. Globálne vyhľadávanie (Ctrl+K) nájde jazdca, tím, preteky, sezónu aj stránku a dá sa
ovládať aj výlučne klávesnicou. Tabuľka poradia na stránke sezóny je prepojená s grafom bodov: zaškrtnutím riadku sa
jazdec pridá do grafu a pri prechode kurzorom myši nad riadkom sa jeho krivka zvýrazní. Úpravy dát aplikácia zámerne
neponúka, pretože uloženú hru len číta.

**Analytický pracovný priestor.** Pred jeho návrhom bol preskúmaný profesionálny softvér na analýzu dát
v motoršporte: ATLAS (McLaren Applied, dnes Motion Applied) [16], [26], RaceWatch (Catapult) [17],
F1 Insights powered by AWS [6] a Grafana [18]; rozbor je v
[`docs/archive/research/motorsport-software-analysis.md`](docs/archive/research/motorsport-software-analysis.md).
Profesionálne nástroje pracujú s telemetriou, ktorú uložená hra neobsahuje. Aplikácia preto preberá
princípy, nie konkrétne analýzy (tabuľka 10). Osou x je kolo šampionátu.

*Tabuľka 10: Princípy prevzaté z profesionálneho analytického softvéru*

| Princíp v predlohe | Realizácia v aplikácii |
|---|---|
| Vypočítané („virtuálne“) parametre v systéme ATLAS | 19 parametrov za každé kolo šampionátu, každý označený ako uložený hrou alebo vypočítaný, so vzorcom v dokumentácii |
| Viac grafov pod sebou so spoločným kurzorom (ATLAS, Grafana) | panely na spoločnej osi kôl šampionátu; kurzor a priblíženie sú zdieľané |
| Súhrnné štatistiky za zvolený úsek (displeje Waveform a Summary v systéme ATLAS [26]) | odčítanie hodnôt v mieste kurzora a štatistiky za zobrazený úsek: priemer s minimom a maximom, smerodajná odchýlka, zmena a trend |
| Udalosti pod časovou osou (ATLAS, RaceWatch) | pruh udalostí: víťazstvá, pódiá, pole position, najrýchlejšie kolá, víťazstvá v šprinte, odstúpenia, diskvalifikácie a nenastúpenia na štart |
| Stav zobrazenia v adrese (Grafana) | zdieľateľný odkaz a export do CSV |

Na prehľade sezóny sú krátke zistenia (napr. najrýchlejší jazdec na jedno kolo, najvyrovnanejšie výsledky,
najtesnejší súboj kolegov), ktoré sa zobrazia, len ak je splnená minimálna veľkosť vzorky. Nič sa neodhaduje ani
nepredpovedá a chýbajúca hodnota je v grafe medzera.

**Celá kariéra ako základ.** Uloženú hru aplikácia zobrazuje ako celok: prehľad, jazdci, tímy, porovnania a rekordy počítajú so všetkými sezónami a jedna sezóna je filter, ktorý
používateľ zapne a vypne v hornej lište. Stránky o priebehu sezóny (kalendár, kvalifikácia, spoľahlivosť, zastávky v boxoch) sa začínajú najnovšou sezónou a ostatné ponúkajú na výber.
Pri jazdcovi a tíme je samostatná karta *Entire career* so sezónami, každým pretekom, míľnikmi, kolegami a okruhmi a s plagátom, v ktorom je každý lúč jeden pretek.

**Porovnanie stavov.** Používateľ môže vybrať dva dátumy tej istej kariéry a zobraziť rozdiely medzi nimi, napríklad
zmenu hodnotení jazdca, zostatku na účte alebo úrovne budov. Porovnanie opisuje, čo sa medzi dvoma dátumami zmenilo;
kedy presne a z akého dôvodu zmena nastala, z neho zistiť nemožno.

**Porovnanie dvoch uložených hier.** Stránka *Compare saves* postaví vedľa seba dve rôzne kariéry, alebo kariéru a súbor uloženej hry, ktorý sa prečíta len
v prehliadači a nikam sa neodošle. Jazdci, tímy a preteky sa párujú podľa mena a dátumu, pretože identifikátory dvoch kariér spolu nesúvisia. Preteky sú
rovnaké, ak majú v oboch hrách rovnaké poradie v cieli; z ich počtu vidno, či kariéry vznikli zo spoločného základu. Súčty možno počítať zo všetkých pretekov
alebo len z tých, ktoré sa odohrali v oboch.

**Obdobie pred kariérou.** Uložená hra obsahuje aj históriu spred prvých pretekov kariéry: konečné poradia šampionátov, v jednej
zo skúmaných hier aj výsledky pretekov z rokov 2020 až 2023 a súhrnné štatistiky tímov. Stránka *Before the career* ich zobrazuje po
sezónach a uvádza, čo v nich chýba. Hodnoty, ktoré si navzájom odporujú, aplikácia nezobrazí. Používateľ môže celé obdobie jedným
prepínačom skryť v celej aplikácii.

**Skutočné výsledky pred kariérou.** Uložená hra neobsahuje dátum prvého víťazstva jazdca, ktorý vyhral ešte pred začiatkom kariéry. Bez tohto údaja by aplikácia za prvé víťazstvo Maxa Verstappena
označila víťazstvo v prvej sezóne uloženej hry a uviedla by jeho nesprávny vek. Skutoční jazdci a tímy sa preto párujú s otvorenou databázou F1DB [36]. Jazdec sa považuje za rovnakého, ak sa zhoduje
dátum narodenia a meno; sezóna sa považuje za skutočnú, len ak jej konečné poradie v uloženej hre zodpovedá skutočnému. Vymyslení jazdci a zmenené sezóny si ponechávajú údaje uloženej hry.
Skutočné výsledky vstupujú len do prvých a posledných udalostí, veku, míľnikov, sérií a celoživotných súčtov, vždy s označením; štatistiky samotnej kariéry sa nemenia. V nastaveniach sa dajú
vypnúť, potom aplikácia pracuje výlučne s údajmi uloženej hry.

**Prehliadač dát (Data explorer).** Prehliadač dát sprístupňuje všetky tabuľky uloženej hry vrátane tých, ktoré
aplikácia inak nevyužíva. Používateľ môže riadky vyhľadávať, filtrovať a zoraďovať, zobraziť súvisiace záznamy,
porovnať dva stavy a zadať vlastný dotaz v jazyku SQL, ktorý len číta. Dotazy vykonáva knižnica sql.js vo Web Workeri
priamo v prehliadači. Pri stĺpcoch sa zobrazuje význam a stav poznania z registra polí (2.2).

**Prehľad pokrytia.** Prehľad pokrytia ukazuje, aká časť uloženej hry je spracovaná, a to osobitne pre osem stupňov:
nájdené, vysvetlené, čítané, overené, uložené, použité vo výpočte, zobrazené a zdokumentované. Stupne sa zámerne
nespájajú do jedného percenta, pretože prítomnosť údaja v súbore, jeho uloženie a jeho zobrazenie sú odlišné
skutočnosti.

**Správa o sezóne.** Sezónu možno zobraziť ako správu na svetlom podklade, pripravenú na tlač alebo uloženie do PDF:
poradie, výsledky podľa kôl šampionátu, tím hráča a poznámky o pôvode údajov.

**Stavy rozhrania.** Každá stránka má kostru pri načítaní v tvare stránky, prázdny stav s ďalším krokom a
chybovú stránku s odkazmi späť do aplikácie. Import ukazuje skutočné kroky spracovania s nameraným časom a počet prečítaných tabuliek, nie odhad v percentách;
pri chybe pomenuje krok, v ktorom nastala, a do odoslania sa dá zrušiť. Animácie okrem pomalého otáčania obrazovky *The Core* len potvrdzujú zmenu; ak má používateľ
v systéme zapnuté obmedzenie pohybu (`prefers-reduced-motion`), vypnú sa.

**Správa dát.** Sekcia *Data* obsahuje import uloženej hry so správou o overení, históriu importov (počty
vložených, zmenených a nezmenených riadkov) a zoznam kariér v pracovnom priestore, kde sa dá kariéra vymazať
a skopírovať súkromný odkaz na otvorenie toho istého priestoru na inom zariadení. Správa o importe
uvádza nájdené stavy, výsledky kontrol a tabuľky, ktoré register nepozná. Novšia uložená hra tej istej kariéry sa
rozpozná podľa identifikátora a pridá nový stav; na názve kariéry nezáleží.

### 2.5 Data analytics – štatistiky a porovnávanie výkonu

Všetky ukazovatele sú implementované ako čisté funkcie v `src/lib/analytics`, otestované a opísané
v [`docs/ANALYTICS_METHODOLOGY.md`](docs/ANALYTICS_METHODOLOGY.md) aj na stránke *Methodology* v aplikácii.
Platia pre ne spoločné pravidlá:

- chýbajúca hodnota je `NULL` (zobrazená „—“), nikdy nie 0; priemer prázdnej množiny je tiež `NULL`,
- neklasifikované výsledky (nedokončil, diskvalifikovaný, neštartoval) sa z priemerov pozícií vynechávajú
  a nedopĺňajú sa odhadom,
- porovnávané hodnoty sa vždy počítajú za rovnaký rozsah (sezóna alebo celá kariéra),
- každý ukazovateľ je buď **nameraný** (uložený hrou), alebo **vypočítaný** zo zverejneného vzorca,
- pri malej vzorke sa ukazovateľ nezobrazí alebo sa uvedie ako počet; podiel z malého počtu pretekov má 95 %
  Wilsonov interval spoľahlivosti [29],
- počet, napríklad počet pole position, sa zobrazí len vtedy, ak existujú údaje, z ktorých sa počíta. Sezóna bez
  údajov o kvalifikácii má hodnotu „—“, nie 0.

V ďalšom texte $C$ označuje množinu klasifikovaných (dokončených) hlavných pretekov jazdca, $S$ množinu jeho
štartov (hlavné preteky okrem stavu „neštartoval“), $p_r$ cieľovú pozíciu, $g_r$ štartovú pozíciu a $q_r$
pozíciu v kvalifikácii v pretekoch $r$.

**Základné ukazovatele jazdca** (vypočítané):

```math
\bar{p} = \frac{1}{|C|} \sum_{r \in C} p_r, \qquad
\text{podiel DNF} = \frac{|\{ r \in S : \text{stav}_r = \text{DNF} \}|}{|S|}, \qquad
\text{body na štart} = \frac{\sum_{r \in S} b_r}{|S|},
```

kde $\bar{p}$ je priemerná cieľová pozícia a $b_r$ body z hlavných pretekov. Body zo šprintov sa uvádzajú zvlášť, pretože
počet šprintov sa medzi sezónami líši. Získané pozície sú priemerom rozdielu $g_r - p_r$ v dokončených pretekoch so známou štartovou
pozíciou; nejde o počet predbehnutí, pretože poradie menia aj zastávky a odstúpenia.

**Poradie šampionátu** (vypočítané) sa určuje podľa súčtu bodov zostupne; pri rovnosti rozhoduje väčší počet
víťazstiev v hlavných pretekoch, potom druhých miest atď. (princíp tzv. countback, ktorý používa FIA).
**Zmena poradia** po poslednom odohranom kole je

```math
\Delta_d = P_d(n-1) - P_d(n),
```

kde $n$ je posledné kolo s výsledkami, $n-1$ predchádzajúce kolo s výsledkami a $P_d(k)$ pozícia jazdca $d$
v poradí po kole $k$ určená rovnakými pravidlami; kladná hodnota znamená posun nahor. Jazdec bez výsledku pred posledným kolom je označený ako nový.

**Kvalifikačné tempo** (vypočítané z nameraných časov kôl). Odstupy sa vyjadrujú v percentách, aby boli porovnateľné
medzi okruhmi rôznej dĺžky:

```math
\text{odstup od pole} = \frac{t_d - t_{\text{pole}}}{t_{\text{pole}}} \cdot 100\,\%, \qquad
\text{odstup od kolegu} = \frac{t_d - t_m}{t_m} \cdot 100\,\%,
```

kde pri odstupe od pole position je $t_d$ čas jazdca v poslednej fáze kvalifikácie, do ktorej postúpil,
a $t_{\text{pole}}$ čas víťaza kvalifikácie. Trať je vo fáze Q3 spravidla rýchlejšia, preto sa samostatne počíta aj odstup
od najlepšieho času tej istej fázy. Pri odstupe od kolegu sú $t_d$ a $t_m$ časy oboch jazdcov v poslednej fáze, v ktorej
mali čas obaja. Hodnota za sezónu je medián a zobrazuje sa od troch kvalifikácií. Porovnanie s kolegom menej závisí od
kvality auta, pretože obaja jazdia za rovnaký tím.

Rovnako sa počíta kvalifikácia pred šprintom. Hra pri nej ukladá len jednotlivé fázy (SQ1 až SQ3), nie výsledné poradie, preto sa za umiestnenie
jazdca považuje jeho miesto v poslednej fáze, na ktorej sa zúčastnil. Obe kvalifikácie sa vyhodnocujú oddelene a nikdy sa nesčítavajú.

**Tempo v pretekoch** (vypočítané z nameraných časov). Hra ukladá celkový čas jazdca v pretekoch v sekundách. Odstup
v sekundách je porovnateľný len pri rovnakom počte kôl, preto sa jazdci s menším počtom kôl uvádzajú počtom stratených kôl.
Tempo sa porovnáva priemerným časom na kolo:

```math
\text{tempo} = \left( \frac{T_d / L_d}{T_v / L_v} - 1 \right) \cdot 100\,\%,
```

kde $T_d$ a $L_d$ sú čas a počet kôl jazdca, $T_v$ a $L_v$ víťaza. Hodnota zahŕňa palivo, pneumatiky, zastávky aj safety car,
nejde teda o čisté tempo auta.

**Získané pozície vzhľadom na miesto na štarte** (vypočítané). Jazdec štartujúci vzadu môže získať viac pozícií než jazdec
z prvého radu. Od rozdielu $g_r - p_r$ sa preto odčíta sezónny priemer všetkých, ktorí štartovali z rovnakej časti štartového
poľa (1.–3., 4.–6., 7.–10., 11.–15. a 16. miesto a nižšie).

**Predbiehania** (namerané). Hra zaznamenáva počet úspešných a neúspešných pokusov o predbehnutie aj úspešných
a neúspešných obrán pozície. Tieto počty sa líšia od získaných pozícií, ktoré ovplyvňujú aj zastávky a odstúpenia súperov.
Presné pravidlo, podľa ktorého hra pokus započíta, nie je známe.

**Cieľ sponzora ako očakávanie hry** (uložené, podiel vypočítaný). Pred každými pretekmi hra určí každému jazdcovi cieľovú
pozíciu a po nich uloží, či ju dosiahol. Podiel splnených cieľov tak porovnáva sezónu s tým, čo od jazdca a auta očakáva
samotná hra. Nedokončené preteky sa počítajú ako nesplnený cieľ a podiel sa zobrazuje od piatich pretekov. Náročnosť cieľa
(ľahká, stredná, ťažká) sa volí pred pretekmi, spravidla je stredná; jazdci s rôznou náročnosťou preto nie sú úplne porovnateľní.

**Súboj s tímovým kolegom.** Počíta sa z hlavných pretekov, v ktorých štartovali obaja za ten istý tím:
dokončenie vyhráva nad nedokončením a ak nedokončil ani jeden, súboj sa nezapočíta nikomu. **Rozdiel v cieli voči kolegovi** dopĺňa počet
víťazstiev o veľkosť rozdielu:

```math
m = \operatorname{med}\{\, p_r^{(d)} - p_r^{(m)} : r \in C_d \cap C_m \,\},
```

teda medián rozdielu cieľových pozícií v pretekoch, ktoré obaja dokončili za ten istý tím. Záporná hodnota
znamená, že jazdec bol pred kolegom; zobrazuje sa až od troch takýchto pretekov. Myšlienka vychádza
z posúdenia ukazovateľov webu BTG [27], implementácia je vlastná.

**Zastávky v boxoch** (namerané trvanie fáz, vypočítané súhrny). Čas zastávky je súčet trvania jej fáz.
*Medián čistej zastávky* je medián časov zastávok bez zdržania a bez výmeny predného krídla; medián sa používa preto, lebo niekoľko veľmi
pomalých zastávok by priemer skreslilo. *Variabilita* sa meria medzikvartilovým rozpätím:

```math
IQR = Q_3 - Q_1,
```

kde $Q_1$ a $Q_3$ sú dolný a horný kvartil časov čistých zastávok tímu (lineárna interpolácia, počíta sa od
štyroch zastávok bez zdržania); menšia hodnota znamená vyrovnanejšiu posádku.

**Rozdiely medzi stavmi a financie** (vypočítané). Pre veličinu $x$ zaznamenanú k dátumom $d_1 < d_2$ je zmena

```math
\Delta x = x(d_2) - x(d_1).
```

Ak hodnota k niektorému z dátumov chýba, zmena sa neurčuje. Medzi snímkami sa hodnoty nedopĺňajú, preto graf spája len
skutočne zaznamenané stavy. Pri zostatku na účte sa zmena porovná so súčtom transakcií za to isté obdobie. Obe čísla sa
nemusia zhodovať, pretože časť peňazí hra presúva bez transakcie; rozdiel sa uvádza ako nevysvetlený a nerozpočítava sa
na dni. Zostatok medzi dvoma stavmi sa preto spätne nevypočítava.

**Štatistiky za úsek v analytickom pracovnom priestore** (vypočítané). Pre hodnoty $x_1, \dots, x_n$
parametra v kolách šampionátu s indexmi $k_1, \dots, k_n$ v zobrazenom úseku (kolá bez hodnoty sa vynechávajú):

```math
\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i, \qquad
\sigma = \sqrt{\frac{1}{n}\sum_{i=1}^{n} (x_i - \bar{x})^2}, \qquad
b = \frac{\sum_{i=1}^{n} (k_i - \bar{k})(x_i - \bar{x})}{\sum_{i=1}^{n} (k_i - \bar{k})^2}.
```

Aritmetický priemer $\bar{x}$ sa zobrazuje s minimom a maximom, smerodajná odchýlka $\sigma$ (populačný tvar)
od dvoch hodnôt, zmena $x_n - x_1$ od dvoch hodnôt a trend $b$ (smernica priamky metódou najmenších štvorcov
[28], v jednotkách parametra za kolo) od troch hodnôt, pretože priamka prechádzajúca dvoma bodmi ich vždy
vystihuje presne a o trende nič nehovorí. Trend opisuje zobrazený úsek a nepredlžuje sa do budúcnosti.

**Zmena poradia v pretekoch** (vypočítaná). Pre každé dve autá sa zistí, či do cieľa prišli v opačnom poradí, ako štartovali. Podiel takýchto dvojíc
je normalizovaná Kemenyho vzdialenosť dvoch poradí, ktorú na meranie vyrovnanosti v pretekoch F1 používajú Petróczy a Csató [30]:

```math
D = \frac{\left|\{\, \{i, j\} : (g_i - g_j)(p_i - p_j) < 0 \,\}\right|}{\binom{n}{2}} \cdot 100\,\%,
```

kde $n$ je počet klasifikovaných áut so známou štartovou pozíciou, najmenej päť. Hodnota 0 % znamená poradie zo štartu, približne 50 % by dala náhoda. Nejde o počet predbehnutí,
pretože poradie menia aj zastávky a odstúpenia iných. Rovnako sa porovnávajú konečné tabuľky dvoch sezón.

**Hodnotenie Elo** (vypočítané, model tejto práce). Každý jazdec začína na 1500 bodoch a po každých pretekoch sa jeho hodnotenie $R_d$ zmení podľa toho, akú časť
súperov porazil v porovnaní s očakávaním:

```math
E_{d,s} = \frac{1}{1 + 10^{(R_s - R_d)/400}}, \qquad
\Delta R_d = K \left( \frac{w_d}{m} - \frac{1}{m}\sum_{s} E_{d,s} \right), \qquad K = 32,
```

kde $m$ je počet súperov a $w_d$ počet tých, ktorých jazdec porazil. Zovšeobecnením metódy Elo na preteky s viacerými účastníkmi sa zaoberá Powell [31]. Predvolene sa jazdec porovnáva len s
klasifikovaným tímovým kolegom, pretože obaja majú rovnaký typ auta; pri porovnaní s celým štartovým poľom hodnotenie opisuje jazdca aj auto spolu. Hodnota $K$ je voľbou autora. Jej
vplyv bol overený na kariére B: pri $K = 16$ si poradie vymení približne 10 % dvojíc jazdcov a pri $K = 64$ približne 16 %. Aplikácia túto citlivosť počíta pre každú kariéru a uvádza ju
pri tabuľke. Hodnotenie nepochádza z hry a nie je predpoveďou.

**Počet rovnocenných víťazov.** Vyrovnanosť sezóny vyjadruje index Laakso a Taagepera [32], pôvodne určený na počítanie politických strán:

```math
N = \frac{1}{\sum_i s_i^2},
```

kde $s_i$ je podiel jazdca na víťazstvách alebo podiel tímu na bodoch. Ak vyhráva stále ten istý, $N = 1$; ak si štyria rozdelia víťazstvá rovnomerne, $N = 4$.

**Porovnanie sezón.** Dve sezóny jednej kariéry sa porovnávajú za rovnaký počet odjazdených kôl šampionátu $n = \min(n_1, n_2)$, pretože neskončená sezóna by voči celej vždy vyšla
horšie. Porovnáva sa boj o titul, tabuľka, víťazi, zostavy tímov a okruhy; náskok lídra sa delí bodmi za víťazstvo v danej sezóne, aby boli porovnateľné aj rôzne bodovacie systémy.

Ďalšie ukazovatele uvádza tabuľka 11.

*Tabuľka 11: Ďalšie ukazovatele (výber, úplný zoznam v dokumentácii metodiky)*

| Ukazovateľ | Pôvod | Definícia |
|---|---|---|
| Štarty | vypočítaný | výsledky hlavných pretekov okrem stavu „neštartoval“; šprinty nie sú štarty |
| Body, ktoré ešte zostávajú | vypočítaný | za každé neodjazdené kolo šampionátu body za víťazstvo (pri tímoch za prvé a druhé miesto), k tomu platné bonusové body a šprinty podľa pravidiel uložených v hre; ide o hornú hranicu, nie o predpoveď |
| Matematická šanca na titul | vypočítaný | vlastné body + zostávajúce body > body lídra; pri rovnosti rozhoduje možný počet víťazstiev |
| Víťazstvá z prvého miesta na štarte | vypočítaný | hlavné preteky, ktoré vyhral jazdec štartujúci z 1. miesta, z pretekov so známym prvým miestom na štarte aj víťazom |
| Z kvalifikácie do cieľa | vypočítaný | $q_r - p_r$ pre dokončené preteky; na rozdiel od získaných pozícií sa penalizácia na štarte pripisuje jazdcovi |
| Odjazdená dĺžka pretekov | vypočítaný | odjazdené kolá ÷ kolá víťaza × 100 %, pre každého štartujúceho |
| Priemer cieľovej pozície za 3 kolá | vypočítaný | priemer dokončených pozícií v danom kole a dvoch predchádzajúcich; ak jazdec v danom kole nejazdil, hodnota chýba |
| Hodnota miesta na štarte | vypočítaný | pre každé miesto na štarte podiel víťazstiev, pódií a bodovaných štartov a priemer bodov; rýchle autá štartujú vpredu, preto nejde o vplyv samotného miesta |
| Body podľa iného obdobia | vypočítaný | cieľové pozície hlavných pretekov × body platné v danom období [33]; porovnáva stupnice, nie to, kto by vtedy vyhral |
| Zisk v daždi a pri safety car | vypočítaný | priemer bodov na štart v takých pretekoch − priemer v ostatných, od troch štartov každého druhu |
| Séria | vypočítaný | najdlhší neprerušený rad štartov, ktoré spĺňajú podmienku; preteky bez štartu sériu nepredlžujú ani neprerušujú |
| Pohár mechanikov | vypočítaný z nameraných | súčet bodov za ocenenie najrýchlejšej zastávky v sezóne |
| Stratený čas na zastávku | vypočítaný | súčet zdržaní pri chybách mechanikov ÷ všetky zastávky tímu |
| Podiel odstúpení | vypočítaný | odstúpenia ÷ štarty s Wilsonovým intervalom; príčinu odstúpenia uložená hra neobsahuje |
| Vplyv typu okruhu | vypočítaný | priemer bodov tímu na okruhoch daného typu − priemer tímu v tej istej sezóne, od šiestich pretekov; za zreteľný sa označí len rozdiel väčší ako jeho výberová chyba |
| Priemerné hodnotenie (vlastný výpočet) | vypočítaný | priemer hodnotení prepočítaných na stupnicu 0–100; nejde o celkové hodnotenie z hry, ktorého váhy uložená hra neobsahuje |

**Posúdenie ďalších ukazovateľov.** Ukazovatele webu BTG [27] boli posúdené podľa toho, či sa dajú metodicky
správne vypočítať z údajov uloženej hry. Prevzaté boli dva koncepty (zmena poradia a rozdiel v cieli voči kolegovi).
Zložené hodnotenia s ľubovoľne zvolenými váhami (napr. „celkové skóre“ alebo „skóre tempa“) prevzaté neboli,
pretože ich váhy nemajú oporu v dátach. Niektoré navyše potrebujú časy jednotlivých kôl alebo údaje o poškodení, ktoré
sa v skúmaných uložených hrách nenašli.

**Porovnávanie a súvislosti.** Porovnanie jazdcov aj tímov zobrazuje rovnaké ukazovatele vedľa seba (najviac
päť naraz, za sezónu alebo celú kariéru) a zvýrazní najlepšiu hodnotu. Na hľadanie súvislostí
v dátach slúžia zistenia sezóny a analytický pracovný priestor, kde sa dajú ukazovatele zobraziť pod sebou na spoločnej
osi kôl šampionátu. Ide
o opis odohranej časti sezóny; korelácia sa nevydáva za príčinu.

### 2.6 AI/ML analytický modul

**Stav: plánované, zatiaľ neimplementované.** Aplikácia dnes neobsahuje žiadny model strojového učenia.
Modul sa doplní, keď bude k dispozícii dostatok dát (pozri obmedzenia v 1.6). Snímky stavu kariéry (2.3) vytvárajú
predpoklad na získanie väčšej trénovacej vzorky, pretože uchovávajú aj podrobné údaje skorších sezón, ktoré hra po ich
skončení odstráni. Samotný model tým nevzniká. Navrhovaný postup:

1. **Rozpoznávanie vzorov bez predpovedí.** Zhlukovanie jazdcov podľa ich deviatich hodnotení
   (`driver_attributes`) do typov, napríklad „silný v kvalifikácii“ a „silný v pretekoch“, a overenie, či sa
   tieto typy líšia aj vo výsledkoch.
2. **Sila jazdcov a tímov.** Model Bradley–Terry [24] z párových súbojov v každých pretekoch (kto skončil
   pred kým). Výstupom je odhad sily s mierou neistoty; pri malej vzorke bude neistota veľká a aplikácia ju
   musí zobraziť.
3. **Odpovede na otázky používateľa.** Pevná sada otázok (napr. „kto získal najviac pozícií od
   kvalifikácie?“), z ktorých každá je priradená k existujúcemu výpočtu v `src/lib/analytics`. Odpoveď je vždy
   výpočet z dát s odkazom na stránku, kde sa dá overiť; prípadný jazykový model by otázku len priradil
   k dotazu a nikdy by nevytváral čísla.

Experimentálne výstupy budú v samostatnej, zreteľne označenej časti aplikácie, nikdy medzi nameranými
údajmi. Model sa vyhodnotí na dátach, ktoré pri učení nevidel, a porovná sa so základnou metódou. Ak model
základnú metódu neprekoná, práca to uvedie ako výsledok.

### 2.7 Predictive analytics a hypotetické scenáre

**Stav: plánované, zatiaľ neimplementované.**

- **Hypotetické scenáre bez predpovede.** Aplikácia už počíta, koľko bodov ešte zostáva a kto môže titul
  ešte získať (2.5). Na to nadviaže scenár „čo ak“: používateľ zadá výsledky zvyšných pretekov a aplikácia
  podľa bodovania danej sezóny prepočíta poradie. Ide o prepočet zadaných výsledkov, nie o odhad.
- **Predikcia výsledkov.** Z odhadnutej sily (2.6) sa simuláciou mnohých možných priebehov zvyšných pretekov
  (metóda Monte Carlo) určí pravdepodobnosť umiestnenia v šampionáte.
- **Vyhodnotenie presnosti.** Model sa naučí na prvých $k$ kolách a predpovie kolo $k + 1$, postupne pre
  všetky kolá. Presnosť sa meria Brierovým skóre [25] a porovná s jednoduchou predpoveďou podľa aktuálneho
  poradia. Je to možné pre preteky, ktorých výsledky sú uložené v databáze; kvalifikačné časy skorších sezón
  sú dostupné, len ak boli importované v priebehu danej sezóny.
- **Obmedzenia** sa zobrazia pri každej predpovedi: veľkosť vzorky, neistota a to, že model opisuje
  simuláciu hry, nie skutočnú Formulu 1.

### 2.8 Testing a vyhodnotenie systému

**Automatické testy.** Testy (Vitest) bežia nad skutočným SQL v databáze PGlite (PostgreSQL vo WebAssembly),
takže overujú aj obmedzenia a transakcie databázy (tabuľka 12).

*Tabuľka 12: Oblasti automatických testov*

| Oblasť | Príklady testov |
|---|---|
| Analytika | štarty bez stavu „neštartoval“, nedokončené preteky sa nedopĺňajú odhadom, poradie pri rovnosti bodov, zmena poradia po kole, súboj a rozdiel v cieli voči kolegovi, medián zastávok, malé vzorky, rozhodnutie o titule |
| Formát súboru | kontrola hlavičky zlib, viac databáz v jednom prúde, limit dekompresie, poškodený súbor |
| Adaptér | syntetická uložená hra so všetkými zistenými špecifikami, zhoda s tabuľkou šampionátu z hry |
| Import | vrátenie (rollback) transakcie pri chybe, duplicitný súbor, historický tím jazdca, oddelenie pracovných priestorov, nahradenie rozšírených údajov pri opakovanom importe, odmietnutie zmluvy s dvoma vlastníkmi na úrovni aplikácie aj databázy |
| Identita a stavy kariéry | rovnaký názov pri rôznych kariérach, import staršej hry po novšej, zachovanie podrobných údajov skoršej sezóny, viac stavov v jednom súbore, dva importy naraz |
| Prehliadač dát | stránkovanie a filtrovanie, porovnanie dvoch stavov, odmietnutie dotazov meniacich dáta, skrátenie dlhých textov, profil bez textových hodnôt |
| Register polí | každý stĺpec čítaný adaptérom má záznam v registri, dátový slovník zodpovedá registru |
| Vyhľadávanie | index vyhľadávania obsahuje len záznamy aktuálneho pracovného priestoru |
| Parametre a zistenia | body v kole so šprintom, poradie po kole, odstupy len z časov kôl, medzery pri nedokončených pretekoch, kvartily, štatistiky za úsek (smerodajná odchýlka, zmena, trend), zistenia len nad minimálnou vzorkou |
| The Core | čítanie otázok a odmietnutie nečitateľných, rozdiel medzi nulou a chýbajúcou hodnotou, zúženie na sezónu, okruh a tím, prstenec z výsledkov, spojenia medzi uzlami, zistenia len z dostatočného počtu záznamov, oddelenie pracovných priestorov, zhoda grafu z prehliadača s grafom z databázy, príkazy, nástenka, sprievodca, každé okno vo všetkých kartách a v troch okamihoch kariéry, rozloženie okien bez medzier a prekrytí, terminál, význam polohy v nových usporiadaniach, výber bodov, otázky bežnými slovami |
| Zdieľanie | karta sa z odkazu aj z obrázka vráti nezmenená, body súhlasia s poradím šampionátu, dĺžka odkazu pri desiatich sezónach, odmietnutie poškodených a podvrhnutých kariet, porovnanie po rovnakom počte pretekov |
| Obrazy stránok | hodnoty, z ktorých sa kreslia obrazy jazdca, tímu a dvojice, pri jedných pretekoch, pri dvesto a pri chýbajúcich údajoch |
| Vzory a sezóny | hodnotenie Elo, súboje, série, zmena poradia, body iných období, dážď, forma, porovnanie sezón: zhody, odstúpenia, malé vzorky, chýbajúce štartové pozície |
| Celá kariéra a skutočná história | párovanie osôb a sezón s databázou F1DB, prvé víťazstvo a vek, neznáme sezóny, míľniky, rekordy, význam polohy v nových usporiadaniach, súboje v sprievodcovi, plagáty |
| Farby a najlepšia hodnota | rozlíšiteľnosť farieb tímov aj po simulácii porúch farebného videnia, rôzne farby pre kolegov z tímu, určenie najlepšej hodnoty pri zhode |

Stav k 24. 12. 2026: **483 automatických testov prešlo**, z toho tri na reálnej uloženej hre. Tieto testy sa spúšťajú
len lokálne cez premennú prostredia `F1M24_SAMPLE_SAV`, pretože uložená hra sa považuje za súkromné údaje používateľa
a do repozitára sa neukladá. Pri každej verzii sa okrem toho kontrolujú typy (`tsc`), štýl kódu (ESLint) a produkčné
zostavenie a pred vydaním sa stránky skontrolujú v prehliadači skriptom Playwright (mimo repozitára).

**Výsledky na reálnych uložených hrách.** Import bol overený na uložených hrách dvoch rôznych kariér s rovnakou verziou hry
(1.11.0): kariéra A so stavom k 20. 5. 2024 (7 odohraných z 24 pretekov) a kariéra B so stavom k 3. 7. 2028 (tri sezóny,
53 odohraných zo 66 pretekov). Rozsah uvádza tabuľka 13.

*Tabuľka 13: Rozsah importu reálnych uložených hier (počet vložených riadkov, výber)*

| Údaj | Kariéra A | Kariéra B |
|---|---:|---:|
| stavy kariéry v súbore | 2 | 3 |
| výsledky pretekov a šprintov | 198 | 1 518 |
| časy vo fázach kvalifikácie | 432 | 672 |
| riadky tréningov | 374 | 594 |
| zastávky v boxoch | 276 | 357 |
| zmluvy | 86 | 154 |
| finančné transakcie | 2 604 | 4 581 |
| návrhy súčiastok | 189 | 374 |
| **vložené riadky spolu** | **9 760** | **17 987** |

Body vypočítané z výsledkov sa zhodovali s tabuľkou šampionátu z hry pre všetkých jazdcov aj tímy v každej zo štyroch sezón
(v kariére A 42 jazdcov, v kariére B 22, 25 a 30 jazdcov) a import nehlásil žiadnu chybu konzistencie. Obe uložené hry
boli podľa záznamu v hlavičke upravené externým nástrojom, čo na zhodu nemalo vplyv.

**Overenie zachovania histórie.** Pri testovaní sa zistilo, že pôvodný spôsob importu po načítaní uloženej hry z ďalšej
sezóny odstránil z databázy podrobné údaje predchádzajúcej sezóny, pretože novší súbor ich už neobsahoval. Nedostatok
odstránilo ukladanie stavov podľa dátumu a pravidlá opísané v kapitole 2.3. Správanie overuje automatický test.

**Obmedzenia projektu.**

- Podporovaná je len hra F1 Manager 24; mapovanie je overené na verzii 1.11.0 a na uložených hrách dvoch kariér.
- Tabuľky s časmi kôl a sektorov boli v skúmaných uložených hrách prázdne a telemetria sa v nich nenašla, preto analýzy
  založené na týchto údajoch nie sú možné.
- Podrobné údaje skorších sezón sú dostupné, len ak bola uložená hra importovaná v priebehu danej sezóny.
- Význam niektorých hodnôt (pozície 6 a 7 v zmluvách, jednotky vlastností súčiastok) nie je overený.
- Používateľské účty nahrádza súkromný odkaz; pri jeho strate sa k dátam nedá dostať.
- Štatistiky sa počítajú pri každej požiadavke; pri veľmi dlhých kariérach môže byť potrebná agregácia
  v databáze.

Úplný zoznam je v [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

**Možnosti budúceho rozvoja.**

- Modul strojového učenia a predikcie podľa návrhu v kapitolách 2.6 a 2.7.
- Podpora F1 Manager 23 a ďalších simulátorov: nový zdroj znamená nový adaptér, ktorý vytvorí rovnaký
  kanonický dataset (2.1); databáza, analytika ani rozhranie sa nemenia.
- Priebehy dvoch rôznych kariér na jednej osi v analytickom pracovnom priestore (tabuľky a výsledky sa už porovnať dajú).
- Overenie uloženej hry vytvorenej počas pretekového víkendu: či sa vtedy naplnia tabuľky s časmi kôl.
- Automatické testy v prehliadači ako súčasť kontinuálnej integrácie.

---

## Záver

Cieľom práce bolo navrhnúť a vytvoriť systém, ktorý z uloženej hry F1 Manager 24 zostaví relačnú databázu
kariéry a zobrazí z nej overiteľné štatistiky. Tabuľka 14 sumarizuje splnenie čiastkových cieľov.

*Tabuľka 14: Zhodnotenie cieľov práce*

| Cieľ | Výsledok |
|---|---|
| 1. Analýza formátu uloženej hry | splnený: formát GVAS so zlib a viacerými databázami SQLite zachytávajúcimi stav kariéry k rôznym dátumom, mapovanie overené na uložených hrách dvoch kariér, register 2 279 polí |
| 2. Relačný dátový model | splnený: 42 tabuliek s historickou príslušnosťou jazdcov k tímom, stavmi kariéry k rôznym dátumom a integritnými obmedzeniami |
| 3. Transakčný import s overením | splnený: schéma Zod, relačné kontroly, jedna transakcia, kontrola voči tabuľke šampionátu z hry |
| 4. Štatistické ukazovatele | splnený: zdokumentované vzorce, rozlíšenie nameraných a vypočítaných hodnôt, chýbajúca hodnota nie je nula |
| 5. Webové rozhranie | splnený: verejná aplikácia s analytickým pracovným priestorom, porovnaniami a prevádzkovými údajmi tímov |
| 6. Oddelenie dát a testovanie | splnený: súkromné pracovné priestory, 483 automatických testov |
| 7. Strojové učenie a predikcie | čiastočne splnený: teória a návrh (1.6, 2.6, 2.7), implementácia zostáva na ďalší vývoj |

Analýzou formátu sa zistilo, že uložená hra obsahuje komprimované databázy SQLite, z ktorých aplikácia číta
výsledky, tréningy, zastávky v boxoch, zmluvy, financie, budovy aj vývoj súčiastok. Dátový model v databáze
PostgreSQL uchováva historickú príslušnosť jazdcov k tímom, poradie odvodzuje z výsledkov a integritu
vynucuje obmedzeniami priamo v databáze. Správnosť importu potvrdila zhoda bodov s tabuľkou šampionátu z hry
a automatické testy.

Dôležitým zistením je, že hra podrobné údaje po skončení sezóny odstraňuje. Aplikácia preto neslúži len na zobrazenie
uloženej hry, ale pri priebežnom importe uchováva aj históriu, ktorú samotný súbor už neobsahuje.

Prínosom práce je verejná webová aplikácia, v ktorej si hráč bez inštalácie pozrie
analýzu vlastnej kariéry, pričom každé číslo je buď uložené hrou, alebo vypočítané zverejneným vzorcom.
Hlavným krokom ďalšieho vývoja je realizácia modulu strojového učenia a predikcií vrátane vyhodnotenia ich
presnosti.

---

## Zoznam použitých zdrojov

Bibliografické údaje zdrojov [2], [3], [10]–[12], [21]–[25] a [29] boli overené vyhľadaním (december 2026).

1. Frontier Developments. *F1 Manager 24* [videohra]. 2024. Dátum vydania (23. 7. 2024) podľa: GamingBolt.
   *F1 Manager 24 is Coming to PC and Consoles on July 23* [online].
   Dostupné na: https://gamingbolt.com/f1-manager-2024-is-coming-to-pc-and-consoles-on-july-23
2. CODD, E. F. A Relational Model of Data for Large Shared Data Banks. *Communications of the ACM*, 1970,
   roč. 13, č. 6, s. 377–387. DOI 10.1145/362384.362685.
3. WANG, R. Y., STRONG, D. M. Beyond Accuracy: What Data Quality Means to Data Consumers. *Journal of
   Management Information Systems*, 1996, roč. 12, č. 4, s. 5–33.
4. URRETA, I. *DatabaseEditor* [softvér, online]. GitHub.
   Dostupné na: https://github.com/IUrreta/DatabaseEditor [cit. 17. 12. 2026].
5. *FastF1* [softvér, online]. GitHub. Dostupné na: https://github.com/theOehrly/Fast-F1;
   *Jolpica-F1* [softvér, online]. GitHub. Dostupné na: https://github.com/jolpica/jolpica-f1 [cit. 17. 12. 2026].
6. Amazon Web Services. *Formula 1 and AWS* [online]. Dostupné na: https://aws.amazon.com/sports/f1/
7. Formula 1. „Fastest lap point to be scrapped in 2025 after latest FIA World Motor Sport Council
   meeting“. formula1.com, október 2024.
8. SQLite. *Database File Format* [online]. Dostupné na: https://www.sqlite.org/fileformat.html
9. DEUTSCH, P., GAILLY, J.-L. *RFC 1950: ZLIB Compressed Data Format Specification version 3.3* [online]. IETF,
   1996. Dostupné na: https://www.rfc-editor.org/rfc/rfc1950
10. LI, D. et al. ECharts: A declarative framework for rapid construction of web-based visualization.
    *Visual Informatics*, 2018, roč. 2, č. 2, s. 136–146.
11. TUFTE, E. R. *The Visual Display of Quantitative Information*. Cheshire, CT: Graphics Press, 1983.
12. CLEVELAND, W. S., McGILL, R. Graphical Perception: Theory, Experimentation, and Application to the
    Development of Graphical Methods. *Journal of the American Statistical Association*, 1984, roč. 79,
    č. 387, s. 531–554.
13. Oracle. *Oracle JET* 21.1.1 [softvér], balík npm `@oracle/oraclejet`, súbor
    `oj.redwood.cssvars.settings.css` (téma Redwood) [online]. Dostupné na: https://www.npmjs.com/package/@oracle/oraclejet
    [cit. 17. 12. 2026].
14. W3C. *Web Content Accessibility Guidelines (WCAG) 2.2*. W3C Recommendation [online], 2023.
    Dostupné na: https://www.w3.org/TR/WCAG22/
15. Oracle. *Oracle APEX 24.2 JavaScript API Reference: interactiveGrid*. Oracle Help Center [online].
    Dostupné na: https://docs.oracle.com/en/database/oracle/apex/24.2/aexjs/interactiveGrid.html
16. McLaren Applied / Motion Applied. *ATLAS Product Suite documentation* (Displays, Using parameters,
    Functions, Virtual Parameter Service) [online]. Dostupné na: https://docs.atlas.mclarenapplied.com [cit. 18. 12. 2026].
17. Catapult. *RaceWatch* [online]. Dostupné na: https://www.catapult.com/solutions/racewatch [cit. 18. 12. 2026].
18. Grafana Labs. *Grafana documentation: Dashboards, Variables, Time series* [online].
    Dostupné na: https://grafana.com/docs/grafana/latest/dashboards/ [cit. 18. 12. 2026].
19. OTTOSSON, B. *A perceptual color space for image processing* [blog, online], 2020.
    Dostupné na: https://bottosson.github.io/posts/oklab/
20. MACHADO, G. M., OLIVEIRA, M. M., FERNANDES, L. A. F. A Physiologically-based Model for Simulation of
    Color Vision Deficiency. *IEEE Transactions on Visualization and Computer Graphics*, 2009, roč. 15,
    č. 6, s. 1291–1298.
21. RUSSELL, S., NORVIG, P. *Artificial Intelligence: A Modern Approach*. 4. vyd. Hoboken: Pearson, 2020.
    ISBN 978-0-13-461099-3.
22. MITCHELL, T. M. *Machine Learning*. New York: McGraw-Hill, 1997.
23. HASTIE, T., TIBSHIRANI, R., FRIEDMAN, J. *The Elements of Statistical Learning: Data Mining, Inference,
    and Prediction*. 2. vyd. New York: Springer, 2009. DOI 10.1007/978-0-387-84858-7.
24. BRADLEY, R. A., TERRY, M. E. Rank Analysis of Incomplete Block Designs: I. The Method of Paired
    Comparisons. *Biometrika*, 1952, roč. 39, č. 3/4, s. 324–345.
25. BRIER, G. W. Verification of Forecasts Expressed in Terms of Probability. *Monthly Weather Review*,
    1950, roč. 78, č. 1, s. 1–3.
26. Motion Applied. *ATLAS documentation: Displays, Waveform display, Numeric display, Summary display* [online].
    Dostupné na: https://atlas.motionapplied.com/key-functionality/analyse/viewer/displays/ [cit. 18. 12. 2026].
27. ThatEd. *BTG_Site* [softvér, online]. GitHub. Dostupné na: https://github.com/ThatEd/BTG_Site
    [cit. 18. 12. 2026]. Repozitár neuvádza licenciu, preto sa z neho nepreberá kód; posúdené boli len ukazovatele.
28. NIST/SEMATECH. *e-Handbook of Statistical Methods*. National Institute of Standards and Technology [online].
    Dostupné na: https://www.itl.nist.gov/div898/handbook/
29. BROWN, L. D., CAI, T. T., DASGUPTA, A. Interval Estimation for a Binomial Proportion. *Statistical Science*, 2001,
    roč. 16, č. 2, s. 101–133. DOI 10.1214/ss/1009213286.
30. PETRÓCZY, D. G., CSATÓ, L. *Ranking-based competitive balance measures in Formula One* [online]. arXiv, 2026.
    Dostupné na: https://arxiv.org/abs/2607.23303 [cit. 23. 12. 2026].
31. POWELL, B. Generalizing the Elo rating system for multiplayer games and races: why endurance is better than speed.
    *Journal of Quantitative Analysis in Sports*, 2023, roč. 19, č. 3, s. 223–243. Dostupné aj na: https://eprints.whiterose.ac.uk/200471
32. LAAKSO, M., TAAGEPERA, R. "Effective" Number of Parties: A Measure with Application to West Europe. *Comparative Political
    Studies*, 1979, roč. 12, č. 1, s. 3–27.
33. Motor Sport Magazine. *F1 points system: how it works and what has changed* [online]. Dostupné na:
    https://www.motorsportmagazine.com/articles/single-seaters/f1/f1-points-system-how-it-works-and-what-has-changed [cit. 23. 12. 2026].
34. FEKETE, J.-D., PLAISANT, C. Excentric Labeling: Dynamic Neighborhood Labeling for Data Visualization. In *Proceedings of CHI 1999*.
    Dostupné na: https://drum.lib.umd.edu/handle/1903/973 [cit. 23. 12. 2026].
35. BEEN, K., DAICHES, E., YAP, C. Dynamic Map Labeling. *IEEE Transactions on Visualization and Computer Graphics*, 2006.
    Dostupné na: https://cs.nyu.edu/visual/home/pub/infovis06.pdf [cit. 23. 12. 2026].
36. *F1DB* [databáza, online]. GitHub. Licencia CC BY 4.0. Dostupné na: https://github.com/f1db/f1db [cit. 23. 12. 2026].

Zoznam konzultovaných technických zdrojov s poznámkou, čo sa z nich prevzalo, je v
[`docs/RESEARCH_SOURCES.md`](docs/RESEARCH_SOURCES.md).

---

## Príloha A: Stav kapitol a implementácie

*Tabuľka A1: Kapitoly osnovy a stav ich realizácie (k 22. 12. 2026)*

| Kapitola | Obsah | Stav |
|---|---|---|
| 1.1–1.5 | teória: dáta v motoršporte, F1 Manager 24, databázy, existujúce riešenia, vizualizácia | napísané |
| 1.6 | teória umelej inteligencie a strojového učenia | napísané |
| 2.1–2.5 | architektúra, extrakcia dát, databáza, rozhranie, analytika | implementované |
| 2.6 | AI/ML analytický modul | plánované, neimplementované |
| 2.7 | predikcie a hypotetické scenáre | plánované, neimplementované |
| 2.8 | testovanie a vyhodnotenie | implementované |

Podrobný stav vývoja: [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md).

## Upozornenie

Projekt nie je spojený so spoločnosťami Frontier Developments, Formula One Group ani s FIA. Názvy tímov,
jazdcov a okruhov pochádzajú z uloženej hry používateľa. Uložené hry sa považujú za súkromné údaje
používateľov a do repozitára sa nikdy neukladajú.
