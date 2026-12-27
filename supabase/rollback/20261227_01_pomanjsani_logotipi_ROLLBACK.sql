-- Varnostna kopija naslovov logotipov pred pomanjšanjem (27. 12. 2026).
--
-- Gumb v Administracija → Klubi pomanjšane logotipe naloži pod novim imenom
-- (…-mala.…) in klub usmeri nanje. Izvirne datoteke v shrambi ostanejo, zato
-- ta skripta samo kaže nazaj nanje. Spremeni le klube, ki kažejo na
-- pomanjšano datoteko; pozneje ročno zamenjanih logotipov se ne dotakne.

-- BALIN KLUB BALINC POLZELA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/b1c06e19-df61-4746-bd6f-118a093277aa-1787528223428.png'
  where id = 'b1c06e19-df61-4746-bd6f-118a093277aa' and logo_url like '%-mala.%';

-- BALIN KLUB VOLIČINA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/2e043487-ab63-483b-ba09-1d1c4c2b7e9c-1787607775568.png'
  where id = '2e043487-ab63-483b-ba09-1d1c4c2b7e9c' and logo_url like '%-mala.%';

-- BALINARSKI KLUB BLAGAJANA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/b3f7e407-a387-4f75-9753-304ee68eb103-1787608150360.png'
  where id = 'b3f7e407-a387-4f75-9753-304ee68eb103' and logo_url like '%-mala.%';

-- BALINARSKI KLUB DOMŽALE
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/cbf184df-e60f-4ae0-816d-0ce3d1b6b0b5-1787608519486.png'
  where id = 'cbf184df-e60f-4ae0-816d-0ce3d1b6b0b5' and logo_url like '%-mala.%';

-- BALINARSKI KLUB DUPLICA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/57663647-ff21-4174-bb10-9a2071ef934f-1787608715414.png'
  where id = '57663647-ff21-4174-bb10-9a2071ef934f' and logo_url like '%-mala.%';

-- BALINARSKI KLUB KANAL
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/21bf6b7d-9972-46fa-ad55-4d1e7f6fd6f2-1787758529198.png'
  where id = '21bf6b7d-9972-46fa-ad55-4d1e7f6fd6f2' and logo_url like '%-mala.%';

-- BALINARSKI KLUB LOŠKA DOLINA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/48c126b6-14d4-4ce1-a519-010019faa3de-1788035940278.png'
  where id = '48c126b6-14d4-4ce1-a519-010019faa3de' and logo_url like '%-mala.%';

-- BALINARSKI ŠPORTNI KLUB ''SOČA'' TOLMIN
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/d1969aac-14f4-49cc-bdf8-99ec640c50a5-1786288678281.png'
  where id = 'd1969aac-14f4-49cc-bdf8-99ec640c50a5' and logo_url like '%-mala.%';

-- BALINARSKI ŠPORTNI KLUB DOBROVA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/38e208a0-be55-495f-aced-1e138262a9fd-1787758919590.png'
  where id = '38e208a0-be55-495f-aced-1e138262a9fd' and logo_url like '%-mala.%';

-- BALINARSKI ŠPORTNI KLUB MEDVODE
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/eca589cc-bec5-4458-9f55-b7e00521c1ca-1788034817079.png'
  where id = 'eca589cc-bec5-4458-9f55-b7e00521c1ca' and logo_url like '%-mala.%';

-- BALINARSKI ŠPORTNI KLUB MODRI VAL
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/1653dfaf-6c32-4372-be21-55bd0a13b0d5-1789144967335.png'
  where id = '1653dfaf-6c32-4372-be21-55bd0a13b0d5' and logo_url like '%-mala.%';

-- BALINARSKI ŠPORTNI KLUB MRAVLJICA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/231c6d59-c344-4be0-8e7a-0cb4a2b9745f-1787609891029.png'
  where id = '231c6d59-c344-4be0-8e7a-0cb4a2b9745f' and logo_url like '%-mala.%';

-- BALINARSKI ŠPORTNI KLUB RADNA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/8a492fda-1939-4386-b4d8-9c5119dedf2e-1788035075760.png'
  where id = '8a492fda-1939-4386-b4d8-9c5119dedf2e' and logo_url like '%-mala.%';

-- BALINARSKI ŠPORTNI KLUB TIVOLI
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/9704dcce-a380-4a97-b0d1-eace49aa8408-1788030822781.png'
  where id = '9704dcce-a380-4a97-b0d1-eace49aa8408' and logo_url like '%-mala.%';

