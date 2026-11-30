# Naald
Nederlandstalige muziekkaartscanner voor iPhone en Android. Open de site in Safari of Chrome, log in met Spotify Premium, tik op **Scan een kaart** en geef cameratoegang. Houd een Hitster-kaart of een Canva-QR met een Spotify-nummerlink voor de lens. De camera sluit na elke scan en het nummer start vanzelf. Tik zo nodig op **Afspelen**. Met **Onthul nummer** zie je titel, artiest en het jaar volgens Spotify (bij heruitgaven kan dat later zijn dan het jaar op de kaart).

## Jullie Canva-kaarten
Gebruik in Spotify **Delen → Link kopiëren** op het nummer. Een gewone QR met een adres als `https://open.spotify.com/track/…?si=…` of `spotify:track:…` werkt direct. Een verkorte spotify.link opent extern. Een afspeellijst verwijst naar meerdere nummers en wordt geweigerd.

## GitHub Pages
Plaats de uitgepakte bestanden in de hoofdmap van een GitHub-repository. Kies onder **Settings → Pages → Deploy from a branch** de branch **main** en **/(root)**. Open de HTTPS-link die Pages toont op je telefoon. Er zijn geen buildstap, API-sleutels of server nodig.

Lokaal testen op dezelfde computer: start `python -m http.server 8080` in de projectmap en open http://localhost:8080. Voor cameratoegang vanaf een telefoon gebruik je de HTTPS-site.

## Catalogus
De meegeleverde index komt uit Jumbo's publieke gameset_database.json. Bij een code met editie-ID zoekt de app de exacte combinatie van editie en kaartnummer. Oude regionale links zoals /nl/00001 gebruiken de oorspronkelijke editie. Bij een onbekende regio zonder editie-ID kun je de doos kiezen. Vernieuw de index met `python tools/catalog.py`, test met `node tools/test.mjs` en `node tools/test-playback.mjs` en commit catalog.json.

Bron: https://hitster.jumboplay.com/hitster-assets/gameset_database.json

## Afspelen
De scanner is zelf een Spotify-apparaat (**Hier in de scanner**, via de Web Playback SDK). Je hoeft dus niet eerst iets in de Spotify-app af te spelen. Bij **Automatisch kiezen** gebruikt de scanner het actieve apparaat, daarna het laatst gebruikte en daarna zichzelf. Een eigen keuze (bijvoorbeeld een speaker) wordt onthouden.

- Na deze update moet je één keer **uitloggen en opnieuw inloggen**, omdat er extra Spotify-rechten nodig zijn.
- Hiervoor is volledig Spotify Premium nodig; abonnementen die alleen op mobiel werken zijn uitgesloten.
- Een browser (vooral op iPhone) kan het geluid tegenhouden. Tik dan op **Afspelen**.
- De scanner houdt het scherm aan zolang hij zelf afspeelt, als de browser dat ondersteunt.
- Lukt het niet, tik dan op **Open Spotify** en ga terug: de kaart start vanzelf zodra het apparaat gevonden wordt.

De webapp gebruikt Authorization Code met PKCE en de publieke client-ID van blindscanner. Registreer de exacte redirect-URI https://ewaldfire.github.io/blindscanner/ in het Spotify Developer Dashboard van die app. De hoofdpagina stuurt Naald-aanmeldingen terug naar de scanner. Sta bij development mode de gebruikte accounts toe via User Management; de eigenaar van de app heeft Premium nodig. Tokens blijven in de browsersessie en worden bij uitloggen verwijderd. Camerabeelden worden lokaal verwerkt met jsQR.
