"""Détection multi-image des tables et perception des personnes (V3)."""
import cv2
import numpy as np
from .posture import posture_details, same_person, KP_CONF


def video_info(path):
    cap = cv2.VideoCapture(str(path))
    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        ok, img = cap.read()
        if not ok or not np.isfinite(fps) or fps <= 0:
            raise ValueError('Vidéo illisible ou fréquence invalide.')
        h,w = img.shape[:2]
        return dict(fps=float(fps), frames=n, width=w, height=h, duration=n/fps if n>0 else 0), img
    finally:
        cap.release()


def overlap(a,b):
    a,b=np.asarray(a),np.asarray(b)
    inter=np.prod(np.maximum(0,np.minimum(a[2:],b[2:])-np.maximum(a[:2],b[:2])))
    area=np.prod(np.maximum(0,a[2:]-a[:2]))+np.prod(np.maximum(0,b[2:]-b[:2]))-inter
    return float(inter/area) if area>0 else 0.


def containment(a,b):
    """Part de la boîte a contenue dans la boîte b."""
    a,b=np.asarray(a,float),np.asarray(b,float)
    inter=np.prod(np.maximum(0,np.minimum(a[2:],b[2:])-np.maximum(a[:2],b[:2])))
    area=np.prod(np.maximum(0,a[2:]-a[:2]))
    return float(inter/area) if area>0 else 0.


def zone_overlaps(zones,w,h,min_share=.10):
    """Paires de zones dont l'intersection dépasse min_share de la plus petite zone."""
    masks={}
    for z in zones:
        m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[np.asarray(z['polygon'],np.int32)],1); masks[z['table_id']]=m
    ids=list(masks); out=[]
    for i,a in enumerate(ids):
        for b in ids[i+1:]:
            inter=int((masks[a]&masks[b]).sum()); small=min(int(masks[a].sum()),int(masks[b].sum()))
            if small and inter/small>=min_share: out.append((a,b,round(inter/small,2)))
    return out


def detect_tables(path, model, device, imgsz=960, conf=.20, samples=5):
    info,first=video_info(path)
    names=model.names
    labels=names.items() if isinstance(names,dict) else enumerate(names)
    ids=[int(k) for k,v in labels if str(v).lower()=='dining table']
    if not ids: raise ValueError('Le modèle ne contient pas la classe dining table.')
    end=min(max(0,info['frames']-1),round(5*info['fps']))
    indices=sorted(set(np.linspace(0,end,samples).astype(int)))
    clusters=[]; evidence=[]
    cap=cv2.VideoCapture(str(path))
    try:
        for i in indices:
            cap.set(cv2.CAP_PROP_POS_FRAMES,int(i)); ok,img=cap.read()
            if not ok: continue
            result=model.predict(img,classes=ids,imgsz=imgsz,conf=conf,device=device,verbose=False)[0]
            boxes=result.boxes.xyxy.cpu().numpy(); scores=result.boxes.conf.cpu().numpy()
            evidence.append((int(i),boxes.copy(),scores.copy()))
            used=set()
            for j in np.argsort(-scores):
                box=boxes[j]; score=float(scores[j])
                matches=[(overlap(box,c['box']),k) for k,c in enumerate(clusters) if k not in used]
                ov,k=max(matches,default=(0,-1))
                if ov>=.40:
                    c=clusters[k]; c['boxes'].append(box); c['scores'].append(score); c['box']=np.median(c['boxes'],axis=0)
                else:
                    k=len(clusters); clusters.append(dict(box=box,boxes=[box],scores=[score]))
                used.add(k)
    finally: cap.release()
    # Doublons : une proposition contenue à plus de 70 % dans une autre plus fiable est fusionnée.
    clusters.sort(key=lambda c:(-len(c['scores']),-max(c['scores'])))
    kept=[]
    for c in clusters:
        if any(containment(c['box'],k['box'])>=.70 for k in kept): continue
        kept.append(c)
    clusters=kept
    # Les détections ponctuelles sont conservées comme propositions à vérifier.
    clusters.sort(key=lambda c:(round(float((c['box'][1]+c['box'][3])/2)/60),float(c['box'][0])))
    tables=[]
    for k,c in enumerate(clusters,1):
        tables.append(dict(table_id=f'T{k}', box=[float(x) for x in c['box']], score=max(c['scores']), hits=len(c['scores'])))
    return tables,evidence,first,info


