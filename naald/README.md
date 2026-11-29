# Naald
Nederlandstalige muziekkaartscanner voor iPhone en Android. Open de site in Safari of Chrome, log in met Spotify Premium, tik op **Scan een kaart** en geef cameratoegang. Houd een Hitster-kaart of een Canva-QR met een Spotify-nummerlink voor de lens. De camera sluit na elke scan. De speler probeert direct te starten. Tik zo nodig op **Afspelen**. Met **Onthul nummer** zie je titel en artiest.

## Jullie Canva-kaarten
Gebruik in Spotify **Delen → Link kopiëren** op het nummer. Een gewone QR met een adres als `https://open.spotify.com/track/…?si=…` werkt direct. Een verkorte spotify.link opent extern. Een afspeellijst verwijst naar meerdere nummers en wordt geweigerd.

## GitHub Pages
Plaats de uitgepakte bestanden in de hoofdmap van een GitHub-repository. Kies onder **Settings → Pages → Deploy from a branch** de branch **main** en **/(root)**. Open de HTTPS-link die Pages toont op je telefoon. Er zijn geen buildstap, API-sleutels of server nodig.

Lokaal testen op dezelfde computer: start `python -m http.server 8080` in de projectmap en open http://localhost:8080. Voor cameratoegang vanaf een telefoon gebruik je de HTTPS-site.

## Catalogus
De meegeleverde index komt uit Jumbo's publieke gameset_database.json. Bij een code met editie-ID zoekt de app de exacte combinatie van editie en kaartnummer. Oude regionale links zoals /nl/00001 gebruiken de oorspronkelijke editie. Bij een onbekende regio zonder editie-ID kun je de doos kiezen. Vernieuw de index met `python tools/catalog.py`, test met `node tools/test.mjs` en commit catalog.json.

Bron: https://hitster.jumboplay.com/hitster-assets/gameset_database.json

## Afspelen via Spotify Connect
Log in met Spotify Premium. De scanner stuurt het gescande nummer met beginpositie 0 naar het actieve Spotify-apparaat. Als er geen apparaat actief is, speel dan kort iets in Spotify, ga terug naar de scanner en tik op Afspelen. Hervatten na een pauze gaat verder op dezelfde positie.

De webapp gebruikt Authorization Code met PKCE en de publieke client-ID van blindscanner. Registreer de exacte redirect-URI https://ewaldfire.github.io/blindscanner/ in het Spotify Developer Dashboard van die app. De hoofdpagina stuurt Naald-aanmeldingen terug naar de scanner. Sta bij development mode de gebruikte accounts toe via User Management. Tokens blijven in de browsersessie en worden bij uitloggen verwijderd. Camerabeelden worden lokaal verwerkt met jsQR.