-- BALINARSKI ŠPORTNI KLUB VRBA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/230e8a1d-dec3-4ece-bcc6-c5fbcb8ba62b-1788032399716.png'
  where id = '230e8a1d-dec3-4ece-bcc6-c5fbcb8ba62b' and logo_url like '%-mala.%';

-- BALINARSKO DRUŠTVO ANGEL BESEDNJAK MARIBOR
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/bf4c55fd-4321-4532-820d-cb4fdaabbc8d-1786289684958.png'
  where id = 'bf4c55fd-4321-4532-820d-cb4fdaabbc8d' and logo_url like '%-mala.%';

-- BALINARSKO DRUŠTVO GROBELNO
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/0a38ddd3-2d6f-46e8-b225-5cd3297087f9-1786289812901.png'
  where id = '0a38ddd3-2d6f-46e8-b225-5cd3297087f9' and logo_url like '%-mala.%';

-- BALINARSKO DRUŠTVO JAGODJE DOBRAVA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/9f924f1d-9afc-48ab-9325-ba55d5aa70a4-1787607114699.png'
  where id = '9f924f1d-9afc-48ab-9325-ba55d5aa70a4' and logo_url like '%-mala.%';

-- BALINARSKO DRUŠTVO OLJKA ŠKOFIJE
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/a560e3e9-d111-4dfc-a092-6136918569a4-1787607807865.png'
  where id = 'a560e3e9-d111-4dfc-a092-6136918569a4' and logo_url like '%-mala.%';

-- BALINARSKO ŠPORTNI KLUB ZALOG
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/afe2fd28-e0af-46fa-a480-7cf608ac889f-1788034909922.png'
  where id = 'afe2fd28-e0af-46fa-a480-7cf608ac889f' and logo_url like '%-mala.%';

-- BALINARSKO ŠPORTNO DRUŠTVO FUŽINE
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/f50e4c9c-0401-408d-bbe5-8373e282a1b5-1787608949695.png'
  where id = 'f50e4c9c-0401-408d-bbe5-8373e282a1b5' and logo_url like '%-mala.%';

-- BALINARSKO ŠPORTNO DRUŠTVO HERMES ILIRIJA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/a92c31ea-7bfc-4783-b0b8-65de8a289257-1788032760351.png'
  where id = 'a92c31ea-7bfc-4783-b0b8-65de8a289257' and logo_url like '%-mala.%';

-- BALINARSKO ŠPORTNO DRUŠTVO TIČNICA RAKEK
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/d41c2d5d-d3ee-498e-aacc-ea7e9e38c8b9-1788087404163.png'
  where id = 'd41c2d5d-d3ee-498e-aacc-ea7e9e38c8b9' and logo_url like '%-mala.%';

-- BALINARSKO ŠPORTNO DRUŠTVO ŽIRI
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/5dc9802a-214d-4912-acf8-3bfe00d9fea2-1788072966124.png'
  where id = '5dc9802a-214d-4912-acf8-3bfe00d9fea2' and logo_url like '%-mala.%';

-- BRUSTEAM IDRIJA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/dfa4574b-6d9b-4fa9-9c4e-57e124fff61d-1789203812815.jpg'
  where id = 'dfa4574b-6d9b-4fa9-9c4e-57e124fff61d' and logo_url like '%-mala.%';

-- Balinarski klub 4.JULIJ KOPER
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/4583f33a-bb8e-4163-b805-1f61feb56df3-1789144951354.png'
  where id = '4583f33a-bb8e-4163-b805-1f61feb56df3' and logo_url like '%-mala.%';

-- Balinarski Športni klub POLJE
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/84cefc59-657b-4063-9c02-238d50099f36-1787529489192.png'
  where id = '84cefc59-657b-4063-9c02-238d50099f36' and logo_url like '%-mala.%';

-- DRAGOMER
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/50a54a8c-23cf-48a2-85bf-52062bb43554-1788086896254.png'
  where id = '50a54a8c-23cf-48a2-85bf-52062bb43554' and logo_url like '%-mala.%';

-- DU ŠEMPETER
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/2b2319c8-3c8f-4d74-b375-94fbf6f10e22-1786308638429.png'
  where id = '2b2319c8-3c8f-4d74-b375-94fbf6f10e22' and logo_url like '%-mala.%';

-- GORICA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/4571487e-a4a1-49e7-8994-e886b0d1ae97-1786308399014.png'
  where id = '4571487e-a4a1-49e7-8994-e886b0d1ae97' and logo_url like '%-mala.%';

-- HUBELJ
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/7123a944-5232-4c57-8edc-dfcc7963a458-1786309662789.png'
  where id = '7123a944-5232-4c57-8edc-dfcc7963a458' and logo_url like '%-mala.%';

