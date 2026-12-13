# Poročilo: zajem rezultatov FIB Serie A / Serie A2 est (volo), 13. 12. 2025 – 13. 12. 2026

Zajeto 13. 12. 2026 z uradne strani italijanske balinarske zveze (FIB, specialità volo):
<https://www.federbocce.it/volo/calendari/campionati-di-serie/fibcampionatiserie.html>

## Struktura strani FIB

- Vstopna stran prvenstev ima izbirnik sezone (`anno`): vrednost **2026** = sezona
  2025/26, **2027** = sezona 2026/27.
- Vsako tekmovanje/fazo identificira URL vzorca
  `…/fibcampionato/{anno}|{id_comp}|Volo|{giornata}.html` (znak `|` je v URL kodiran
  kot `%7C`). Zadnje število je številka kroga (giornata); vsak krog ima svojo stran.
- Stran kroga vsebuje tabelo: datum, domači, gostje, ekipni izid, in pri odigranih
  tekmah povezavo »dettaglio partita« na **PDF referto** na `files.federbocce.it/filegare/…`.
- Relevantni id-ji:
  - sezona 2025/26: Serie A girone unico `280808` (18 krogov), Serie A final four
    `316208`, Serie A play out `316308`; Serie A2 girone Est `281008` (14 krogov),
    A2 play out est `306508`, A2 final four `307408`.
  - sezona 2026/27: Serie A girone unico `322520` (14 krogov), Serie A2 girone 2 Est
    `322523` (14 krogov).

## Kje SO in kje NISO set-level podatki

**Set-level podatkov (posamezne igre: terna, individuale, coppia, precisione,
progressivo, staffetta) v tem zajemu NI.**

- HTML strani federbocce.it prikazujejo **samo ekipne izide** (npr. La Perosina –
  Noventa 14 : 10). Posamezne igre so izključno v PDF refertih na gostitelju
  `files.federbocce.it`.
- Ta gostitelj v omrežni politiki okolja ni dovoljen (dovoljen je le
  `federbocce.it` / `www.federbocce.it`); predlog, da se doda v dovoljenja, je bil
  med sejo **dvakrat zavrnjen**, zato PDF-jev ni bilo mogoče prenesti. PDF-ji
  **niso** zrcaljeni na `www.federbocce.it/filegare/…` (404).
- Preverjeno je bilo tudi, ali so set-level podatki še kje na dovoljenem
  gostitelju: **novice** (`/volo/news/…`, npr. članki »Serie AM …« po vsakem
  krogu) vsebujejo le ekipne povzetke v prozi, brez posameznih iger; strani
  **Pdf** (`/volo/calendari/pdf/…`) vsebujejo samo koledarje in razporede, ne
  rezultatov. Set-level podatkov na dovoljenem gostitelju torej NI.
