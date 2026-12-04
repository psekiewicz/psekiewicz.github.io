# Odkrywka: prototyp

Aplikacja do odkrywania muzyki z dwoma trybami:

- **Feed**: przewijany strumień 30-sekundowych fragmentów (jak feed krótkich wideo). Algorytm uczy się gustu z tego, jak słuchasz, i bierze pod uwagę ogólne cechy utworów, a nie tylko podobieństwo do artysty.
- **Kopanie**: ręczne schodzenie po sieci podobnych artystów, coraz dalej od tych, od których zaczynasz.

Po wdrożeniu na GitHub Pages: `https://psekiewicz.github.io/odkrywka/`

## Feed: jak działa algorytm

**Cechy utworu**, z których budowany jest profil gustu:

| Cecha | Przykłady | Skąd |
|---|---|---|
| klimat | shoegaze, jazz rap, polski rap | playlista, z której przyszedł utwór |
| rodzina klimatów | rock, elektronika, polska scena | stała mapa klimat → rodzina |
| popularność | hity / znane / nisza / podziemie | `rank` utworu w Deezerze |
| epoka | lata 90., 2010–19 | data wydania |
| tempo | wolne / średnie / szybkie | BPM (jeśli Deezer go zna) |
| energia | spokojne / energetyczne | poziom głośności nagrania (`gain`) |
| artysta | konkretny wykonawca | |

**Sygnały** (każdy przesuwa wagi wszystkich cech danego utworu):

| Zachowanie | Sygnał |
|---|---|
| przewinięcie w mniej niż 3 s | −1 |
| przewinięcie po 3–10 s | −0,3 |
| słuchanie 10–22 s | +0,3 |
| ponad 22 s / do końca | +0,6 / +0,8 |
| ♥ Lubię (lub dwuklik na okładce) | +2 |
| ⊘ Nie to | −1,5 i mocna kara dla artysty |
| otwarcie w Spotify | +1,2 |
| ⤓ Kop (przejście do Kopania od tego artysty) | +1 |

Wagi powoli zanikają (co 25 sygnałów ×0,97), więc feed nadąża za zmianą nastroju.

**Skąd kandydaci:** wybór klimatu łączy wagę z premią za niepewność (UCB), żeby sprawdzać też rzadziej słuchane klimaty. Dla wybranego klimatu brana jest losowa playlista użytkowników Deezera (najlepiej z tym klimatem w tytule) i kilka utworów z niej. Dochodzą do tego okolice polubionych artystów i eksperymenty, czyli klimaty spoza profilu. Ile ich jest, ustawia suwak „Przygoda”.

**Ranking:** suma wag cech + premia za nowego artystę − kara za artystę słyszanego niedawno + trochę losowości. Na każdej karcie są chipy **„Dlaczego”**, a w panelu **✦ Twój gust** widać całą wyuczoną wagę każdej cechy i można ją poprawić ręcznie (＋/−).

Sterowanie: ↓/↑ (albo J/K, kółko, przesunięcie palcem), → lub L lubię, X nie to, spacja pauza. Po końcu fragmentu feed sam przechodzi dalej, jak radio.

## Kopanie: jak działa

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
- `app.js`: klient Deezera (JSONP), tryb Kopanie (graf podobnych artystów z wagami), polubione, eksport do Spotify
- `feed.js`: tryb Feed (model gustu, źródła kandydatów, ranking, przewijany strumień, panel „Twój gust”)

## Pomysły na dalej

- Last.fm (`artist.getSimilar`, tagi) jako drugie źródło podobieństwa. Wymaga klucza API.
- Mapa odkrytych artystów jako graf do przeglądania.
- Tryb „po tagu/gatunku” i „po dekadzie”.
- Synchronizacja polubionych między urządzeniami (np. Supabase).