-- JESENICE
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/a7345687-fbdb-4598-b6a2-2fc291e9325f-1786310805457.png'
  where id = 'a7345687-fbdb-4598-b6a2-2fc291e9325f' and logo_url like '%-mala.%';

-- KATARINA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/fca77c98-1c9a-433d-a7c8-486721ea69b4-1786309844204.png'
  where id = 'fca77c98-1c9a-433d-a7c8-486721ea69b4' and logo_url like '%-mala.%';

-- KULTURNO ŠPORTNO DRUŠTVO PADNA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/d74b2466-6c40-4fa4-a802-71c785f93174-1787758503534.png'
  where id = 'd74b2466-6c40-4fa4-a802-71c785f93174' and logo_url like '%-mala.%';

-- Kolektor Idrija
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/75e74907-05f8-4b12-9ecc-9f47cda86e78-1789203828981.jpg'
  where id = '75e74907-05f8-4b12-9ecc-9f47cda86e78' and logo_url like '%-mala.%';

-- Košana
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/e71902db-0070-4306-956a-fc202a318ee4-1786309940651.png'
  where id = 'e71902db-0070-4306-956a-fc202a318ee4' and logo_url like '%-mala.%';

-- OREHOVLJE
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/f7995551-9ea5-4472-819e-01beb03c4a88-1786311236563.png'
  where id = 'f7995551-9ea5-4472-819e-01beb03c4a88' and logo_url like '%-mala.%';

-- RENČE
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/802aa4b4-f48b-492b-adea-de48c26c02a9-1787529262735.png'
  where id = '802aa4b4-f48b-492b-adea-de48c26c02a9' and logo_url like '%-mala.%';

-- ROGAŠKA CRYSTAL
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/a991c20e-401c-4a25-8a6d-76ef0b947a63-1787529112398.png'
  where id = 'a991c20e-401c-4a25-8a6d-76ef0b947a63' and logo_url like '%-mala.%';

-- ROMBON
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/44cde445-cb23-45db-a710-3fb0cc52b048-1787528736878.png'
  where id = '44cde445-cb23-45db-a710-3fb0cc52b048' and logo_url like '%-mala.%';

-- SAVA KRANJ
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/006fbba9-3769-42da-a275-ef023c10d026-1788210027022.jpeg'
  where id = '006fbba9-3769-42da-a275-ef023c10d026' and logo_url like '%-mala.%';

-- SINJA GORICA
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/67d1377d-b6cf-42ad-a7eb-0f2e1ceee96a-1787528240484.png'
  where id = '67d1377d-b6cf-42ad-a7eb-0f2e1ceee96a' and logo_url like '%-mala.%';

-- SODČEK
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/ac88e5f5-a413-4db1-9459-c374d2dc83c5-1786288225964.png'
  where id = 'ac88e5f5-a413-4db1-9459-c374d2dc83c5' and logo_url like '%-mala.%';

-- TABOR IHAN
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/e8d02998-9265-412d-ad92-9b52ead893b8-1786287877991.png'
  where id = 'e8d02998-9265-412d-ad92-9b52ead893b8' and logo_url like '%-mala.%';

-- TRTA SVETI ANTON
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/93e388da-436c-4578-af1e-ef5c722d6345-1786286982160.png'
  where id = '93e388da-436c-4578-af1e-ef5c722d6345' and logo_url like '%-mala.%';

-- ŠPADNI FANTJE
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/f1c868ea-45da-409c-9bf9-b916112465f7-1786282629045.png'
  where id = 'f1c868ea-45da-409c-9bf9-b916112465f7' and logo_url like '%-mala.%';

-- ŠPORTNO DRUŠTVO 2.OKTOBER POBEGI-CEZARJI
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/new-1788194418202.png'
  where id = '7456d20a-f955-4786-b477-57e3f8b5b51b' and logo_url like '%-mala.%';

-- ŠPORTNO DRUŠTVO JEJŽ
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/2f7e473e-7e18-44ae-94c5-466658f442cf-1786284507318.png'
  where id = '2f7e473e-7e18-44ae-94c5-466658f442cf' and logo_url like '%-mala.%';

-- ŠPORTNO DRUŠTVO STRMEC
update public.clubs set logo_url = 'https://jzpzigjljwufdnqcjtjb.supabase.co/storage/v1/object/public/media/clubs/logos/e9cfd87a-f344-45fa-86d5-9e4f03bea86f-1788032343276.png'
  where id = 'e9cfd87a-f344-45fa-86d5-9e4f03bea86f' and logo_url like '%-mala.%';
