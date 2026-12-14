# Darbo grafikų sistema

Sistema skirta įmonių parduotuvių darbuotojų mėnesio darbo grafikams
generuoti. Grafikas sudaromas pagal parduotuvės darbo laiką,
darbuotojų poreikį, darbuotojų prieinamumą ir etatus.

Sistema aptarnauja kelias įmones. Prisijungę naudotojai gali pasiekti
tik pagal jų rolę, įmonę ir parduotuvę leidžiamus duomenis.

## Technologijos

- Node.js 24.
- Express 5.
- MariaDB 11.4.
- HTML, CSS ir JavaScript.
- JWT prisijungimo žetonai.
- bcryptjs slaptažodžių maišai.
- Docker ir Docker Compose.
- Node.js integruotas testavimo įrankis `node:test`.

## Naudotojų rolės

| Rolė | Galimybės |
|---|---|
| Įmonė (`COMPANY`) | Kurti parduotuves, vadovų ir pavaduotojų paskyras, priskirti jiems parduotuvę ir keisti jų etatą. |
| Vadovas (`MANAGER`) | Valdyti savo parduotuvės darbuotojus, keisti jų etatus, nustatyti parduotuvės darbo laiką, peržiūrėti prieinamumą, generuoti ir paskelbti grafiką. |
| Pavaduotojas (`DEPUTY_MANAGER`) | Naudotis tomis pačiomis parduotuvės valdymo funkcijomis kaip vadovas. |
| Darbuotojas (`EMPLOYEE`) | Nurodyti savo prieinamumą ir laisvas dienas, peržiūrėti savo pamainas paskelbtame grafike. |

Vadovas ir pavaduotojas taip pat turi darbo profilį, gali nustatyti
savo prieinamumą ir būti įtraukti į grafiką.

## Paleidimas su Docker

### Reikalingos priemonės

- Docker Desktop su veikiančiu Docker Engine.
- Docker Compose.
- Windows sistemoje – Docker Desktop darbui paruoštas WSL 2.
- Laisvas kompiuterio prievadas `3000`.

Paleidžiant per Docker nereikia atskirai paleisti XAMPP, MySQL
ar vietinio Node.js serverio.

Visas komandas vykdykite projekto aplanke, kuriame yra
`compose.yaml` ir `Dockerfile`.

### Pradinis paruošimas

1. Paleiskite Docker Desktop.
2. Patikrinkite, kad projekte yra `docker/init.sql`.
3. Projekto šakniniame aplanke sukurkite `.env` failą:

```env
MYSQL_DATABASE=work_schedule_v3
MYSQL_USER=schedule_app
MYSQL_PASSWORD=PAKEISK_SAVO_DB_SLAPTAZODZIU
JWT_SECRET=PAKEISK_ILGU_ATSITIKTINIU_RAKTU
```

`MYSQL_PASSWORD` yra techninio DB naudotojo slaptažodis.
Tai nėra svetainės paskyros slaptažodis.

`JWT_SECRET` naudojamas prisijungimo žetonams pasirašyti ir tikrinti.
Naudokite ilgą atsitiktinę reikšmę. Jos negalima viešinti ar įkelti
į GitHub kartu su `.env`.

Atsitiktinį raktą galima sugeneruoti per Docker:

