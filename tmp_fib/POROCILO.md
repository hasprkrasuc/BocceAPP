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
  med sejo **zavrnjen**, zato PDF-jev ni bilo mogoče prenesti. PDF-ji **niso**
  zrcaljeni na `www.federbocce.it/filegare/…` (404).
- Vsaka tekma v `podatki.json` ima polje `referto_pdf` s točnim URL-jem referta,
  tako da se set-level podatki lahko doberejo naknadno (potreben je dostop do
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
  seznam PDF refertov), iz katerih so bili podatki izluščeni.
