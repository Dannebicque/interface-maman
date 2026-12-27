# Ma musique

Télécommande Spotify très simple, sur tablette, pour les enceintes Alexa (Cuisine / Salon).
Vue 3 + Vite, sans serveur.

## 1. Essayer (mode démonstration, sans compte)

```bash
npm install
npm run dev
```

Ouvrir http://127.0.0.1:5173. Node 20.19+ ou 22.12+.

## 2. Brancher Spotify

1. Sur https://developer.spotify.com/dashboard, créer une application « Web API ».
   En mode développement, le propriétaire de l'application doit avoir Premium.
2. Redirect URI : `http://127.0.0.1:5173/` (avec la barre finale ; `localhost` est refusé).
3. Ajouter le compte Spotify de maman aux utilisateurs autorisés.
4. Créer `.env.local` :

   ```
   VITE_SPOTIFY_CLIENT_ID=votre_client_id
   ```

5. Dans `public/config.json` : les noms exacts des enceintes (`device`) et les adresses des playlists
   (Spotify > Partager > Copier le lien ; `.../playlist/ID` devient `spotify:playlist:ID`).
6. Relancer `npm run dev`, puis « Connecter Spotify » avec le compte de maman.

## 3. Le test qui décide de la suite

Ouvrir http://127.0.0.1:5173/?config : la page liste les enceintes visibles et les playlists du compte,
avec les noms et adresses à copier dans `public/config.json`. Si elle signale une autorisation
manquante, cliquer « Reconnecter Spotify ».

1. Laisser les enceintes au repos quelques heures, sans ouvrir Spotify.
2. « Lister les enceintes » : les deux apparaissent-elles ?
3. Lancer une playlist sur chaque pièce.
4. Recommencer avec l'adresse du Daily Mix.

Si les enceintes au repos n'apparaissent pas : envisager Home Assistant + Alexa Media Player.

## 4. Mettre sur la tablette

`npm run build`, puis déposer `dist/` sur un hébergement HTTPS. Ajouter cette adresse (avec la barre
finale) aux Redirect URI. Dans Chrome sur la tablette : « Ajouter à l'écran d'accueil », puis épingler l'écran.

## Réglages (page ?config)

Taille du texte, tuiles, couleurs, enceintes, export et import. Ces réglages restent sur l'appareil
et remplacent alors `config.json`. Sur la tablette, ouvrir l'adresse avec `?config` dans Chrome.

## À savoir

- Deux semaines avant l'expiration (6 mois), un bandeau demande d'appeler David. La date n'est
  connue qu'à partir d'une nouvelle connexion.
- Le bouton « Parler » utilise la reconnaissance vocale de Chrome (voix traitée par Google).
- L'écran reste allumé quand la tablette est branchée.

- La connexion Spotify expire au bout de 6 mois : l'écran « La musique est déconnectée » apparaît.
- « Gardés » est enregistré dans la tablette (localStorage), pas dans le compte Spotify.
- Non testé avec un vrai compte ni de vraies enceintes.
