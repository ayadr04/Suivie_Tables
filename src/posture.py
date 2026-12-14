import numpy as np
KP_CONF = 0.40

def calculate_angle(a, b, c):
    ba, bc = np.asarray(a)-np.asarray(b), np.asarray(c)-np.asarray(b)
    norm = np.linalg.norm(ba) * np.linalg.norm(bc)
    if norm < 1e-6:
        return np.nan
    return float(np.degrees(np.arccos(np.clip(np.dot(ba, bc)/norm, -1, 1))))


OCCLUDED_CONF = 0.20


def posture_details(kpts):
    """Retourne (posture, motif). Ajoute deux règles aux angles des genoux V3 :
    - angle tronc-cuisse (épaule-hanche-genou) quand les chevilles sont cachées ;
    - jambes masquées (genoux et chevilles invisibles, hanches et épaules visibles) :
      cas typique d'un client assis derrière une table. Marqué comme déduit."""
    base = classify_posture(kpts)
    if base != "Incertaine":
        return base, "genoux"
    thigh = []
    for sh, hip, knee in [(5,11,13), (6,12,14)]:
        idx = [sh, hip, knee]
        if np.min(kpts[idx,2]) < KP_CONF:
            continue
        angle = calculate_angle(*kpts[idx,:2])
        if np.isfinite(angle):
            thigh.append(angle)
    if thigh and all(a <= 115 for a in thigh):
        return "Assise", "tronc-cuisse"
    if thigh and all(a >= 160 for a in thigh):
        return "Debout", "tronc-cuisse"
    upper_ok = np.max(kpts[[5,6],2]) >= KP_CONF and np.max(kpts[[11,12],2]) >= 0.30
    legs_hidden = np.max(kpts[[13,14,15,16],2]) < OCCLUDED_CONF
    if upper_ok and legs_hidden:
        return "Assise", "jambes masquées"
    return "Incertaine", "points insuffisants"


def classify_posture(kpts):
    angles = []
    for hip, knee, ankle in [(11,13,15), (12,14,16)]:
        idx = [hip, knee, ankle]
        if np.min(kpts[idx,2]) < KP_CONF:
            continue
        angle = calculate_angle(*kpts[idx,:2])
        if np.isfinite(angle):
            angles.append(angle)
    if angles and all(a <= 120 for a in angles):
        return "Assise"
    if angles and all(a >= 150 for a in angles):
        return "Debout"
    return "Incertaine"


def same_person(a, b):
    # Filtre conservateur : fort recouvrement + proximité des mêmes points du haut du corps.
    x1,y1,x2,y2 = a["box"]
    u1,v1,u2,v2 = b["box"]
    inter = max(0,min(x2,u2)-max(x1,u1))*max(0,min(y2,v2)-max(y1,v1))
    area = min((x2-x1)*(y2-y1), (u2-u1)*(v2-v1))
    if area <= 0 or inter/area < 0.65:
        return False
    ka,kb = a["kpts"], b["kpts"]
    idx = np.array([0,1,2,3,4,5,6])
    valid = (ka[idx,2]>=KP_CONF) & (kb[idx,2]>=KP_CONF)
    if valid.sum() < 3:
        return False
    scale = max(1.0, min(y2-y1,v2-v1))
    distances = np.linalg.norm(ka[idx[valid],:2]-kb[idx[valid],:2],axis=1)/scale
    return bool(np.median(distances) < 0.10 and np.max(distances) < 0.20)