```powershell
docker run --rm node:24-bookworm-slim node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Gautą reikšmę įrašykite į `.env` prie `JWT_SECRET=`.

Pateiktas DB inicializavimo failas skirtas `work_schedule_v3`.
Keičiant DB pavadinimą reikia suderinti ir inicializavimo SQL.

### Paleidimas viena komanda

```powershell
docker compose up --build -d
```

Paleidžiami du servisai:

- `db` – MariaDB duomenų bazė;
- `app` – Node.js ir Express programa.

Programos servisas paleidžiamas, kai DB sveikatos patikra sėkminga.

Prisijungimo puslapis:

http://localhost:3000/login.html

Įmonės registracijos puslapis:

http://localhost:3000/registration.html

### Konteinerių būsena ir žurnalai

```powershell
docker compose ps
```

```powershell
docker compose logs app
```

```powershell
docker compose logs db
```

### Pakeitimų pritaikymas

Pakeitus programos kodą arba testus:

```powershell
docker compose up --build -d
```

Programos failai kopijuojami į konteinerio atvaizdą, todėl pakeitus
vietinius failus reikia atvaizdą perkurti.

### Sustabdymas

```powershell
docker compose down
```

DB duomenys išlieka Docker tome `db_data`.

Komanda `docker compose down -v` pašalintų ir DB tomą, todėl jos
nenaudokite, jei norite išsaugoti duomenis.

## Duomenų bazės paruošimas

Failas `docker/init.sql` prijungiamas prie DB konteinerio katalogo
`/docker-entrypoint-initdb.d`.

SQL inicializavimas vykdomas pirmą kartą kuriant naują, tuščią
DB duomenų katalogą. Vien pakeitus `init.sql`, jau esamos DB
duomenys automatiškai neatnaujinami.

Docker DB yra atskira nuo anksčiau per XAMPP naudotos DB.
Jų duomenys automatiškai nesinchronizuoja.

Pagrindinės lentelės:

| Lentelė | Paskirtis |
|---|---|
| `companies` | Įmonės. |
| `stores` | Įmonių parduotuvės ir jų darbo laikas. |
| `users` | Prisijungimo paskyros, rolės ir priskyrimai. |
| `employees` | Darbo profiliai ir etatai. |
| `availability` | Prieinamumas ir laisvos dienos. |
| `schedules` | Grafikų versijos ir paskelbimo būsena. |
| `staffing_requirements` | Grafiko darbuotojų poreikio intervalai. |
| `shifts` | Pamainos, darbo valandos ir pertraukos. |

Lentelė `store_working_hours` yra likusi iš ankstesnio varianto.
Dabartinis bendras parduotuvės darbo laikas saugomas `stores`.

## Konfigūracija

`compose.yaml` perduoda programai aplinkos kintamuosius:

| Kintamasis | Paskirtis |
|---|---|
| `DB_HOST` | DB serviso adresas Docker tinkle – `db`. |
| `DB_PORT` | DB prievadas – `3306`. |
| `DB_NAME` | Naudojamos DB pavadinimas. |
| `DB_USER` | Programos DB naudotojas. |
| `DB_PASSWORD` | Programos DB naudotojo slaptažodis. |
| `JWT_SECRET` | JWT pasirašymo ir tikrinimo raktas. |

DB prisijungimo kintamuosius naudoja `src/database.js`.
JWT raktą naudoja `src/login.js` ir `src/authentication.js`.

## Pagrindinis naudojimo scenarijus

1. Užregistruojama įmonė.
2. Prisijungiama įmonės paskyra.
3. Sukuriama parduotuvė.
4. Sukuriamas vadovas arba pavaduotojas ir priskiriamas parduotuvei.
5. Prisijungiama vadovo arba pavaduotojo paskyra.
6. Nustatomas parduotuvės darbo laikas.
7. Sukuriamos darbuotojų paskyros ir pasirenkami jų etatai.
8. Darbuotojai suveda savo prieinamumo apribojimus ir laisvas dienas.
9. Vadovas ir pavaduotojas nustato savo fiksuotą mėnesio I–V laiką.
10. Vadovas įveda darbuotojų poreikio intervalus ir generuoja grafiką.
11. Peržiūrimos pamainos, pertraukos, trūkumai ir valandų suvestinė.
12. Grafikas paskelbiamas.
13. Darbuotojas prisijungęs peržiūri savo paskelbtas pamainas.

## Grafiko taisyklės

- Parduotuvės darbo pradžia ir pabaiga yra bendros visoms dienoms.
- Poreikio intervalai turi padengti visą parduotuvės darbo laiką,
  nesidubliuoti ir neturėti tarpų.
- Intervale galima nurodyti ir nulinį darbuotojų poreikį.
- Vienam darbuotojui skiriama ne daugiau kaip viena pamaina per dieną.
- Paprastų darbuotojų pamainos parenkamos pagal prieinamumą,
  laisvas dienas ir mėnesio normos likutį.
- Jei paprastam darbuotojui nėra nurodytas laiko apribojimas,
  laikoma, kad jis prieinamas parduotuvės darbo laiku.
- Mėnesio norma skaičiuojama pagal I–V dienų skaičių,
  8 valandas ir etatą.
- Dabartiniame variante šventinės dienos ir prieššventinis trumpinimas
  atskirai nevertinami.
- Vadovų ir pavaduotojų fiksuotos pamainos įtraukiamos I–V,
  kai yra jų tos dienos prieinamumo įrašas.
- Ilgesnei nei 4 valandų pamainai skiriama 1 valandos
  neapmokama pertrauka.
- Planuojant pertraukas skaičiuojami ir vadovai bei pavaduotojai.
- Paprastiems darbuotojams tikrinamas penkių iš eilės dirbtų dienų
  tęstinumas, įskaitant ankstesnio mėnesio paskelbtas pamainas.
- Nepadengtas darbuotojų poreikis rodomas grafike.
- Generavimas sukuria juodraštį. Darbuotojai mato tik paskelbtą grafiką.
- Jei iki paskelbimo pasikeičia generavimo pradiniai duomenys,
  prašoma sugeneruoti grafiką iš naujo.

Mėnesio I–V laiko nustatymas vadovui ar pavaduotojui perrašo jo
ankstesnius tų dienų laikus ir laisvų dienų žymas. Individualias
išimtis reikia įvesti po bendro mėnesio nustatymo.

Generatorius naudoja euristinį pamainų parinkimą ir ribotą
pertraukų paiešką. Jis negarantuoja geriausio įmanomo išdėstymo
visiems duomenų rinkiniams.

Savaitinis valandų limitas ir minimalaus poilsio valandomis patikra
dabartiniame variante neįgyvendinti.

## Kodo struktūra ir projektavimo sprendimas

Programoje atskirtas naršyklės kodas, API užklausų apdorojimas,
duomenų paruošimas, grafiko algoritmas ir saugojimas.

| Failas | Atsakomybė |
|---|---|
| `public/managerSchedule.js` | Generavimo formos duomenys, API užklausos ir grafiko rodymas. |
| `src/schedule.js` | Grafiko API, prieigos patikra, transakcijos ir paskelbimas. |
| `src/storeAccess.js` | Vadovo ar pavaduotojo parduotuvės prieigos patikra. |
| `src/scheduleData.js` | Duomenų gavimas, paruošimas ir valandų suvestinė. |
| `src/scheduleGenerator.js` | Pamainų parinkimas. |
| `src/breakPlanner.js` | Pertraukų parinkimas ir trūkumo apskaičiavimas. |
| `src/scheduleIntervals.js` | Poreikio intervalų validacija. |
| `src/workCalendar.js` | Darbo dienų ir mėnesio normos skaičiavimas. |
| `src/scheduleStorage.js` | Grafiko išsaugojimas ir perskaitymas. |
| `src/authentication.js` | JWT ir aktyvios paskyros tikrinimas. |

### Vieno veiksmo kelias

Vadovas pasirenka mėnesį bei poreikio intervalus ir spaudžia
„Generuoti grafiką“.

1. `public/managerSchedule.js` siunčia `POST /api/schedule/generate`.
2. `checkLogin` patikrina JWT ir suranda aktyvią paskyrą.
3. `requireManagerStore` nustato leidžiamą parduotuvę.
4. `readScheduleRows` ir `readPreviousShifts` gauna jos duomenis.
5. `buildSchedule` paruošia mėnesio dienas ir iškviečia generatorių.
6. `generateSchedule` parenka pamainas ir naudoja `planBreaks`.
7. `saveDraft` išsaugo juodraštį, poreikius ir pamainas.
8. Serveris grąžina išsaugotą grafiką naršyklei.

Toks atskyrimas leidžia keisti skaičiavimo taisykles neperrašant
HTTP užklausų ir HTML rodymo.

Pavyzdžiui, keičiant darbo dienų įtaką mėnesio normai, pakeitimas
būtų atliekamas `workCalendar.js`, o rezultatas tikrinamas normų
testu. Keičiant pertraukų parinkimą, pagrindinė pakeitimo vieta
būtų `breakPlanner.js`.

## Prisijungimas ir duomenų atskyrimas

Slaptažodžiai DB saugomi kaip bcrypt maišos.

Sėkmingai prisijungus serveris išduoda 2 valandas galiojantį JWT.
Žetone naudotojo ID saugomas kaip `sub`.

Naršyklė saugo JWT `sessionStorage` ir siunčia jį apsaugotose
užklausose:

```http
Authorization: Bearer <JWT>
```

`src/authentication.js` kiekvienoje apsaugotoje užklausoje:

1. Patikrina žetono parašą ir galiojimą.
2. Pagal `sub` suranda aktyvią paskyrą DB.
3. Įrašo jos duomenis į `req.user`.

API papildomai tikrina rolę, įmonę ir parduotuvę.
SQL užklausos ribojamos pagal `company_id` ir, kur reikalinga,
`store_id`.

Vien pakeitus darbuotojo, vadovo ar grafiko ID užklausoje,
svetimos įmonės duomenų keisti neleidžiama.

### Užklausos nepriklausomumas nuo serverio sesijos

Pavyzdys – `GET /api/employees`.

Užklausoje pateikiamas JWT. Serveris jį patikrina, iš DB gauna
naudotojo paskyrą ir parduotuvę, tada perskaito leidžiamus darbuotojus.

Serveriui nereikia laikyti ankstesnės prisijungimo užklausos
naudotojo sesijos savo proceso atmintyje. Naudotojo tapatybė
patvirtinama kiekvieną kartą, o ilgalaikiai duomenys saugomi DB.

## Testavimas

Testus vykdykite, kai konteineriai ir programa jau veikia.

Pakeitus testų failus pirmiausia atnaujinkite programos atvaizdą:

```powershell
docker compose up --build -d
```

Visi testai:

```powershell
docker compose exec -T app node --test
```

Tik generatoriaus ir pertraukų testai:

```powershell
docker compose exec -T app node --test tests/scheduleGenerator.test.js
```

Tik API ir klientų izoliavimo testai:

```powershell
docker compose exec -T app node --test tests/tenantIsolation.test.js
```

### Pagrindinis kokybės atributas – patikimumas

Bandymai vykdomi su nustatytais testiniais duomenimis.
Jie tikrina rezultatų teisingumą, o ne vykdymo greitį.

| Scenarijus | Sėkmės kriterijus |
|---|---|
| Įprastas poreikis | Du darbuotojai padengia dviejų žmonių keturių valandų poreikį. |
| Mėnesio normos riba | Darbuotojas pasiekia 84 valandų normą jos neviršydamas; pertrauka neįskaičiuojama į darbo valandas. |
| Nepadengiamas poreikis | Kai reikia trijų žmonių ir yra du, tiksliai parodomas vieno žmogaus trūkumas. |
| Prieinamumas | Laisvą dieną pamaina neskiriama, kito darbuotojo pamaina telpa į jo nurodytą laiką. |
| Pertraukos riba | 4 valandų pamainai pertrauka neskiriama, ilgesnei – skiriama 60 minučių. |
| Pertraukų suderinimas | Konkrečiame trijų žmonių scenarijuje pertraukos paskiriamos išlaikant dviejų žmonių padengimą. |
| Mėnesių sandūra | Po penkių ankstesnio mėnesio darbo dienų naujo mėnesio pirmą dieną darbuotojui pamaina neskiriama. |
| Normos ir fiksuotos pamainos | Etato norma apskaičiuojama teisingai, vadovo savaitgalio įrašas nesukuria fiksuotos pamainos. |

Generatoriaus testuose kiekvieną poreikio minutę nepriklausomai
perskaičiuojamas dirbančių žmonių skaičius, atimamos pertraukos ir
rezultatas palyginamas su generatoriaus nurodytu trūkumu.

Testų sėkmė pagrindžia tikrinamus scenarijus, tačiau neįrodo,
kad euristinis generatorius visada randa optimalų grafiką.

### API ir SaaS bandymai

`tenantIsolation.test.js` kreipiasi į tikrą veikiančią API.

Pradiniai testiniai įrašai sukuriami per DB. Prisijungimas ir
tikrinami naudotojų veiksmai vykdomi HTTP užklausomis.

Tikrinama:

- užklausų be JWT ir su pakeistu JWT atmetimas;
- neteisingo slaptažodžio atmetimas;
- skirtingų rolių leidžiami ir draudžiami veiksmai;
- savo parduotuvės darbuotojų sąrašo gavimas;
- svetimo darbuotojo etato keitimo atmetimas;
- svetimo vadovo perkėlimo atmetimas;
- vienos įmonės parduotuvės darbo laiko pakeitimo poveikis tik jos grafikui;
- juodraščio nematomumas darbuotojui;
- svetimo grafiko paskelbimo atmetimas;
- savo paskelbto grafiko pamainų gavimas;
- pasenusio juodraščio paskelbimo atmetimas.

Testas sukuria atskiras `TEST_` įmones ir paskyras.
Pabaigoje pašalina tik savo sukurtų įmonių įrašus.

Priverstinai nutraukus testų procesą, testinių įrašų gali likti.
Esamos naudotojų paskyros testams nenaudojamos.

### Faktinių rezultatų išsaugojimas

Windows PowerShell terminale:

```powershell
docker compose exec -T app node --test 2>&1 | Tee-Object -FilePath testu-rezultatai.txt
```

Rezultatai parodomi terminale ir išsaugomi projekto šakniniame
faile `testu-rezultatai.txt`.

Laukiamas rezultatas – visi patikrinimai praėję, `fail 0`.
Faktinis rezultatas vertinamas pagal išsaugotą išvestį.

Jei bandymas nepraeina, reikia pateikti jo klaidą ir paaiškinti,
kurio sėkmės kriterijaus nepavyko pasiekti. Vien testų kodo
buvimas nelaikomas sėkmingo bandymo įrodymu.

## III etapo demonstravimo eiga

1. Paleisti sistemą komanda `docker compose up --build -d`.
2. Parodyti konteinerių būseną ir aplinkos kintamųjų perdavimą
   `compose.yaml` faile.
3. Prisijungti įmonės, vadovo ir darbuotojo paskyromis.
4. Parodyti skirtingoms rolėms prieinamus veiksmus.
5. Sugeneruoti, paskelbti grafiką ir darbuotojui parodyti jo pamainas.
6. Kode atsekti generavimo užklausą nuo naršyklės iki DB rezultato.
7. Paleisti API testus su pakeistais svetimais identifikatoriais.
8. Parodyti testą, kuriame vienos įmonės nustatymo pakeitimas
   nepakeičia kitos įmonės rezultato.
9. Paleisti patikimumo testus ir palyginti išvestį su sėkmės kriterijais.
10. Parodyti architektūros dokumentą ir paaiškinti pokyčius nuo I etapo.

## Dokumentacija ir rezultatų vieta

- Architektūros dokumentui numatyta vieta: `architektura.pdf`.
- Faktiniai testų rezultatai: `testu-rezultatai.txt`.
- Generatorius ir pertraukų testai: `tests/scheduleGenerator.test.js`.
- API ir izoliavimo testai: `tests/tenantIsolation.test.js`.

Prieš pateikiant darbą reikia įkelti parengtą architektūros
dokumentą ir faktinę testų išvestį.

Architektūros dokumente turi būti:

- galutinė komponentų schema ir jų atsakomybės;
- konkretaus naudotojo veiksmo duomenų kelias, susietas su failais;
- pakeitimai nuo I etapo, jų priežastys ir pasekmės;
- kokybės atributo bandymo sąlygos, tikslas ir faktinis rezultatas;
- AI naudojimo aprašymas: kas panaudota, pakeista arba atmesta
  ir kaip patikrintas rezultatas.

## AI naudojimas

Kuriant ir tvarkant kodą bei rengiant testus buvo naudojamas ChatGPT.
Pati sistema grafiko generavimui AI modelio nekviečia –
naudojamas JavaScript algoritmas.

Konkretūs panaudoti, pakeisti ir atmesti pasiūlymai bei jų patikra
aprašomi architektūros dokumente.

## Pateikimas

Į tą pačią kursinio darbo GitHub repozitoriją pateikiami:

- galutinis `src` ir `public` kodas;
- `tests`;
- `package.json` ir `package-lock.json`;
- `Dockerfile`, `compose.yaml` ir `.dockerignore`;
- DB inicializavimo SQL;
- `README.md`;
- architektūros dokumentas;
- faktiniai testų rezultatai.

Tikras `.env` failas su slaptais raktais ir `node_modules`
į repozitoriją neįkeliami.