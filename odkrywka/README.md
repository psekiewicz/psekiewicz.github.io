# Odkrywka: prototyp

Aplikacja do odkrywania muzyki, w której Ty prowadzisz. Zaczynasz od kilku artystów, których lubisz, a Odkrywka idzie po sieci podobnych wykonawców coraz dalej od nich. Od każdego nowego artysty puszcza jeden 30-sekundowy fragment utworu.

Po wdrożeniu na GitHub Pages: `https://psekiewicz.github.io/odkrywka/`

## Jak działa

- **Lubię** (→ lub przesunięcie w prawo): zapisuje utwór i kieruje odkrywanie w okolice tego artysty.
- **Dalej** (← lub przesunięcie w lewo): obniża wagę tej gałęzi.
- **Wgłąb** (↓): przestawia cały kierunek na sąsiadów tego artysty. Tak najszybciej schodzi się w głąb niszy.
- **Nie to** (B): blokuje artystę i mocno osłabia jego okolice.
- **Głębokość** (< 1 mln … < 1 tys. fanów): odfiltrowuje znanych wykonawców. Silnik przechodzi przez popularnych artystów jak przez „kamienie”, ale pokazuje tylko tych z limitu.
- Każda karta ma **drogę odkrycia** (np. Khruangbin → Tommy Guerrero → Menahan Street Band), żeby było widać, skąd się wziął utwór.
- Odkrywka pamięta usłyszanych artystów (w `localStorage`), więc nie wraca do nich w kolejnych sesjach. Historię można wyczyścić w ustawieniach.

## Skąd dane

Spotify od listopada 2024 nie udostępnia nowym aplikacjom rekomendacji, podobnych artystów, cech audio ani podglądów. Dlatego:

- **Deezer API** (publiczne, bez klucza) daje podobnych artystów, ich najpopularniejsze utwory, liczbę fanów, ISRC i 30-sekundowe podglądy. Deezer nie wysyła nagłówków CORS, więc zapytania idą przez JSONP.
- **Spotify Web API** służy tylko do zapisu polubionych jako prywatnej playlisty. Utwory są dopasowywane po kodzie ISRC (to samo nagranie), a gdy go brak, po tytule i wykonawcy.

## Podłączenie Spotify

1. Utwórz aplikację na <https://developer.spotify.com/dashboard> (Web API).
2. Redirect URI: `https://psekiewicz.github.io/odkrywka/` (lokalnie np. `http://127.0.0.1:8000/odkrywka/`).
3. W *User Management* dodaj swój e-mail ze Spotify (tryb developerski).
4. Wklej Client ID w ustawieniach Odkrywki (⚙). Logowanie to PKCE, bez serwera i bez sekretu.

Bez Spotify lista polubionych jest dostępna jako tekst do skopiowania (np. do TuneMyMusic czy Soundiiz) albo jako CSV.

## Uruchomienie lokalne

```bash
python3 -m http.server 8000
# http://127.0.0.1:8000/odkrywka/
```

## Pliki

- `index.html`: widoki (start, odkrywanie, polubione, ustawienia)
- `style.css`: wygląd
- `app.js`: klient Deezera (JSONP), silnik grafu z wagami, kolejka kart z wczytywaniem z wyprzedzeniem, eksport do Spotify

## Pomysły na dalej

- Last.fm (`artist.getSimilar`, tagi) jako drugie źródło podobieństwa. Wymaga klucza API.
- Mapa odkrytych artystów jako graf do przeglądania.
- Tryb „po tagu/gatunku” i „po dekadzie”.
- Synchronizacja polubionych między urządzeniami (np. Supabase).
