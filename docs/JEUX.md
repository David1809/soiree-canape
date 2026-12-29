# Les 15 jeux (clé = identifiant dans `GAMES`)

| Clé | Nom | Notes |
|---|---|---|
| culture | Culture générale | QCM, 20 s |
| estimation | Estimation | nombre à deviner, points 30/20/10/0 |
| bluff | Le Bluff | fausses réponses à démasquer, vote |
| ordre | Dans l'ordre ! | classer des éléments (glisser) |
| drapeaux | Drapeaux | `flags/` |
| pyramide | Pyramide | oral, 2 joueurs (donneur + partenaire), jamais en finale |
| croquis | Croquis | dessin façon Pictionary, jamais en finale ; mot accepté avec fautes mais pas un autre vrai mot du dictionnaire |
| imposteur | L'Imposteur | min. 3 joueurs, vote |
| rebus | Rébus emoji | emojis Unicode 9 max (vieilles télés) |
| petitbac | Petit Bac | unique 6 pts / partagé 3 pts, vérification collective |
| reflexe | Réflexe | chrono fixe 15 s ; record absolu commun à tous les salons, le capitaine peut l'effacer dans les Réglages |
| memoire | Mémoire flash | grille d'emojis |
| geo | Géo-Devine | toucher la carte pour poser l'épingle (glisser/pincer pour déplacer/zoomer, attraper l'épingle pour l'ajuster, paysage possible), points selon la distance |
| chrono | Pile-poil | chrono fixe |
| bombe | La Bombe | mots à contenir une syllabe, chrono fixe |

## Règles transverses
- `duo`/`nofinale` : exclus de la finale (`fixFinale`). Finale = 3 dernières manches ×2.
- Réponses écrites : tolérance aux fautes (`normText`, `phon`, `lev`, `matchGuess`).
- Pas de « Le saviez-vous » après les réponses.
- Public : jeunes adultes ; questions Bluff/Culture G fun ; banque toute faite (pas de questions écrites par la famille).
- Départs : si le capitaine part, un autre joueur prend le relais et la partie continue ; le capitaine peut retirer un joueur (au salon : tous ; en partie : les absents).
- Ambiance (Réglages) : Classique ou Noël ; choisie par le capitaine, appliquée à la télé et à tous les téléphones. Scènes et personnages dans `noel.js`, couleurs en fin de `style.css` (`--on` = texte sur le fond, `--pt` = texte sur un encadré, `--ink` = texte sur une couleur claire). La zone de dessin de Croquis reste blanche.
