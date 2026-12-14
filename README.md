# TableVision — application autonome

Prototype académique : analyse différée d'une vidéo à caméra fixe, puis gestion des tables. Cette application est indépendante de l'ancien dossier RestoAI et ne remplace aucun notebook V1–V4.

## Démarrage rapide (Windows / VS Code)

1. Décompresser le ZIP sur le Bureau, dans `TableVision_Autonome`.
2. Ouvrir **ce dossier** dans VS Code (Fichier → Ouvrir un dossier).
3. Dans le terminal, utiliser ton environnement Python habituel déjà équipé de YOLO. Installer les dépendances manquantes :

```powershell
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

Le navigateur ouvre normalement http://localhost:8501. Pour utiliser l'environnement de l'ancien projet, exécuter les mêmes commandes avec le chemin de son interpréteur Python, par exemple `& "C:\Users\TON_NOM\Desktop\RestoAI\.venv\Scripts\python.exe" -m streamlit run app.py`. Adapter le chemin à ton ordinateur.

Les modèles `yolo11n.pt` et `yolo11n-pose.pt` se téléchargent au premier chargement si nécessaire. Pour éviter ce téléchargement, copier tes deux fichiers de poids existants dans `models/`. Ils ne sont pas fournis dans le ZIP.

## Démonstration

1. Nouvelle analyse : importer la vidéo de restaurant, idéalement courte (30–60 s), avec cadrage fixe.
2. Cliquer **Détecter automatiquement les tables**. Le modèle COCO détecte la classe `dining table` sur cinq images des premières secondes. Les propositions consolidées, scores et détections brutes sont visibles. Le nombre détecté n'est pas garanti.
3. Valider les zones des sièges. Ajuster les rectangles dans l'éditeur (ajouter/supprimer une ligne, modifier x1,y1,x2,y2). Le curseur d'élargissement régénère les propositions. Les rectangles se substituent aux polygones manuels de l'ancien projet uniquement si tu choisis ce mode. En cas de problème, importer un JSON de polygones. `config/zones_demo.json` est la calibration précédente de la vidéo de développement à six tables (1280×720) : utiliser uniquement pour cette vidéo, après vérification visuelle. Pour un autre restaurant, recalibrer. Cocher la confirmation.
4. Cliquer **Lancer l'analyse complète**. La V3 (YOLO Pose, classification géométrique des postures, filtrage des doublons et bottom-center) et la FSM V4 sont utilisées directement. Le réglage recommandé est 960 / 0,20 / 10 FPS. CPU lent : le mode 5 FPS réduit les inférences mais doit être revalidé ; GPU CUDA automatiquement sélectionné s'il est disponible. L'analyse ne se poursuit pas après fermeture de la session.
5. Ouvrir **Résultats et vidéo** : sélectionner l'analyse enregistrée dans la barre latérale. La vidéo annotée affiche les ROI validées, les boîtes des personnes, postures et états. Le curseur montre les états à un instant précis. L'absence d'audio est volontaire. La lecture H.264 est privilégiée ; si conversion impossible, télécharger la vidéo MP4V et la lire avec un lecteur local.
6. **Gestion des tables** : corriger l'état ou le comptage à un instant vidéo, avec motif. Réserver avec date, heure locale, durée, convives et confirmation manuelle de disponibilité/capacité. Les chevauchements de réservations actives d'une même table dans une analyse sont refusés. Annulation possible. Les réservations sont propres à chaque analyse : elles ne sont pas synchronisées entre vidéos d'un même établissement. Les corrections ne réentraînent pas YOLO et ne réécrivent pas ses prédictions.
7. **Exports** : télécharger observations, états, état final, événements, corrections, réservations, zones, vidéo et SQLite.

Chaque analyse complète se trouve dans son propre sous-dossier `outputs/`. Les fichiers sont conservés après redémarrage. Les imports temporaires sont dans `outputs/draft_*` et peuvent être supprimés après une analyse terminée. Les résultats d'une analyse incomplète ne sont pas affichés dans la liste. Les vidéos restent sur l'ordinateur qui héberge Streamlit ; utiliser uniquement des vidéos autorisées et limiter l'accès aux fichiers. L'interface n'a pas de mécanisme d'authentification ; ne pas exposer publiquement cette version.

## Améliorations après le premier test (décembre 2026)

- **Doublons de tables** : une proposition contenue à plus de 70 % dans une autre plus fiable est fusionnée (ex. T1 dans T2).
- **Zones superposées** : l'application affiche un avertissement avec le pourcentage de recouvrement. Une personne présente dans deux zones n'est plus ignorée : elle est attribuée à la zone où elle est le plus au centre ; elle n'est comptée nulle part seulement en cas d'égalité.
- **Point d'appui** : milieu hanches-genoux pour une personne assise, milieu des hanches sinon, bas de la boîte en dernier recours (au lieu du bas de la boîte, qui tombait souvent dans la zone de la table de devant).
- **Postures** : angle tronc-cuisse quand les chevilles sont cachées ; « assise * » quand genoux et chevilles sont masqués par la table mais hanches et épaules visibles. Une occupation fondée surtout sur ces cas reste marquée incertaine (« ? »).
- **FSM** : une personne ambiguë voisine ne masque plus un client assis bien attribué à la table.
- `config/zones_restaurant_demo.json` : zones sans chevauchement pour `restaurant_demo.mp4` (596×336), à vérifier visuellement.

## Architecture

- `app.py` : interface Streamlit.
- `src/vision.py` : acquisition, détection des tables, ROI, YOLO Pose, association et annotation.
- `src/posture.py` : règles géométriques V3 (angles des genoux et filtrage conservateur des doublons).
- `src/state_machine_v4.py` : FSM reprise du notebook V4 (fenêtre 3 s, 70 % de présence assise, absence initiale 5 s, après occupation 8 s).
- `src/pipeline.py` : analyse vidéo, génération de la vidéo annotée, CSV et SQLite.
- `src/management.py` : réservations et corrections isolées des résultats IA.
- `config/zones_demo.json` : calibration de l'ancienne vidéo uniquement.

## Tests et limites

```powershell
python -m pytest -q
```

Les tests utilisent des détections simulées : ils vérifient le regroupement des tables, les transitions V4, la lecture/écriture d'une petite vidéo, les exports SQLite, les corrections et les conflits de réservation. Ils ne valident pas l'accuracy réelle de YOLO ni le rendu Streamlit. Le modèle n'a pas été exécuté dans l'environnement de fabrication du ZIP. La détection des tables, la qualité des zones, la stabilité temporelle et les performances sur une nouvelle vidéo doivent être testées sur ton ordinateur. La fréquence d'analyse est une cible (arrondi du pas d'échantillonnage), pas une mesure de vitesse temps réel. La détection des tables est consolidée au début d'une vidéo, non suivie sur chaque frame. Aucun entraînement supplémentaire, aucun suivi ByteTrack dans la version finale, aucun flux caméra direct. Une table sans client détecté ne signifie pas table propre/prête. Les indicateurs d'incertitude sont calculés sur toutes les observations de la nouvelle vidéo et ne remplacent pas une évaluation sur ground truth. Préserver les notebooks d'évaluation précédents pour la présentation.