- Vsaka tekma v `podatki.json` ima polje `referto_pdf` s točnim URL-jem referta;
  celoten popis blokiranih URL-jev je v razdelku
  [Blokirani PDF referti](#blokirani-pdf-referti-filesfederbocceit) spodaj, tako
  da se set-level podatki lahko doberejo naknadno (potreben je dostop do
  `files.federbocce.it`).

## Pokritost obdobja 13. 12. 2025 – 13. 12. 2026

Zajete so vse tekme ekip s slovenskimi igralci (La Perosina, Noventa di Piave,
Pederobba, Pasch, Villaraspa) v obdobju — skupno **78 tekem**:

| Tekmovanje | Krogi/faze v obdobju |
|---|---|
| Serie A 2025/26 (girone unico) | g5 (13. 12. 2025) – g18 (11. 4. 2026) + zaostale tekme g1 in g4 (glej posebnosti) |
| Serie A 2025/26 final four | 2.–3. 5. 2026 (La Perosina: polfinale in finale) |
| Serie A 2025/26 play out | 1. 5. 2026 (Auxilium – Nus; brez slovenskih ekip, ni v podatkih) |
| Serie A2 Est 2025/26 | g4 (13. 12. 2025) – g14 (7. 3. 2026) |
| Serie A2 2025/26 play out est | 21. 3. 2026 (Saranese – Dolada; brez slovenskih ekip, ni v podatkih) |
| Serie A2 2025/26 final four | 28.–29. 3. 2026 (Pasch in Villaraspa) |
| Serie A 2026/27 (girone unico) | g1 (7. 11. 2026) – g4 (12. 12. 2026); g5+ po 13. 12. 2026 |
| Serie A2 girone 2 Est 2026/27 | g1 (21. 11. 2026) – g4 (12. 12. 2026) |

Tekme pred 13. 12. 2025 (Serie A g1–g4 po koledarju, A2 Est g1–g3) in po
13. 12. 2026 niso vključene.

Število tekem na ekipo v obdobju: La Perosina 22, Noventa di Piave 19, Pasch 17,
Villaraspa 16, Pederobba 15.

## Posebnosti

- **Zaostale/prestavljene tekme Serie A 2025/26**: 1. krog je bil razbit —
  La Perosina – Crc Gaglianico odigrana 14. 12. 2025, Quadrifoglio – Noventa
  10. 1. 2026 (ostale tekme kroga 15. 11. 2025, pred obdobjem); tekma 1. kroga
  Auxilium – Mondovì šele 15. 2. 2026 (brez naših ekip). Tekma 4. kroga
  La Perosina – Quadrifoglio odigrana 1. 2. 2026. Datumi v `podatki.json` so
  dejanski datumi posamezne tekme, ne nominalni datum kroga.
- **A2 Est 2025/26, 8. krog** je bil igran na dva dni (24. in 25. 1. 2026).
- **Finale A2 final four** (Pasch – Veloce Club, 29. 3. 2026) na strani FIB
  **nima objavljenega izida** (`izid: null`); polfinale Veloce – Villaraspa se je
  končalo 12 : 12 (o napredovanju je očitno odločalo dodatno merilo, iz HTML ni
  razvidno katero).
- **Serie A 2025/26 final four**: La Perosina je v polfinalu premagala Chiavarese
  13 : 11, v finalu izgubila proti BRB Ivrea 11 : 13 (naslov prvaka: BRB Ivrea).
- V sezoni 2026/27 so imena ekip na strani zapisana z oznako pokrajine, npr.
  »LA PEROSINA BOULENCIEL ASD (TO)«, »A.S.D. BOCCIOFILA NOVENTA DI PIAVE (VE)«,
  »BOCC.VILLARASPA BCC A.S.D (GO)« — ista ekipa ima torej med sezonama različen niz.
- Kazni/odvzemi točk iz strani s krogi niso razvidni; lestvice jih ne označujejo
  posebej.

## Datoteke

- `podatki.json` — 78 tekem s polji liga, sezona, faza, giornata, datum, domači,
  gostje, izid, zmagal, `igre: []` (prazno — glej zgoraj), vir_html, referto_pdf,
  surovo (pot do surovega besedila).
- `surovo/` — 37 besedilnih izvlečkov strani krogov (tabela kroga + URL vira +
  seznam PDF refertov), iz katerih so bili podatki izluščeni, ter 4 besedilni
  izvlečki uradnih koledarskih PDF-jev (`koledar_*.txt`, preneseni z dovoljenega
  gostitelja `www.federbocce.it`) za navzkrižno preverjanje terminov.

## Blokirani PDF referti (files.federbocce.it)

Edini gostitelj s set-level podatki, ki iz tega okolja ni dosegljiv, je
**`files.federbocce.it`** (pot `/filegare/<id>.pdf`). Spodaj je popoln seznam
vseh 78 refertov tekem s slovensko udeležbo v obdobju; krog »final four« pomeni
zaključni turnir. Isti URL-ji so tudi v `podatki.json` (polje `referto_pdf`).

| Liga | Sezona | Krog | Datum | Tekma | PDF referto (files.federbocce.it) |
|---|---|---|---|---|---|
| Serie A | 2025/26 | final four | 2026-05-02 | LA PEROSINA BOULENCIEL ASD – A. B. CHIAVARESE-ASD | https://files.federbocce.it/filegare/2432730608.pdf |
| Serie A | 2025/26 | final four | 2026-05-03 | BRB IVREA ASD – LA PEROSINA BOULENCIEL ASD | https://files.federbocce.it/filegare/2432730708.pdf |
| Serie A | 2025/26 | 1 | 2025-12-14 | LA PEROSINA BOULENCIEL ASD – Crc Gaglianico | https://files.federbocce.it/filegare/2432119508.pdf |
| Serie A | 2025/26 | 1 | 2026-01-10 | A.S.D.QUADRIFOGLIO – NOVENTA | https://files.federbocce.it/filegare/2432119808.pdf |
| Serie A | 2025/26 | 4 | 2026-02-01 | LA PEROSINA BOULENCIEL ASD – A.S.D.QUADRIFOGLIO | https://files.federbocce.it/filegare/2432121308.pdf |
| Serie A | 2025/26 | 5 | 2025-12-13 | BOCCE MONDOVI PRODUTTORI DI GOVONE – NOVENTA | https://files.federbocce.it/filegare/2432121808.pdf |
| Serie A | 2025/26 | 5 | 2025-12-13 | LA PEROSINA BOULENCIEL ASD – AUXILIUM BERTOLOTTO PORTE | https://files.federbocce.it/filegare/2432121708.pdf |
| Serie A | 2025/26 | 6 | 2025-12-20 | A. B. CHIAVARESE-ASD – LA PEROSINA BOULENCIEL ASD | https://files.federbocce.it/filegare/2432122108.pdf |
| Serie A | 2025/26 | 6 | 2025-12-20 | AUXILIUM BERTOLOTTO PORTE – NOVENTA | https://files.federbocce.it/filegare/2432121908.pdf |
| Serie A | 2025/26 | 7 | 2026-01-17 | LA PEROSINA BOULENCIEL ASD – NOVENTA | https://files.federbocce.it/filegare/2432122508.pdf |
| Serie A | 2025/26 | 8 | 2026-01-24 | LA PEROSINA BOULENCIEL ASD – BOCCIOFILA MARENESE ASD | https://files.federbocce.it/filegare/2432123108.pdf |
| Serie A | 2025/26 | 8 | 2026-01-24 | NOVENTA – A. B. CHIAVARESE-ASD | https://files.federbocce.it/filegare/2432123208.pdf |
| Serie A | 2025/26 | 9 | 2026-01-31 | Crc Gaglianico – NOVENTA | https://files.federbocce.it/filegare/2432123508.pdf |
| Serie A | 2025/26 | 9 | 2026-01-31 | S.B. NUS – LA PEROSINA BOULENCIEL ASD | https://files.federbocce.it/filegare/2432123808.pdf |
| Serie A | 2025/26 | 10 | 2026-02-07 | Crc Gaglianico – LA PEROSINA BOULENCIEL ASD | https://files.federbocce.it/filegare/2432124108.pdf |
| Serie A | 2025/26 | 10 | 2026-02-07 | NOVENTA – A.S.D.QUADRIFOGLIO | https://files.federbocce.it/filegare/2432124308.pdf |
| Serie A | 2025/26 | 11 | 2026-02-14 | LA PEROSINA BOULENCIEL ASD – BOCCE MONDOVI PRODUTTORI DI GOVONE | https://files.federbocce.it/filegare/2432124508.pdf |
| Serie A | 2025/26 | 11 | 2026-02-14 | S.B. NUS – NOVENTA | https://files.federbocce.it/filegare/2432124708.pdf |
| Serie A | 2025/26 | 12 | 2026-02-21 | LA PEROSINA BOULENCIEL ASD – BRB IVREA ASD | https://files.federbocce.it/filegare/2432124908.pdf |
| Serie A | 2025/26 | 12 | 2026-02-21 | NOVENTA – BOCCIOFILA MARENESE ASD | https://files.federbocce.it/filegare/2432125208.pdf |
| Serie A | 2025/26 | 13 | 2026-02-28 | A.S.D.QUADRIFOGLIO – LA PEROSINA BOULENCIEL ASD | https://files.federbocce.it/filegare/2432125608.pdf |
| Serie A | 2025/26 | 13 | 2026-02-28 | BRB IVREA ASD – NOVENTA | https://files.federbocce.it/filegare/2432125408.pdf |
| Serie A | 2025/26 | 14 | 2026-03-07 | AUXILIUM BERTOLOTTO PORTE – LA PEROSINA BOULENCIEL ASD | https://files.federbocce.it/filegare/2432125908.pdf |
| Serie A | 2025/26 | 14 | 2026-03-07 | NOVENTA – BOCCE MONDOVI PRODUTTORI DI GOVONE | https://files.federbocce.it/filegare/2432126108.pdf |
| Serie A | 2025/26 | 15 | 2026-03-14 | LA PEROSINA BOULENCIEL ASD – A. B. CHIAVARESE-ASD | https://files.federbocce.it/filegare/2432126508.pdf |
| Serie A | 2025/26 | 15 | 2026-03-14 | NOVENTA – AUXILIUM BERTOLOTTO PORTE | https://files.federbocce.it/filegare/2432126608.pdf |
| Serie A | 2025/26 | 16 | 2026-03-21 | NOVENTA – LA PEROSINA BOULENCIEL ASD | https://files.federbocce.it/filegare/2432127308.pdf |
| Serie A | 2025/26 | 17 | 2026-03-28 | A. B. CHIAVARESE-ASD – NOVENTA | https://files.federbocce.it/filegare/2432127408.pdf |
| Serie A | 2025/26 | 17 | 2026-03-28 | BOCCIOFILA MARENESE ASD – LA PEROSINA BOULENCIEL ASD | https://files.federbocce.it/filegare/2432127608.pdf |
| Serie A | 2025/26 | 18 | 2026-04-11 | LA PEROSINA BOULENCIEL ASD – S.B. NUS | https://files.federbocce.it/filegare/2432128108.pdf |
| Serie A | 2025/26 | 18 | 2026-04-11 | NOVENTA – Crc Gaglianico | https://files.federbocce.it/filegare/2432128208.pdf |
| Serie A2 | 2025/26 | final four | 2026-03-28 | ASD BOCCIOFILA PASCH – A.S.D.  G.P.C. LA BOCCIA CARCARE | https://files.federbocce.it/filegare/2432604708.pdf |
| Serie A2 | 2025/26 | final four | 2026-03-28 | VELOCE CLUB – VILLARASPA | https://files.federbocce.it/filegare/2432604808.pdf |
| Serie A2 | 2025/26 | final four | 2026-03-29 | ASD BOCCIOFILA PASCH – VELOCE CLUB | https://files.federbocce.it/filegare/2432604908.pdf |
| Serie A2 Est | 2025/26 | 4 | 2025-12-13 | ASD BOCCIOFILA PASCH – BIRRERIA  PEDAVENA | https://files.federbocce.it/filegare/2432135308.pdf |
| Serie A2 Est | 2025/26 | 4 | 2025-12-13 | ASD BOCCIOFILA PEDEROBBA – VILLARASPA | https://files.federbocce.it/filegare/2432135408.pdf |
| Serie A2 Est | 2025/26 | 5 | 2025-12-20 | BIRRERIA  PEDAVENA – ASD BOCCIOFILA PEDEROBBA | https://files.federbocce.it/filegare/2432135808.pdf |
| Serie A2 Est | 2025/26 | 5 | 2025-12-20 | VILLARASPA – ASD BOCCIOFILA PASCH | https://files.federbocce.it/filegare/2432135908.pdf |
| Serie A2 Est | 2025/26 | 6 | 2026-01-10 | ASD BOCCIOFILA PASCH – A.S.D. BOCCIOFILA CODROIPESE | https://files.federbocce.it/filegare/2432136108.pdf |
| Serie A2 Est | 2025/26 | 6 | 2026-01-10 | Asd Bocciofila Saranese – ASD BOCCIOFILA PEDEROBBA | https://files.federbocce.it/filegare/2432136308.pdf |
| Serie A2 Est | 2025/26 | 6 | 2026-01-10 | Cussignacco – VILLARASPA | https://files.federbocce.it/filegare/2432136008.pdf |
| Serie A2 Est | 2025/26 | 7 | 2026-01-17 | ASD BOCCIOFILA PEDEROBBA – ASD BOCCIOFILA PASCH | https://files.federbocce.it/filegare/2432136608.pdf |
| Serie A2 Est | 2025/26 | 7 | 2026-01-17 | VILLARASPA – BIRRERIA  PEDAVENA | https://files.federbocce.it/filegare/2432136708.pdf |
| Serie A2 Est | 2025/26 | 8 | 2026-01-24 | A.S.D. BOCCIOFILA DOLADA SERIBELL – ASD BOCCIOFILA PEDEROBBA | https://files.federbocce.it/filegare/2432136908.pdf |
| Serie A2 Est | 2025/26 | 8 | 2026-01-24 | VILLARASPA – A.S.D. BOCCIOFILA CODROIPESE | https://files.federbocce.it/filegare/2432137108.pdf |
| Serie A2 Est | 2025/26 | 8 | 2026-01-25 | Cussignacco – ASD BOCCIOFILA PASCH | https://files.federbocce.it/filegare/2432136808.pdf |
| Serie A2 Est | 2025/26 | 9 | 2026-01-31 | ASD BOCCIOFILA PASCH – A.S.D. BOCCIOFILA DOLADA SERIBELL | https://files.federbocce.it/filegare/2432137308.pdf |
| Serie A2 Est | 2025/26 | 9 | 2026-01-31 | ASD BOCCIOFILA PEDEROBBA – Cussignacco | https://files.federbocce.it/filegare/2432137408.pdf |
| Serie A2 Est | 2025/26 | 9 | 2026-01-31 | Asd Bocciofila Saranese – VILLARASPA | https://files.federbocce.it/filegare/2432137508.pdf |
| Serie A2 Est | 2025/26 | 10 | 2026-02-07 | A.S.D. BOCCIOFILA CODROIPESE – ASD BOCCIOFILA PEDEROBBA | https://files.federbocce.it/filegare/2432137608.pdf |
| Serie A2 Est | 2025/26 | 10 | 2026-02-07 | Asd Bocciofila Saranese – ASD BOCCIOFILA PASCH | https://files.federbocce.it/filegare/2432137808.pdf |
| Serie A2 Est | 2025/26 | 10 | 2026-02-07 | VILLARASPA – A.S.D. BOCCIOFILA DOLADA SERIBELL | https://files.federbocce.it/filegare/2432137908.pdf |
| Serie A2 Est | 2025/26 | 11 | 2026-02-14 | BIRRERIA  PEDAVENA – ASD BOCCIOFILA PASCH | https://files.federbocce.it/filegare/2432138208.pdf |
| Serie A2 Est | 2025/26 | 11 | 2026-02-14 | VILLARASPA – ASD BOCCIOFILA PEDEROBBA | https://files.federbocce.it/filegare/2432138308.pdf |
| Serie A2 Est | 2025/26 | 12 | 2026-02-21 | ASD BOCCIOFILA PASCH – VILLARASPA | https://files.federbocce.it/filegare/2432138508.pdf |
| Serie A2 Est | 2025/26 | 12 | 2026-02-21 | ASD BOCCIOFILA PEDEROBBA – BIRRERIA  PEDAVENA | https://files.federbocce.it/filegare/2432138608.pdf |
| Serie A2 Est | 2025/26 | 13 | 2026-02-28 | A.S.D. BOCCIOFILA CODROIPESE – ASD BOCCIOFILA PASCH | https://files.federbocce.it/filegare/2432138908.pdf |
| Serie A2 Est | 2025/26 | 13 | 2026-02-28 | ASD BOCCIOFILA PEDEROBBA – Asd Bocciofila Saranese | https://files.federbocce.it/filegare/2432139008.pdf |
| Serie A2 Est | 2025/26 | 13 | 2026-02-28 | VILLARASPA – Cussignacco | https://files.federbocce.it/filegare/2432139108.pdf |
| Serie A2 Est | 2025/26 | 14 | 2026-03-07 | ASD BOCCIOFILA PASCH – ASD BOCCIOFILA PEDEROBBA | https://files.federbocce.it/filegare/2432139308.pdf |
| Serie A2 Est | 2025/26 | 14 | 2026-03-07 | BIRRERIA  PEDAVENA – VILLARASPA | https://files.federbocce.it/filegare/2432139408.pdf |
| Serie A | 2026/27 | 1 | 2026-11-07 | LA PEROSINA BOULENCIEL ASD (TO) – A.S.D. BOCCIOFILA NOVENTA DI PIAVE (VE) | https://files.federbocce.it/filegare/2432837608.pdf |
| Serie A | 2026/27 | 2 | 2026-11-21 | A.S.D. BOCCIOFILA NOVENTA DI PIAVE (VE) – BRB IVREA ASD (TO) | https://files.federbocce.it/filegare/2432838008.pdf |
| Serie A | 2026/27 | 2 | 2026-11-21 | CRC GAGLIANICO BOTALLA FORMAGGI (BI) – LA PEROSINA BOULENCIEL ASD (TO) | https://files.federbocce.it/filegare/2432837808.pdf |
| Serie A | 2026/27 | 3 | 2026-12-05 | A.B.CHIAVARESE - ASD (GE) – LA PEROSINA BOULENCIEL ASD (TO) | https://files.federbocce.it/filegare/2432838208.pdf |
| Serie A | 2026/27 | 3 | 2026-12-05 | ASD BOCCE MONDOVI' PRODUTTORI DI GOVONE (CN) – A.S.D. BOCCIOFILA NOVENTA DI PIAVE (VE) | https://files.federbocce.it/filegare/2432838308.pdf |
| Serie A | 2026/27 | 4 | 2026-12-12 | A.B.CHIAVARESE - ASD (GE) – A.S.D. BOCCIOFILA NOVENTA DI PIAVE (VE) | https://files.federbocce.it/filegare/2432838708.pdf |
| Serie A | 2026/27 | 4 | 2026-12-12 | LA PEROSINA BOULENCIEL ASD (TO) – ASD BOCCE MONDOVI' PRODUTTORI DI GOVONE (CN) | https://files.federbocce.it/filegare/2432838808.pdf |
| Serie A2 Est | 2026/27 | 1 | 2026-11-21 | ASD BOCCIOFILA OSOPPANA (UD) – ASD BOCCIOFILA PEDEROBBA (BL) | https://files.federbocce.it/filegare/2432854308.pdf |
| Serie A2 Est | 2026/27 | 1 | 2026-11-21 | ASD BOCCIOFILA PASCH (PN) – A.S.D. BOCCIOFILA CODROIPESE (UD) | https://files.federbocce.it/filegare/2432854408.pdf |
| Serie A2 Est | 2026/27 | 1 | 2026-11-21 | BOCC.VILLARASPA BCC A.S.D (GO) – ASD BOCCIOFILA SARANESE (TV) | https://files.federbocce.it/filegare/2432854508.pdf |
| Serie A2 Est | 2026/27 | 2 | 2026-11-28 | ASD BOCCIOFILA PEDEROBBA (BL) – ASD BOCCIOFILA PASCH (PN) | https://files.federbocce.it/filegare/2432854808.pdf |
| Serie A2 Est | 2026/27 | 2 | 2026-11-28 | CUSSIGNACCO (UD) – BOCC.VILLARASPA BCC A.S.D (GO) | https://files.federbocce.it/filegare/2432854708.pdf |
| Serie A2 Est | 2026/27 | 3 | 2026-12-05 | ASD BOCCIOFILA DOLADA SERIBELL (BL) – ASD BOCCIOFILA PASCH (PN) | https://files.federbocce.it/filegare/2432855108.pdf |
| Serie A2 Est | 2026/27 | 3 | 2026-12-05 | ASD BOCCIOFILA SARANESE (TV) – ASD BOCCIOFILA PEDEROBBA (BL) | https://files.federbocce.it/filegare/2432855208.pdf |
| Serie A2 Est | 2026/27 | 3 | 2026-12-05 | BOCC.VILLARASPA BCC A.S.D (GO) – ASD BOCCIOFILA OSOPPANA (UD) | https://files.federbocce.it/filegare/2432855308.pdf |
| Serie A2 Est | 2026/27 | 4 | 2026-12-12 | ASD BOCCIOFILA PASCH (PN) – CUSSIGNACCO (UD) | https://files.federbocce.it/filegare/2432855608.pdf |
| Serie A2 Est | 2026/27 | 4 | 2026-12-12 | BOCC.VILLARASPA BCC A.S.D (GO) – ASD BOCCIOFILA PEDEROBBA (BL) | https://files.federbocce.it/filegare/2432855708.pdf |