def propose_zones(tables,w,h,pad=.35):
    rows=[]
    for t in tables:
        x1,y1,x2,y2=t['box']; dx=(x2-x1)*pad; dy=(y2-y1)*pad
        rows.append(dict(table_id=t['table_id'],x1=max(0,round(x1-dx)),y1=max(0,round(y1-dy)),x2=min(w-1,round(x2+dx)),y2=min(h-1,round(y2+dy))))
    return rows


def validate_zones(zones,w,h):
    if not isinstance(zones,list) or not zones: raise ValueError('Au moins une zone est nécessaire.')
    seen=set(); out=[]
    for z in zones:
        tid=str(z['table_id']).strip()
        if not tid or tid in seen: raise ValueError('Identifiants de table uniques et non vides requis.')
        a=np.asarray(z['polygon'],dtype=float)
        if a.ndim!=2 or a.shape[1]!=2 or len(a)<3 or not np.isfinite(a).all(): raise ValueError(f'Polygone invalide : {tid}')
        if (a<0).any() or (a[:,0]>=w).any() or (a[:,1]>=h).any() or cv2.contourArea(a.astype(np.float32))<25: raise ValueError(f'Zone hors image ou trop petite : {tid}')
        seen.add(tid); out.append(dict(table_id=tid,polygon=a.tolist()))
    return out


def rects_to_zones(rows,w,h):
    zones=[]
    for r in rows:
        a,b,c,d=[float(r[k]) for k in ('x1','y1','x2','y2')]
        if not all(np.isfinite([a,b,c,d])) or a>=c or b>=d: raise ValueError('Coordonnées de rectangle invalides.')
        zones.append(dict(table_id=r['table_id'],polygon=[[a,b],[c,b],[c,d],[a,d]]))
    return validate_zones(zones,w,h)


AMBIGUITY_RATIO = .80


def person_anchor(item):
    """Point d'appui de la personne pour choisir sa table.
    - Assise avec genoux visibles : milieu hanches-genoux (les cuisses pointent vers la table).
    - Hanches visibles : milieu des hanches (pieds souvent cachés ou devant la table voisine).
    - Sinon : milieu du bas de la boîte (règle V3)."""
    kp=item['kpts']; x1,y1,x2,y2=item['box']
    hips=[kp[i,:2] for i in (11,12) if kp[i,2]>=KP_CONF]
    knees=[kp[i,:2] for i in (13,14) if kp[i,2]>=.30]
    if hips and knees and item.get('posture')=='Assise':
        return tuple(float(v) for v in (np.mean(hips,axis=0)+np.mean(knees,axis=0))/2)
    if len(hips)==2:
        return tuple(float(v) for v in np.mean(hips,axis=0))
    return float((x1+x2)/2),float(y2)


def assign_table(anchor,hits,polygons):
    """Une personne dans plusieurs zones superposées est attribuée à la zone où elle est
    la plus « profonde » (distance au bord, normalisée par la taille de la zone) : une zone
    très large qui déborde sur la table voisine ne capte plus ses clients. Ambiguë
    seulement si les deux meilleures zones sont presque à égalité."""
    if not hits: return None,False
    if len(hits)==1: return hits[0],False
    pt=tuple(map(float,anchor)); scores=[]
    for t in hits:
        p=polygons[t]; size=np.sqrt(max(1.,abs(cv2.contourArea(p))))
        scores.append((cv2.pointPolygonTest(p,pt,True)/size,t))
    scores.sort(reverse=True)
    (s1,t1),(s2,_)=scores[0],scores[1]
    if s1<=1e-9 or s2/s1>AMBIGUITY_RATIO: return None,True
    return t1,False


