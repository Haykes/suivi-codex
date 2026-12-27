# Suivi Codex

**[Ouvrir la démo](https://haykes.github.io/suivi-codex/)** · [Télécharger le HTML hors ligne](https://github.com/Haykes/suivi-codex/releases/latest/download/Suivi-Codex.html) · [Télécharger les sources](https://github.com/Haykes/suivi-codex/archive/refs/heads/main.zip)

Suivi Codex affiche l’état des conversations, le nombre de sous-agents et l’activité des outils sur 6, 12 ou 24 heures. Le tableau s’ouvre sur des données fictives. Chaque personne peut explorer la démonstration ou charger son propre relevé, sans compte sur le tableau de bord.

**Le tableau montre un instantané.** Il n’établit aucune connexion au PC qui exécute Codex. L’export se déclenche sur demande et s’arrête après la création du fichier.

![Aperçu de la démonstration en thème sombre](apercu/tableau.png)

## Choisir une façon de l’utiliser

| Objectif | Ce qu’il faut | Où commencer |
| --- | --- | --- |
| Voir un exemple sur téléphone ou ordinateur | Un navigateur récent avec JavaScript | [Démonstration en ligne](https://haykes.github.io/suivi-codex/) |
| Consulter un relevé hors connexion | Le fichier HTML autonome | [Version téléchargeable](https://github.com/Haykes/suivi-codex/releases/latest) |
| Créer son premier relevé | Les sources, Node.js 24.2 ou ultérieur et Codex sur le PC | [Guide Windows, macOS et Linux](tools/README.md) |
| Modifier ou tester le tableau | Les sources et Docker Compose | [Serveur Symfony](#développer-avec-symfony-et-docker) |

## Essayer en une minute

Ouvrez la démo ou faites un double-clic sur le fichier téléchargé `Suivi-Codex.html`. Si vous avez décompressé le projet complet, ouvrez [`docs/index.html`](docs/index.html) sur votre appareil. La page autonome inclut les styles, les icônes et le script.

1. Filtrez les conversations avec **En cours** ou **À vérifier**, puis ouvrez une ligne pour voir son détail.
2. Sélectionnez une barre du graphique pour connaître le nombre d’actions pendant cette heure. Au clavier, utilisez les flèches gauche et droite, Début et Fin.
3. Dans **Importer un relevé**, choisissez **Télécharger un exemple fictif**. Rouvrez ce fichier avec **Choisir un fichier** pour simuler un import.
4. Cliquez sur **Retour à la démo** ou rechargez la page pour retirer le relevé de l’affichage. **Masquer** dissimule les valeurs à l’écran et les garde en mémoire.

Les deux appareils de la démo illustrent un PC avec un relevé et un portable hors ligne. Ils ne sont associés à aucun ordinateur réel.

Pour contrôler le fichier hors ligne, comparez son empreinte SHA-256 avec celle de la [version téléchargée](https://github.com/Haykes/suivi-codex/releases). Dans PowerShell, depuis le dossier où se trouve le fichier, lancez la commande suivante.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\Suivi-Codex.html
```

## Lire le tableau de bord

| Indicateur | Ce qu’il mesure |
| --- | --- |
| **Fils actifs** | Conversations dont le dernier tour est ouvert et donne un signe d’activité dans les cinq minutes précédant le relevé. |
| **Sous-agents** | Sous-agents non archivés des conversations retenues, y compris les agents imbriqués et terminés. |
| **À vérifier** | Fils en erreur, interrompus, sans signal récent ou en cours avec au moins 80 % du contexte occupé. Ouvrez la ligne pour lire l’explication. |
| **Actions sur 24 h** | Somme des actions comptabilisées pour les conversations et leurs sous-agents. La période sélectionnée au-dessus du graphique modifie uniquement le graphique. |

Les numéros de conversation permettent de se repérer dans le relevé courant. Ils peuvent changer au prochain export. Une jauge **Indisponible** signifie que le relevé ne contient pas de mesure de contexte exploitable.

Par exemple, si vous avez créé le fichier à 16 h 30, la dernière barre représente les actions entre 15 h 30 et 16 h 30. Ouvrir ce fichier le lendemain laisse les valeurs et les tranches horaires inchangées.

## Utiliser un relevé privé

Téléchargez et décompressez [les sources](https://github.com/Haykes/suivi-codex/archive/refs/heads/main.zip) sur le PC qui exécute Codex. L’[outil facultatif d’export](tools/README.md) utilise Node.js 24.2 ou ultérieur. Il fonctionne sans Docker et sans installation de paquets npm. Sous Windows, ouvrez PowerShell dans le dossier contenant `tools` et lancez la commande suivante si votre dossier temporaire est privé et local.

```powershell
node tools/export.mjs --export "$env:TEMP\tableau.suivi.json"
```

Ouvrez ensuite **Importer un relevé → Choisir un fichier**. Sous Windows, entrez `%TEMP%` dans la barre d’adresse du sélecteur et choisissez `tableau.suivi.json`. Choisissez un autre nom pour le prochain export. L’outil refuse d’écraser un fichier existant.

Pour lire le relevé sur un autre appareil, vous devez y copier vous-même le fichier par un moyen privé. Ouvrez ensuite le HTML dans un navigateur sur cet appareil et sélectionnez la copie. Si le téléphone affiche seulement un aperçu de fichier, utilisez un navigateur capable d’exécuter JavaScript. Le tableau ne synchronise rien et ne permet pas de piloter Codex à distance.

Le [guide complet](tools/README.md) explique aussi la sélection du compte, les commandes macOS et Linux, le format JSON et les erreurs courantes. Les structures SQLite de Codex sont internes et peuvent évoluer. Les tests de l’outil reposent sur des bases fictives.

## Confidentialité et limites

- Le fichier JSON est **en clair**. Les titres, messages, chemins, commandes et identifiants sont exclus. Les chiffres peuvent néanmoins révéler des habitudes de travail. Gardez le fichier hors des dossiers partagés ou synchronisés. Supprimez les copies après usage.
- Les sous-agents non archivés sont comptés, même quand ils ont terminé. Le contexte est indisponible par défaut. L’option `--contexte` autorise une lecture limitée des journaux de session pour l’estimer.
- Le navigateur accepte au maximum 256 Kio, 220 fils principaux et 24 totaux horaires, au format version 1. La page lit le fichier en mémoire, sans le transmettre au serveur ni le conserver dans le stockage du navigateur. Le fichier d’origine reste sur le disque.
- Pour afficher un relevé sensible, privilégiez une copie locale du HTML dont vous avez vérifié la provenance. Un site en ligne peut changer, et les extensions du navigateur ou un poste compromis restent des risques.
- GitHub Pages reçoit la requête de consultation du site et peut enregistrer l’adresse IP du visiteur. La démo fonctionne aussi [hors ligne](https://github.com/Haykes/suivi-codex/releases/latest) une fois téléchargée.

## Développer avec Symfony et Docker

Le serveur local nécessite Docker avec Compose et des conteneurs Linux. Vous pouvez cloner les sources avec Git.

```sh
git clone https://github.com/Haykes/suivi-codex.git
cd suivi-codex
```

Depuis la racine du projet, démarrez le service web.

```sh
docker compose up --build -d --wait app
```

Ouvrez [http://127.0.0.1:8091/](http://127.0.0.1:8091/). Le port est lié à la machine locale. Dans PowerShell, vous pouvez définir `$env:SUIVI_PORT = "8092"` avant le démarrage si le port est occupé. Relancez la commande de construction après une modification. Pour arrêter le projet, utilisez `docker compose down`.

Le service fonctionne avec PHP 8.4, Apache, Symfony 7.4 et Twig. La première construction télécharge les images et les dépendances. Aucune base de données, clé d’API ou copie de votre dossier Codex n’est nécessaire. Le conteneur web s’exécute sans privilèges et n’a aucun montage du PC.

| Élément | Rôle |
| --- | --- |
| `src/`, `config/` | Route GET, validation des données de démonstration et rendu Symfony |
| `data/demo.json`, `data/demo.schema.json` | Données fictives et règles de validation du catalogue |
| `templates/`, `public/assets/` | Interface, icônes intégrées, styles et traitement local du relevé |
| `tools/` | Export manuel facultatif, exclu de l’image web |
| `bin/export.php`, `docs/` | Production de la page autonome et résultat prêt à ouvrir |

Il n’y a ni formulaire d’envoi, ni session utilisateur, ni outil de mesure d’audience. La page demande le HTML, le CSS et le JavaScript au démarrage sous Docker. La [directive de sécurité `connect-src`](https://developer.mozilla.org/fr/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src) est réglée sur `'none'` pour bloquer notamment fetch et WebSocket. La page autonome inclut directement les styles et le script.

## Reconstruire la version autonome

```sh
docker build --target pages --output type=local,dest=docs .
```

Le rendu provient du même contrôleur et du même modèle Twig que le serveur. Modifiez les sources, puis régénérez le HTML. Une modification manuelle des scripts intégrés invaliderait leur empreinte de sécurité.

Seuls `docs/index.html` et `docs/.nojekyll` sont destinés à l’hébergement statique sur [GitHub Pages](https://docs.github.com/fr/pages/getting-started-with-github-pages/what-is-github-pages). Le serveur Symfony reste disponible via Docker pour le développement ou un hébergement distinct.

La démo utilise le [dossier `/docs` de la branche `main` comme source pour GitHub Pages](https://docs.github.com/fr/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site). Tout changement publié dans ce dossier peut donc se retrouver en ligne. Ne placez jamais de relevé dans le dépôt, y compris pour un test ou un signalement de problème.

## Vérifier

Avec Docker, lancez PHP CS Fixer, PHPUnit, PHPStan au niveau maximal, les contrôles du conteneur et de Twig, la génération statique et PhpCodeArcheology.

```sh
docker compose --profile tools run --build --rm check
```

Le conteneur de contrôle fonctionne hors réseau après construction. Il écrit le rapport PhpCodeArcheology dans `var/quality/html/index.html` et les mesures dans `var/quality/json/report.json`. Le dossier `var/` est exclu du dépôt. Les outils de développement sont absents de l’image web.

Le contrôle de style vérifie les fichiers sans les modifier. Le rapport d’architecture affiche aussi les écarts relatifs entre classes. Consultez le [bilan de qualité](QUALITE.md) pour le périmètre et les limites de ces mesures.

Les réponses HTTP 404 et 405 des tests de refus de requêtes POST sont attendues. Pour tester uniquement l’outil d’export avec Node.js, utilisez `node --test tools/export.test.mjs`.

Les contrôles du navigateur nécessitent Node.js, npm, Chrome et le serveur local démarré. Définissez `CHROME_PATH` si vous utilisez un exécutable spécifique. Dans PowerShell, vous pouvez utiliser `npm.cmd` si les scripts PowerShell sont désactivés.

```sh
npm ci --ignore-scripts
npm run test:app
npm run test:html
```

Les parcours vérifient les deux thèmes, les dialogues, le clavier, les écrans de 320 à 1 600 pixels, les imports fictifs, la pagination et l’absence de requête pendant les interactions. Les contrôles automatisés axe-core complètent la vérification manuelle de l’accessibilité.

## Crédits

Suivi Codex est un projet indépendant, sans affiliation avec OpenAI. Les icônes Lucide sont accompagnées de [leurs mentions de licence](LICENSE-ICONS.txt). Aucune licence générale de distribution du projet n’a encore été choisie.
