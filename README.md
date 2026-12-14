<div align="center">

<img src="assets/logo.png" alt="Logo RestauAI" width="180">

# RestauAI

### Gestion intelligente de l'occupation des tables par vision par ordinateur

Transformer une vidéo de restaurant en informations exploitables pour le suivi de l'occupation des tables et l'aide à la décision.

![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)
![YOLO11](https://img.shields.io/badge/YOLO11-Ultralytics-6F42C1?style=for-the-badge)
![Computer Vision](https://img.shields.io/badge/Computer%20Vision-0F766E?style=for-the-badge)
![Streamlit](https://img.shields.io/badge/Streamlit-FF4B4B?style=for-the-badge&logo=streamlit&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Pytest](https://img.shields.io/badge/Pytest-0A9EDC?style=for-the-badge&logo=pytest&logoColor=white)

**Projet académique · Master Machine Learning & Intelligence Artificielle**

[Présentation](#présentation) • [Fonctionnalités](#fonctionnalités) • [Architecture](#architecture-du-système) • [Installation](#installation) • [Évaluation](#évaluation-et-tests)

</div>

## Présentation

Le suivi manuel des tables d'un restaurant peut être chronophage, notamment lorsqu'il faut identifier les tables occupées, observer les changements d'état et consulter l'historique de l'activité.

**RestauAI** est un prototype d'aide à la gestion des tables qui exploite des vidéos enregistrées à caméra fixe. Il combine la détection d'objets, l'estimation de la posture humaine, l'association spatiale et le raisonnement temporel afin d'estimer l'occupation de chaque table.

Les résultats sont accessibles dans une application interactive Streamlit permettant également de corriger les estimations, de gérer des réservations et d'exporter les données.

> **Périmètre :** cette version réalise une analyse différée de vidéos enregistrées. Elle ne traite pas de flux caméra en direct et n'est pas un système validé en production.

## Démonstration

<p align="center">
  <img src="assets/dashboard.png" alt="Interface de résultats RestauAI" width="90%">
</p>
<p align="center"><em>Consultation des résultats et de l'état des tables.</em></p>

| Détection et validation des zones | Analyse vidéo annotée |
| :---: | :---: |
| ![Détection des tables](assets/detection-zones.png) | ![Vidéo annotée](assets/analyse-video.png) |

| Gestion des tables et réservations | Historique et exports |
| :---: | :---: |
| ![Gestion des tables](assets/gestion-tables.png) | ![Exports](assets/exports.png) |

Le parcours utilisateur s'organise autour de trois étapes : **importer et calibrer la vidéo**, **analyser l'occupation**, puis **consulter et gérer les résultats**.

## Fonctionnalités

| Fonctionnalité | Description |
| --- | --- |
| Détection des tables | Identification automatique de la classe `dining table` avec YOLO11n. |
| Calibration des zones | Validation et ajustement des régions d'intérêt (ROI), ou import de polygones JSON. |
| Estimation de pose | Détection des personnes et des points clés du corps avec YOLO11n-Pose. |
| Classification des postures | Distinction des postures assises et debout à partir de règles géométriques, avec gestion des cas ambigus. |
| Association spatiale | Attribution des personnes aux zones des tables. |
| Analyse temporelle | Machine à états finis pour estimer l'occupation à partir de plusieurs observations. |
| Visualisation interactive | Vidéo annotée, états des tables et consultation à un instant donné. |
| Corrections manuelles | Rectification de l'état ou du comptage avec justification, sans modifier les prédictions initiales. |
| Réservations | Création, annulation et contrôle des chevauchements pour une même table dans une analyse. |
| Persistance et exports | Historique des analyses, fichiers CSV, JSON, SQLite et vidéo annotée. |

## Architecture du système

```mermaid
flowchart TD
    A[Vidéo enregistrée à caméra fixe] --> B[Échantillonnage des images]
    B --> C[YOLO11n : détection initiale des tables]
    C --> D[Calibration et validation des ROI]
    B --> E[YOLO11n-Pose : personnes et points clés]
    E --> F[Classification géométrique des postures]
    F --> G[Association personne-table]
    D --> G
    G --> H[Machine à états finis : FSM]
    H --> I[États, comptages, événements et incertitude]
    I --> J[Application Streamlit]
    I --> K[(SQLite et fichiers CSV)]
    I --> L[Vidéo annotée]
    K --> J
    L --> J
    J --> M[Corrections et réservations]
    M --> N[(Données de gestion)]

    classDef input fill:#E0F2FE,stroke:#0369A1,color:#0C4A6E;
    classDef model fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95;
    classDef reasoning fill:#CCFBF1,stroke:#0F766E,color:#134E4A;
    classDef output fill:#F1F5F9,stroke:#64748B,color:#1E293B;
    class A,B input;
    class C,E model;
    class D,F,G,H reasoning;
    class I,J,K,L,M,N output;
```

### 1. Détection des tables et calibration

Le modèle préentraîné **YOLO11n**, basé sur les classes COCO, détecte les tables sur cinq images des premières secondes de la vidéo. Les propositions sont consolidées pour réduire les doublons. L'utilisateur valide ensuite les zones associées aux sièges ou les ajuste manuellement.

Cette calibration reste fixe pour une analyse donnée ; elle doit être refaite lorsque la disposition des tables ou le cadrage change.

### 2. Estimation des postures humaines

**YOLO11n-Pose** fournit des points clés corporels, notamment les épaules, les hanches, les genoux et les chevilles. Des règles géométriques exploitent leurs positions et leurs angles pour estimer si une personne est assise ou debout. Lorsque certains points sont masqués, des règles de secours sont utilisées et les observations ambiguës sont signalées.

### 3. Association spatiale des personnes aux tables

Les régions d'intérêt (ROI) permettent d'associer les personnes aux tables. Le système privilégie un point d'appui adapté à la posture : milieu hanches-genoux pour une personne assise, milieu des hanches sinon, ou bas de la boîte de détection en dernier recours.

En présence de zones superposées, la personne est attribuée à la zone où elle est le plus au centre, sauf en cas d'égalité.

### 4. Raisonnement temporel : machine à états finis

La FSM exploite une fenêtre d'observations successives plutôt que de déduire l'état d'une table à partir d'une seule image. L'objectif est de limiter les changements d'état liés à une détection momentanée ou à une absence de courte durée.

| Paramètre de la FSM | Valeur utilisée |
| --- | ---: |
| Fenêtre temporelle | 3 s |
| Seuil de présence assise | 70 % |
| Durée d'absence initiale | 5 s |
| Durée d'absence après occupation | 8 s |

Une occupation peut être confirmée lorsque la proportion d'observations assises atteint le seuil de la fenêtre et que la présence actuelle est positive. Les situations ambiguës sont signalées par un indicateur d'incertitude.

### 5. Visualisation et gestion

Les états estimés, les observations et les événements sont enregistrés et affichés dans Streamlit. La gestion des corrections et des réservations est séparée des prédictions IA : une correction humaine ne réentraîne pas les modèles et ne réécrit pas leurs sorties initiales.

## Technologies utilisées

| Technologie | Rôle |
| --- | --- |
| Python | Développement du pipeline et de l'application |
| Ultralytics YOLO11n | Détection des tables |
| Ultralytics YOLO11n-Pose | Estimation de pose humaine |
| Règles géométriques | Classification des postures et association spatiale |
| Machine à états finis (FSM) | Analyse temporelle et transitions d'état |
| Streamlit | Interface web interactive |
| SQLite | Stockage local des données |
| Pytest | Tests automatisés |

## Structure du projet

```text
RestauAI/
├── app.py                      # Interface Streamlit
├── requirements.txt            # Dépendances Python
├── src/
│   ├── vision.py               # Détection, ROI, pose et annotation
│   ├── posture.py              # Règles de classification des postures
│   ├── state_machine_v4.py      # Machine à états finis
│   ├── pipeline.py              # Analyse vidéo et exports
│   └── management.py            # Corrections et réservations
├── config/
│   ├── zones_demo.json          # Calibration de la vidéo de développement
│   └── zones_restaurant_demo.json # Calibration d'une vidéo de test
├── models/                     # Poids YOLO (si stockés localement)
├── outputs/                    # Résultats générés localement
├── assets/                     # Logo et captures pour la documentation
└── README.md
```

Le dossier `assets/` est destiné à la documentation GitHub. Les dossiers de résultats et les poids des modèles peuvent rester locaux.

## Installation

### Prérequis

- Python et Git installés.
- Accès à Internet pour installer les dépendances et télécharger les poids si nécessaire.
- Un GPU compatible CUDA est facultatif ; le traitement CPU est possible mais peut être plus lent.

### 1. Récupérer le projet

Cloner le dépôt à l'aide de son URL GitHub (remplacer l'URL d'exemple par celle du dépôt réel), ou télécharger puis extraire son archive.

```bash
git clone https://github.com/VOTRE_UTILISATEUR/RestauAI.git
cd RestauAI
```

### 2. Créer un environnement virtuel

```bash
python -m venv .venv
```

Sous Windows (PowerShell) :

```powershell
.\.venv\Scripts\Activate.ps1
```

Sous Linux ou macOS :

```bash
source .venv/bin/activate
```

### 3. Installer les dépendances

```bash
python -m pip install -r requirements.txt
```

### 4. Lancer l'application

```bash
python -m streamlit run app.py
```

Ouvrir [http://localhost:8501](http://localhost:8501) dans le navigateur si l'interface ne s'ouvre pas automatiquement.

Les poids `yolo11n.pt` et `yolo11n-pose.pt` sont téléchargés au premier chargement si nécessaire. Il est également possible de placer des poids existants dans le dossier `models/`.

## Utilisation

1. **Importer une vidéo** de restaurant enregistrée avec une caméra fixe. Pour démarrer, privilégier un clip continu de 30 à 60 secondes.
2. **Détecter les tables** automatiquement et vérifier les propositions.
3. **Valider les zones** des sièges : ajuster les rectangles ou importer un fichier JSON de polygones. Les calibrations fournies ne sont valables que pour leurs vidéos respectives.
4. **Lancer l'analyse complète**. Le réglage recommandé est une taille d'inférence de 960, un seuil de confiance de 0,20 et une fréquence cible de 10 FPS. Sur un CPU lent, 5 FPS peuvent être essayés, avec une nouvelle validation des résultats. Garder la session ouverte pendant l'analyse.
5. **Consulter les résultats** : vidéo annotée, états et comptages à un instant donné. Les analyses terminées restent disponibles après redémarrage.
6. **Gérer les tables** : effectuer des corrections motivées, créer ou annuler des réservations après confirmation manuelle de la disponibilité et de la capacité.
7. **Exporter les données** : observations, états, état final, événements, corrections, réservations, zones, base SQLite et vidéo annotée.

## Évaluation et tests

### Première expérimentation

Un premier test exploratoire a été réalisé sur une vidéo réelle de **16,7 secondes**, avec **7 zones proposées**. À la fin de la séquence, les sorties du système étaient les suivantes :

| État estimé en fin de vidéo | Nombre de zones |
| --- | ---: |
| Sans client détecté | 3 |
| Occupée avec incertitude | 1 |
| À vérifier | 3 |
| **Total** | **7** |

Ces résultats décrivent les sorties d'un premier prototype, avant les améliorations suivantes. Ils ne constituent pas une mesure de précision : aucune comparaison avec une vérité terrain annotée n'est présentée ici.

### Défis techniques et améliorations apportées

| Difficulté observée | Solution mise en œuvre |
| --- | --- |
| Propositions de tables en doublon | Fusion d'une proposition contenue à plus de 70 % dans une proposition plus fiable. |
| Superposition des zones | Avertissement de recouvrement et attribution spatiale selon la centralité. |
| Mauvaise association à une table voisine | Point d'appui adapté à la posture. |
| Occlusion des jambes par le mobilier | Utilisation d'angles de secours et signalement de l'incertitude. |
| Présence d'une personne ambiguë à proximité | Ajustement de la FSM pour préserver une présence assise clairement attribuée. |

Ces modifications répondent aux difficultés identifiées lors du premier test. Leur impact sur les performances reste à quantifier sur des vidéos annotées.

### Tests automatisés

```bash
python -m pytest -q
```

Les tests décrits dans le projet utilisent notamment des détections simulées et couvrent le regroupement des tables, les transitions de la FSM, la lecture et l'écriture vidéo, les exports SQLite, les corrections et les conflits de réservation.

Ils ne remplacent pas une évaluation de la qualité des détections sur des vidéos réelles, ni des tests de l'interface Streamlit.

## Limites actuelles

- Analyse de vidéos enregistrées, sans flux caméra en temps réel.
- Dépendance à la visibilité des personnes, au cadrage, aux occlusions et à la qualité de la calibration.
- Détection initiale des tables, sans suivi de leur déplacement image par image.
- Modèles YOLO préentraînés, sans entraînement supplémentaire ni suivi ByteTrack dans cette version.
- Fréquence d'analyse cible distincte de la vitesse réelle de traitement.
- Réservations isolées par analyse, sans synchronisation entre plusieurs vidéos du même restaurant.
- Absence de client détecté ne signifiant pas nécessairement qu'une table est propre, disponible ou prête à accueillir de nouveaux clients.
- Absence d'authentification et de validation en conditions de production.

## Perspectives d'évolution

- Constituer un jeu de vidéos autorisées et annotées pour mesurer la précision, le rappel et les erreurs de transition.
- Comparer quantitativement une décision image par image à une décision avec mémoire temporelle.
- Améliorer la robustesse face aux occlusions et aux configurations de salles variées.
- Enrichir les statistiques d'activité et les historiques par établissement.
- Étudier l'intégration d'un flux vidéo en direct, après validation du prototype.
- Renforcer la sécurité, la confidentialité et la gestion des accès.

## Confidentialité et données

L'application conserve les résultats et les vidéos localement sur la machine qui héberge Streamlit. Utiliser uniquement des vidéos dont l'analyse et la diffusion éventuelle sont autorisées. Les vidéos annotées sont générées sans audio.

Ne pas publier de vidéos identifiantes, de réservations, de bases de données privées ou de résultats sensibles sur GitHub. Cette version ne comporte pas de mécanisme d'authentification : elle doit rester dans un environnement local ou contrôlé.

## Auteure

**Aya Eddriouch**  
Master Machine Learning & Intelligence Artificielle (MLIA)  
Projet académique en vision par ordinateur et intelligence artificielle.

---

<div align="center">
  <strong>RestauAI</strong> — De la vidéo à la gestion intelligente des tables.
</div>