def infer_people(img, model, polygons, device, imgsz=960, conf=.20):
    result=model.predict(img,imgsz=imgsz,conf=conf,device=device,verbose=False)[0]
    if result.keypoints is None or not len(result.boxes): return [],0
    boxes=result.boxes.xyxy.cpu().numpy(); scores=result.boxes.conf.cpu().numpy(); kp=result.keypoints.data.cpu().numpy()
    people=[]
    for i in np.argsort(-scores):
        item={'box':boxes[i],'score':float(scores[i]),'kpts':kp[i]}
        if any(same_person(item,old) for old in people): continue
        item['posture'],item['posture_reason']=posture_details(item['kpts'])
        item['anchor']=person_anchor(item)
        item['hits']=[tid for tid,p in polygons.items() if cv2.pointPolygonTest(p,item['anchor'],False)>=0]
        item['table'],item['ambiguous']=assign_table(item['anchor'],item['hits'],polygons)
        people.append(item)
    return people,len(boxes)-len(people)


def observations(people,polygons,frame,time_s):
    rows=[]
    for tid in polygons:
        matched=[p for p in people if p.get('table')==tid]
        counts={s:sum(p['posture']==s for p in matched) for s in ('Assise','Debout','Incertaine')}
        inferred=sum(p['posture']=='Assise' and p.get('posture_reason')=='jambes masquées' for p in matched)
        rows.append(dict(frame=frame,time_s=time_s,table_id=tid,person_count=len(matched),seated_count=counts['Assise'],standing_count=counts['Debout'],uncertain_count=counts['Incertaine'],seated_inferred_count=inferred,ambiguous=any(p.get('ambiguous') and tid in p['hits'] for p in people)))
    return rows


def draw(img,zones,people=(),states=None,tables=(),timestamp=None):
    canvas=img.copy(); states=states or {}
    for t in tables:
        x1,y1,x2,y2=map(int,t['box']); cv2.rectangle(canvas,(x1,y1),(x2,y2),(255,180,0),2)
        cv2.putText(canvas,f"{t['table_id']} table {t['score']:.2f}",(x1,max(16,y1-6)),0,.48,(255,180,0),2)
    for z in zones:
        tid=z['table_id']; p=np.asarray(z['polygon'],np.int32); r=states.get(tid,{})
        s=r.get('state',''); c={'Occupée':(40,150,255),'Sans client détecté':(90,190,90)}.get(s,(0,200,255))
        cv2.polylines(canvas,[p],True,c,2)
        label={'Occupée':'occupee','Sans client détecté':'sans client','Départ à confirmer':'depart ?','À vérifier':'a verifier'}.get(s,'ROI')
        cv2.putText(canvas,f"{tid} {label} {r.get('person_count','')}"+(' ?' if r.get('uncertain') else ''),tuple(p[0]),0,.52,c,2)
    for p in people:
        x1,y1,x2,y2=map(int,p['box']); c={'Assise':(0,210,0),'Debout':(80,80,230),'Incertaine':(0,165,255)}[p['posture']]
        cv2.rectangle(canvas,(x1,y1),(x2,y2),c,2); cv2.circle(canvas,tuple(map(int,p['anchor'])),4,c,-1)
        label={'Assise':'assise','Debout':'debout','Incertaine':'incertaine'}[p['posture']]
        cv2.putText(canvas,label+(' *' if p.get('posture_reason')=='jambes masquées' else '')+' '+(p.get('table') or '?'),(x1,max(16,y1-5)),0,.48,c,2)
    if timestamp is not None: cv2.putText(canvas,f'TableVision | {timestamp:.2f} s',(12,26),0,.7,(255,255,255),2)
    return canvas
