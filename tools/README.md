# Créer et ouvrir un relevé local

Un relevé résume l’activité de Codex au moment de l’export. Vous choisissez quand le créer. L’outil écrit **un fichier par lancement** et s’arrête. Il ne lance aucun service, ne surveille aucun dossier et ne transmet pas les données par le réseau. Ouvrir le fichier sur un autre appareil ne crée aucune connexion au PC d’origine.

**Pour essayer sans vos données**, ouvrez [`docs/index.html`](../docs/index.html) depuis la copie du projet décompressée. Cliquez sur **Importer un relevé**, puis **Télécharger un exemple fictif**. Utilisez **Choisir un fichier** pour ouvrir cet exemple. Cette démonstration nécessite uniquement un navigateur récent avec JavaScript activé.

## Préparer le PC où Codex est installé

1. Téléchargez et décompressez le projet complet. Le dossier principal contient notamment `tools/` et `docs/`. Conservez ensemble [`export.mjs`](export.mjs) et [`usage.mjs`](usage.mjs) dans `tools/`.
2. Installez [Node.js](https://nodejs.org/fr) en version **24.2 ou ultérieure** sur ce PC. Aucun paquet npm, serveur ou conteneur Docker n’est nécessaire pour l’export.
3. Ouvrez un terminal dans le dossier principal du projet. Sous Windows, ouvrez ce dossier dans l’Explorateur, saisissez `powershell` dans la barre d’adresse et appuyez sur Entrée.
4. Vérifiez la version et affichez l’aide. Ces deux commandes ne lisent aucune base Codex.

```sh
node --version
node tools/export.mjs --help
```

## Créer le fichier

Choisissez un **dossier local privé existant**, hors du projet, de tout autre dépôt, de tout lecteur réseau et de tout dossier synchronisé. Vérifiez que le dossier proposé ci-dessous convient à votre machine. Les guillemets permettent d’utiliser des chemins contenant des espaces.

### Windows avec PowerShell

```powershell
node tools/export.mjs --export "$env:TEMP\tableau.suivi.json"
```

Pour retrouver le fichier, saisissez `%TEMP%` dans la barre d’adresse de l’Explorateur Windows.

### Linux ou macOS

```sh
node tools/export.mjs --export "$HOME/tableau.suivi.json"
```

Le fichier se trouve dans votre dossier personnel.

### Afficher ou actualiser le relevé

1. Attendez le message **Export terminé** et le nombre de conversations principales incluses.
2. Ouvrez [`docs/index.html`](../docs/index.html) depuis le disque. Cliquez sur **Importer un relevé** puis **Choisir un fichier** et sélectionnez `tableau.suivi.json`. Vous pouvez aussi le déposer dans la zone prévue.
3. Pour actualiser le tableau, relancez la commande avec un nouveau nom, par exemple `tableau-2.suivi.json`, puis ouvrez le nouveau fichier. L’outil refuse d’écraser un fichier existant.

La page lit le relevé en mémoire. **Masquer** cache les valeurs à l’écran. **Retour à la démo** ou un rechargement retire le relevé de l’affichage. Le fichier sur le disque subsiste dans tous les cas.

## Ajouter une estimation du contexte

Par défaut, les journaux de session restent fermés et le tableau indique **Indisponible**. Pour estimer le pourcentage de contexte occupé par une conversation, ajoutez `--contexte` **après** le nom du fichier.

```powershell
node tools/export.mjs --export "$env:TEMP\avec-contexte.suivi.json" --contexte
```

```sh
node tools/export.mjs --export "$HOME/avec-contexte.suivi.json" --contexte
```

Cette option examine au plus 24 conversations principales en cours disposant d’un chemin de journal et dont la dernière action n’est pas une synthèse du contexte. Elle lit en mémoire jusqu’à 1 Mio à la fin de chaque journal `.jsonl` sous `sessions/`. **Ces fragments peuvent contenir du texte privé.** Le relevé conserve uniquement le pourcentage estimé. La mesure doit dater de moins de cinq minutes et rester valide après la dernière synthèse du contexte. En l’absence de mesure exploitable, la valeur reste `null`.

## Confidentialité et limites

- Le fichier JSON est **lisible en clair**. Il exclut les titres, messages, commandes exécutées, noms de projets, identifiants, modèles, chemins et horaires exacts. Le rythme de travail reste parfois déductible des chiffres. Gardez le fichier privé, ne le publiez jamais et supprimez-le après usage.
- Privilégiez la page locale issue d’une source de confiance pour ouvrir un relevé sensible. Une extension du navigateur ou un logiciel ayant accès à vos fichiers pourrait en lire le contenu. L’outil ne contrôle pas les sauvegardes ni la synchronisation effectuées par d’autres programmes.
- L’exporteur ouvre les bases SQLite en lecture seule sous `CODEX_HOME` si cette variable est renseignée, sinon sous `.codex` dans votre dossier personnel. Il choisit le plus grand suffixe numérique pour chacune des familles `state_*.sqlite` et `thread_history_*.sqlite`. Les requêtes ne sélectionnent aucun corps de message. Le format interne de ces bases peut évoluer.
- Sur un poste partagé, le compte est **estimé** à partir de la conversation utilisateur la plus récemment modifiée ayant un propriétaire connu. Seuls les fils de ce propriétaire sont retenus. Si aucun propriétaire n’est identifié sur les conversations utilisateur, seuls les fils sans propriétaire sont éligibles. Vérifiez le périmètre avant tout partage.
- Les 220 conversations principales admissibles les plus récemment mises à jour sont retenues au maximum. Les conversations archivées et certaines tâches internes de révision ou de consolidation sont exclues. Les sous-agents sont rattachés à leur conversation principale. Un sous-agent terminé peut encore figurer dans le total.
- Le relevé ne contient ni date d’export ni identifiant stable. Le numéro affiché pour une conversation peut changer d’un relevé à l’autre. Les mentions **En cours** et **Sans signal** décrivent l’état au moment de la capture.

## Format JSON version 1

Le tableau accepte un fichier JSON en UTF-8 d’au plus **256 Kio** (262 144 octets). Toutes les clés indiquées sont obligatoires. Toute clé supplémentaire est refusée. Respectez les minuscules des clés et des codes. Écrivez les entiers sans guillemets. Toutes les bornes indiquées sont incluses.

### Exemple fictif prêt à importer

Enregistrez uniquement le contenu du bloc dans un fichier texte nommé `exemple.suivi.json`.

```json
{
  "version": 1,
  "threads": [
    {"state": "live", "action": "command", "context": 42, "agents": 2, "age": 1},
    {"state": "done", "action": "response", "context": null, "agents": 0, "age": 37}
  ],
  "activity": [
    0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 2, 0,
    3, 5, 0, 0, 0, 0, 7, 4, 1, 0, 2, 6
  ]
}
```

### Clés de l’objet principal

| Clé | Type et limites | Signification |
| --- | --- | --- |
| `version` | Entier égal à `1` | Version du format |
| `threads` | Tableau de 0 à 220 objets | Une entrée par conversation principale |
| `activity` | Tableau de 24 entiers, chacun de 0 à 1 000 000 | Nombre d’actions par tranche d’une heure, de la plus ancienne à la plus récente |

Les 24 heures sont comptées à rebours depuis l’export. La première tranche va de 24 à 23 heures avant le relevé. La dernière couvre les 60 dernières minutes. Chaque tranche exclut son début et inclut sa fin. Les totaux englobent les conversations retenues et leurs sous-agents. Les événements `reasoning`, `userMessage`, `agentMessage`, `sleep` et `contextCompaction` sont exclus. Une dernière action peut donc apparaître dans le tableau sans augmenter le graphique.

### Clés de chaque objet de `threads`

| Clé | Type et limites | Signification |
| --- | --- | --- |
| `state` | Chaîne parmi les six codes ci-dessous | État du dernier tour de conversation |
| `action` | Chaîne parmi les douze codes ci-dessous | Catégorie de la dernière action du tour |
| `context` | Entier de 0 à 100 ou `null` | Pourcentage estimé de contexte occupé. `null` signifie indisponible |
| `agents` | Entier de 0 à 999 | Nombre de sous-agents non archivés, y compris les agents imbriqués et terminés |
| `age` | Entier de 0 à 525 600 | Minutes entières écoulées depuis la dernière activité connue du fil principal |

Les totaux horaires, le nombre de sous-agents et l’ancienneté sont plafonnés aux valeurs maximales indiquées.

### États acceptés

| Code `state` | Affichage | Interprétation à l’export |
| --- | --- | --- |
| `live` | En cours | Tour ouvert avec une activité datant de cinq minutes au plus |
| `quiet` | Sans signal | Tour ouvert sans activité depuis plus de cinq minutes |
| `done` | Terminée | Dernier tour achevé |
| `error` | Erreur | Dernier tour en échec |
| `stop` | Interrompue | Dernier tour interrompu ou annulé |
| `idle` | En attente | Aucun tour ou état inconnu |

### Catégories acceptées

| Code `action` | Affichage | Événement Codex |
| --- | --- | --- |
| `analysis` | Analyse | `reasoning` |
| `command` | Exécution de commandes | `commandExecution` |
| `file` | Modification de fichiers | `fileChange` |
| `search` | Recherche web | `webSearch` |
| `tool` | Utilisation d’un outil | `mcpToolCall` ou `dynamicToolCall` |
| `coordination` | Coordination des agents | `subAgentActivity` ou `collabAgentToolCall` |
| `image` | Examen d’une image | `imageView` |
| `generate` | Création d’une image | `imageGeneration` |
| `response` | Rédaction | `agentMessage` |
| `start` | Démarrage | `userMessage` ou tour ouvert sans événement |
| `compact` | Synthèse du contexte | `contextCompaction` |
| `work` | Traitement | Autre événement ou absence d’événement hors démarrage |

## Résoudre les problèmes courants

| Symptôme | Vérification |
| --- | --- |
| `node` introuvable ou erreur sur `node:sqlite` | Installez Node.js 24.2 ou ultérieur, rouvrez le terminal et vérifiez `node --version`. |
| `Cannot find module` | Revenez au dossier contenant `tools/` et vérifiez la présence des deux scripts `.mjs`. |
| Le programme affiche l’aide | Respectez l’ordre des arguments. Placez les chemins entre guillemets et `--contexte` en dernier si nécessaire. |
| « Choisissez un fichier » | Utilisez un nom terminé par `.suivi.json` dans un dossier local existant, hors du projet. |
| « Fichier existant » | Choisissez un nouveau nom. |
| « Export impossible » | Vérifiez le dossier de données de Codex, la présence des deux bases, les droits de lecture et les droits d’écriture dans la destination. Si une base est occupée, réessayez plus tard. Une version différente de Codex peut aussi avoir changé le format. |
| Aucune conversation | Vérifiez le dossier `CODEX_HOME`, le compte estimé et la présence de conversations principales non archivées. |
| Contexte indisponible | Vérifiez l’option `--contexte` et la présence d’une mesure récente sur un tour en cours. Un relevé sans contexte reste valide. |
| Fichier refusé ou trop volumineux | Vérifiez la version, les clés, les bornes et les 24 totaux horaires. Le fichier doit peser au plus 256 Kio. Essayez l’exemple fictif pour isoler le problème. |

### Vérifier l’outil hors ligne

Depuis le dossier principal, lancez les tests avec la commande suivante. Ils créent des bases et journaux fictifs puis les suppriment, sans consulter votre installation Codex.

```sh
node --test tools/export.test.mjs
```
