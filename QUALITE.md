# Qualité du code de Suivi Codex

Les tests PHP et les contrôles de style passent sous PHP 8.4.29. Le rapport d’architecture conserve neuf alertes sur quatre classes. Les contrôles sont reproductibles depuis la [racine du projet](README.md#vérifier).

## Résultats de la revue

Les deux versions ont été comparées sous PHP 8.4 avec les mêmes outils et les mêmes règles. Les valeurs sont une photographie de cette revue.

| Mesure | Avant | Après |
| --- | ---: | ---: |
| Erreurs PHPStan 2.4.1 au niveau maximal, tests inclus | 16 | 0 |
| Fichiers à corriger selon PHP CS Fixer 3.95.27, règles Symfony | 3 sur 12 | 0 sur 15 |
| Complexité cyclomatique maximale d’une méthode | 12 | 2 |
| Complexité cognitive maximale d’une méthode | 19 | 2 |
| Alertes PhpCodeArcheology classées `error` | 16 | 9 |
| Score global PhpCodeArcheology | 69,5 sur 100 (C) | 75,1 sur 100 (C) |

PHPStan vérifie les sources, les tests, la configuration PHP, le contrôleur frontal, les commandes et la configuration du formateur. Les 16 erreurs initiales apparaissaient dans les tests qui accédaient à des données insuffisamment typées. Le périmètre précédent ne couvrait pas ces tests. Aucun fichier de référence d’erreurs ni aucune règle d’exclusion n’ont été ajoutés.

PhpCodeArcheology évalue les classes de `src/`. Le code PHP de l’export a rejoint ce dossier lors de la revue. Les deux versions comptent donc respectivement trois et quatre classes. Le score reste sensible à cette petite taille. La mesure ne couvre ni les règles déclaratives JSON, ni Twig, ni le JavaScript.

## Comment lire les neuf alertes

| Élément | Alertes | Interprétation |
| --- | ---: | --- |
| `DemoCatalog` et `OfflineAssets` | 4 | Effort de compréhension estimé à plus de 30 % au-dessus de la moyenne. Chaque classe est signalée une fois au niveau fichier et une fois au niveau classe. |
| `DemoCatalog::decode` et `OfflineAssets::inline` | 4 | Même critère d’effort au niveau des méthodes. L’outil inscrit deux fois la même alerte pour chaque méthode dans le JSON. |
| `OfflineAssets` | 1 | Indice de manque de cohésion supérieur à la moyenne, avec des méthodes privées de normalisation et de calcul d’empreintes indépendantes de l’instance. |

Ces alertes restent visibles avec les paramètres par défaut. Les méthodes signalées ont chacune une complexité cyclomatique de 2. La revue conserve ensemble la lecture des ressources et le calcul des empreintes qui protègent la page autonome. Si d’autres formats d’export apparaissent, cette responsabilité méritera un nouvel examen.

## Changements vérifiables

- [DemoCatalog](src/Dashboard/DemoCatalog.php) applique le [schéma du catalogue fictif](data/demo.schema.json) avec Opis JSON Schema. Le schéma fixe les champs, les types, les limites et l’ordre des appareils de démonstration. La validation des relevés privés reste dans le navigateur.
- [OfflineAssets](src/Dashboard/OfflineAssets.php) vérifie les ressources et normalise les fins de ligne avant le calcul des empreintes. [Twig](templates/dashboard.html.twig) produit directement les versions web et autonome. Le code d’export ne dépend plus de substitutions textuelles de balises.
- Les commentaires en anglais expliquent notamment le rejet des champs inconnus, la sélection du compte local, les mesures manquantes et l’oubli des imports. L’interface et les messages destinés aux utilisateurs restent en français.

## Vérifications complémentaires

- PHPUnit 12.5.51 a exécuté 34 tests et 45 assertions. Les contrôles Symfony des services et des deux modèles Twig passent.
- Les cinq tests Node.js de l’export utilisent des bases fictives. Les parcours Chrome ont vérifié le serveur Docker et le fichier autonome de 320 à 1 600 pixels, avec les deux thèmes, le clavier, les imports et la pagination. Les contrôles automatisés axe-core ont réussi. Ils ne constituent pas une certification d’accessibilité.
- Au cours de ces parcours, aucune requête supplémentaire n’a été observée pendant les interactions après chargement. La capture de démonstration de bureau est identique à la référence avant réécriture.
- Composer n’a signalé aucun avis de sécurité pour les versions verrouillées lors du contrôle. La validation du manifeste rappelle qu’aucune licence générale n’a encore été choisie.

## Relancer les contrôles PHP

```sh
docker compose --profile tools run --build --rm check
```

Le contrôle échoue si le style, les tests, PHPStan, le conteneur, Twig ou la génération des fichiers échouent. Les alertes d’architecture sont affichées et documentées sans seuil bloquant. Les rapports locaux se trouvent dans `var/quality/html/index.html` et `var/quality/json/report.json`. Ils restent en dehors du dépôt et de la page publique.

Composer verrouille [PhpCodeArcheology](https://packagist.org/packages/php-code-archeology/php-code-archeology) en version 1.8.0. Les rapports intégrés affichent 1.6.0 dans leurs métadonnées. Composer a refusé la branche 2.11 en raison d’avis visant [sa dépendance MCP](https://packagist.org/packages/logiscape/mcp-sdk-php). Les protections de Composer sont restées actives. Les formats HTML et JSON fonctionnent. Le générateur Markdown de cette version manque d’un modèle Twig.
