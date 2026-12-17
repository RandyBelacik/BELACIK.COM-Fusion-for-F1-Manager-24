# BELACIK.COM Fusion (for F1 Manager 24) – maturitná práca

Tento repozitár je **praktická časť maturitnej práce** autora Randy Belacik (GitHub
[RandyBelacik](https://github.com/RandyBelacik)). Pracovný názov práce: *Databázový a analytický systém
na spracovanie dát z motoršportových simulácií*.

Výsledkom je webová aplikácia **BELACIK.COM Fusion**. Hráč do nej nahrá uloženú hru (`.sav`) z
F1 Manager 24 a aplikácia z nej zostaví relačnú databázu jeho kariéry: jazdcov, tímy, kalendár,
kvalifikácie a výsledky pretekov. Z nich potom počíta poradie šampionátu, porovnania jazdcov a tímov
a grafy vývoja sezóny.

| | |
|---|---|
| Typ práce | maturitná práca, praktická časť (softvérový projekt) |
| Aplikácia | Next.js 16, React 19, TypeScript, PostgreSQL (Neon), Drizzle ORM, Apache ECharts |
| Zdroj dát | uložené hry F1 Manager 24 (Frontier Developments, 2024) |
| Nasadenie | Vercel, každý návštevník má vlastný súkromný pracovný priestor |
| Verzie | `Build 0.1.N`, kde N je počet commitov v histórii (zobrazené v pätičke stránky) |

Technická dokumentácia (v angličtine) je v priečinku [`docs/`](docs/). Tento súbor sumarizuje
teoretickú časť a prepája ju s tým, čo je v aplikácii naozaj implementované.

## Stav: čo je hotové

- **Implementované:** čítanie uloženej hry priamo v prehliadači, mapovanie tabuliek hry na vlastný
  dátový model, validácia na serveri, uloženie v jednej transakcii, súkromné pracovné priestory,
  poradie jazdcov a konštruktérov, detail pretekov, jazdca, tímu a sezóny, porovnania, grafy.
- **Overené:** mapovanie bolo overené na reálnej uloženej hre (build hry 1.11.0). Body vypočítané z
  importovaných výsledkov sa zhodujú s tabuľkou šampionátu, ktorú si ukladá samotná hra, pre každého
  jazdca. Túto kontrolu aplikácia opakuje pri každom importe.
- **Čiastočne:** podporovaný je len F1 Manager 24; iné buildy hry môžu mať inú schému (import vtedy
  skončí chybou so zoznamom nájdených tabuliek, nič sa neodhaduje).
- **Plánované:** používateľské účty (zatiaľ súkromný odkaz), ďalšie zdroje dát.

Podrobnosti: [`docs/DEVELOPMENT_PROGRESS.md`](docs/DEVELOPMENT_PROGRESS.md),
[`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

---

## Teoretická časť

### 1.1 Motoršport a význam dátovej analýzy

**Aké dáta motoršport produkuje.** V motoršporte, a najmä vo Formule 1, vzniká niekoľko vrstiev dát:

| Vrstva | Príklady | Typická granularita |
|---|---|---|
| Výsledky | poradie v cieli, štartová pozícia, počet kôl, stav (dokončil, DNF, DSQ), body | jeden riadok na jazdca a podujatie |
| Kvalifikácia | poradie, najrýchlejšie kolo v Q1/Q2/Q3, odstup od najlepšieho | jeden riadok na jazdca a kvalifikáciu |
| Časovanie | časy kôl a sektorov, zastávky v boxoch, typ pneumatík | jeden riadok na kolo |
| Telemetria | rýchlosť, otáčky, plyn, brzda, prevodový stupeň, poloha na trati | desiatky vzoriek za sekundu |
| Kontext | kalendár, okruhy, tímy, prestupy jazdcov, pravidlá bodovania | podľa sezóny |

Aplikácia pracuje s prvými dvoma vrstvami a s kontextom, pretože tie uloženie hry F1 Manager 24
obsahuje v ucelenej podobe (pozri 1.2).

**Ako dáta pomáhajú hodnotiť výkon.** Samotný počet bodov hovorí o výsledku, nie o výkone. Preto sa
používajú odvodené ukazovatele, napríklad:

- priemerná cieľová a štartová pozícia a ich rozdiel (získané alebo stratené pozície),
- podiel dokončených pretekov (spoľahlivosť),
- súboj s tímovým kolegom v kvalifikácii a v pretekoch (rovnaké auto, teda najférovejšie porovnanie),
- body na štart, počet víťazstiev, pódií a pole position,
- vývoj kumulatívnych bodov počas sezóny.

Definície všetkých ukazovateľov sú na jednom mieste v kóde (`src/lib/analytics`) a opísané v
[`docs/ANALYTICS_METHODOLOGY.md`](docs/ANALYTICS_METHODOLOGY.md) aj na stránke *Methodology* v aplikácii.
Dôležité pravidlo: chýbajúca hodnota sa nikdy nepočíta ako nula (napr. jazdec bez štartu nemá
priemernú pozíciu 0, ale „—“).

**Dáta pri rozhodovaní.** Tímy F1 využívajú dáta pri voľbe stratégie (kedy zastaviť v boxoch, na aké
pneumatiky), pri vývoji auta a pri hodnotení jazdcov. Dáta sa dostávajú aj k fanúšikom: Formula 1 a
Amazon Web Services spolupracujú na grafikách „F1 Insights“, ktoré počas prenosu ukazujú
napr. pravdepodobnosti stratégií a porovnania výkonu [6]. V manažérskej hre robí hráč podobné
rozhodnutia (stratégia, vývoj auta, výber jazdcov) a analýza jeho vlastnej kariéry mu ukazuje, ktoré
rozhodnutia fungovali.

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
| `Staff_BasicData`, `Staff_DriverData` | meno, dátum narodenia, národnosť, štartové číslo | jazdci |
| `Teams`, `Teams_Colours` | názov, farby (ARGB), séria (F1/F2/F3) | tímy, farby v grafoch |
| `Races_DriverStandings` | poradie šampionátu podľa hry | kontrola správnosti importu |
| `Player` | tím hráča, začiatok kariéry | rozsah importu |

**Zistené špecifiká, ktoré treba ošetriť:** dátumy sú uložené ako poradové číslo dňa (epocha
30. 12. 1899, napr. 45353 = 2. 3. 2024); mená sú buď lokalizačné kľúče, alebo doslovné reťazce;
výsledky F2 a F3 sú v rovnakých tabuľkách ako F1 a musia sa odfiltrovať; sezóny pred začiatkom
kariéry obsahujú len čiastočnú históriu, a preto sa neimportujú. Každý takýto predpoklad aplikácia
pri importe vypíše ako upozornenie.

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
                    └─1─N imports              │  └─1─N qualifying_results
                                               └─N─1 circuits
```

Rozhodnutia, ktoré majú teoretický základ:

- **Výsledok ukladá tím z daného podujatia**, nie aktuálny tím jazdca. Inak by prestup jazdca
  spätne zmenil históriu.
- **Poradie šampionátu sa neukladá, ale vždy odvodzuje** z výsledkov. Uložené poradie by sa mohlo
  rozísť s výsledkami (porušenie normalizácie).
- **Každý záznam patrí k jednému zdroju dát** (`data_sources`) a ten k jednému pracovnému priestoru.
  Kariéry rôznych hráčov sa nikdy nemiešajú.

**Základné operácie** sú SELECT, INSERT, UPDATE a DELETE (CRUD). Import robí *upsert* (vlož alebo
aktualizuj podľa kľúča zo zdroja), všetko v **jednej transakcii**: buď sa uloží celý import, alebo nič.

**Čistenie a konzistentnosť dát.** Kvalita dát nie je len presnosť; Wang a Strong [3] ju opisujú
viacerými rozmermi, napr. úplnosť, konzistentnosť, aktuálnosť a interpretovateľnosť. V aplikácii sa
to premieta takto:

| Rozmer | Riešenie v aplikácii |
|---|---|
| Správnosť formátu | každý záznam prechádza schémou (knižnica Zod), dáta z prehliadača sa považujú za nedôveryhodné |
| Konzistentnosť | relačné kontroly (napr. dve rôzne autá nemôžu mať rovnakú cieľovú pozíciu), obmedzenia `CHECK`, `UNIQUE` a cudzie kľúče v databáze |
| Úplnosť | chýbajúca hodnota zostane `NULL` a zobrazí sa ako „—“, nikdy nie ako 0 |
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
| **Jolpica-F1** | otvorené API s historickými výsledkmi F1, nástupca rozhrania Ergast | databáza skutočných výsledkov | skutočná F1; inšpirácia pre dátový model |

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
| Kto je lepší z dvoch jazdcov? | porovnávacia matica a súboj s kolegom | rovnaké metriky vedľa seba, najlepšia hodnota zvýraznená |
| Ktorý tím je ktorý? | farba tímu z hry pri mene a v grafoch | farba nesie význam, nie ozdobu |

Ďalšie pravidlá v UI: čísla majú tabulárne číslice, aby boli stĺpce zarovnané; čísla sú zarovnané
doprava; P1–P3 majú jemné odlíšenie; chýbajúce hodnoty sa zobrazujú ako „—“; dizajn je tmavý a
neutrálny, aby farby tímov boli jediné výrazné farby v dátach. Dizajnový systém je opísaný v
[`docs/UI_DESIGN_SYSTEM.md`](docs/UI_DESIGN_SYSTEM.md).

---

## Zdroje

Bibliografické údaje zdrojov [2], [3], [10], [11], [12] boli overené vyhľadaním (december 2026).
Pred citovaním v texte práce ich treba prečítať a citovať konkrétne strany.

1. Frontier Developments. *F1 Manager 24*. Videohra, vydaná 23. 7. 2024. Dátum vydania napr.
   GamingBolt: „F1 Manager 24 is Coming to PC and Consoles on July 23“,
   https://gamingbolt.com/f1-manager-2024-is-coming-to-pc-and-consoles-on-july-23
2. CODD, E. F. A Relational Model of Data for Large Shared Data Banks. *Communications of the ACM*,
   1970, roč. 13, č. 6, s. 377–387. DOI 10.1145/362384.362685.
3. WANG, R. Y., STRONG, D. M. Beyond Accuracy: What Data Quality Means to Data Consumers.
   *Journal of Management Information Systems*, 1996, roč. 12, č. 4, s. 5–33.
4. URRETA, I. *DatabaseEditor* [softvér]. GitHub, https://github.com/IUrreta/DatabaseEditor
   (README, LICENSE a package.json prečítané 17. 12. 2026).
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

Zoznam konzultovaných technických zdrojov s poznámkou, čo sa z nich prevzalo:
[`docs/RESEARCH_SOURCES.md`](docs/RESEARCH_SOURCES.md).

## Upozornenie

Projekt nie je spojený s Frontier Developments, Formula One Group ani FIA. Názvy tímov, jazdcov a
okruhov pochádzajú z uloženej hry používateľa. Uložené hry sú osobné dáta a do repozitára sa
nikdy neukladajú.
