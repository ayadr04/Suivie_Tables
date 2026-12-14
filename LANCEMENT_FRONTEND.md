# TableVision v5 + frontend RestauAI

Le nouveau frontend (dossier `frontend/`, React + TanStack Start généré avec Lovable) est relié au
backend Python v5 par une petite API HTTP : `api_server.py` (FastAPI). L'API appelle les modules
existants de `src/` (vision, posture, state_machine_v4, pipeline, management) **sans les modifier**
et lit/écrit les mêmes fichiers que la page Streamlit (`outputs/<analyse>/states.csv`, `zones.json`,
`result.json`, `annotated.mp4`, `analysis.db`). L'ancienne interface `streamlit run app.py` reste
utilisable en parallèle sur les mêmes analyses.

```
Navigateur (http://localhost:8080)  →  frontend/ (Vite, bun)
        │  VITE_RESTAUAI_API_URL (frontend/.env)
        ▼
api_server.py (http://127.0.0.1:8000)  →  src/*.py  →  outputs/
```

## Installation (une seule fois)

1. Python (dans le dossier TableVision_Autonome, dans votre environnement habituel) :
   ```
   pip install -r requirements.txt
   ```
   Les modèles `models/yolo11n.pt` et `models/yolo11n-pose.pt` doivent être présents (déjà le cas sur votre PC).
2. Frontend : installer [bun](https://bun.sh) si besoin
   (`powershell -c "irm bun.sh/install.ps1 | iex"`), puis :
   ```
   cd frontend
   bun install
   ```
   (`npm install` échoue avec ce projet Lovable à cause de la section `overrides` du package.json : utiliser bun.)

## Lancement

Double-cliquer sur `lancer_tout.bat`, ou dans deux terminaux :

```
python -m uvicorn api_server:app --host 127.0.0.1 --port 8000
cd frontend && bun run dev
```

Puis ouvrir http://localhost:8080/app . Le bandeau « Mode démonstration » disparaît quand
`frontend/.env` contient `VITE_RESTAUAI_API_URL=http://127.0.0.1:8000` (déjà fait). Supprimer cette
ligne repasse le frontend en mode démonstration (données simulées).

Documentation interactive de l'API : http://127.0.0.1:8000/docs

## Ce qui est branché

| Page | Données | Source backend |
|---|---|---|
| Vue d'ensemble, Plan, Tables | dernier état par table | `GET /states`, `GET /zones` (states.csv, zones.json) |
| Analyse vidéo | import, analyse, progression, vidéo annotée | `POST /analyze`, `GET /jobs/{id}`, `GET /videos/...` (pipeline.analyze) |
| Statistiques, Historique | série d'occupation, changements d'état | `GET /observations`, `GET /events` (states.csv) |
| Corrections, Plan | corrections du manager | `GET/POST /corrections` (management.correct → analysis.db) |
| Paramètres | réglages réellement supportés, import zones.json | `GET/PUT /settings`, `POST/DELETE /zones` |

Correspondance des états V4 → frontend : Occupée → occupée ; Sans client détecté → libre ;
À vérifier et Départ à confirmer → incertaine ; table absente → indisponible. L'état V4 d'origine
reste disponible dans le champ `rawState` de l'API.

Une nouvelle analyse utilise les zones importées dans Paramètres si elles existent (vérifiées contre la
résolution de la vidéo), sinon la détection automatique des tables YOLO11n + élargissement (comme
l'étape 2–3 de la page Streamlit, sans validation manuelle). L'analyse terminée devient l'analyse
affichée. Une seule analyse à la fois.

## Limites connues

- Les logos Lovable (`src/assets/*.asset.json`) pointent vers l'hébergement Lovable : en local, déposer
  les PNG dans `frontend/public/brand/` (voir LISEZMOI.txt), sinon un logo texte s'affiche.
- Le nombre de places par table n'existe pas dans zones.json : il est estimé par le maximum de personnes vues (minimum 2).
- Le « plan » est la projection des zones de la caméra : des zones qui se chevauchent dans l'image se chevauchent sur le plan.
- La confiance affichée est le ratio de présence assise de la fenêtre V4 (3 s), pas une probabilité calibrée.
