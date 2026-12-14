from collections import deque
import numpy as np
import pandas as pd

def run_fsm_v4(obs, window_s=3., threshold=.70, empty_s=5., depart_s=8.):
    rows=[]
    for tid,g in obs.groupby('table_id'):
        g=g.sort_values('time_s')
        diffs=np.diff(g.time_s.to_numpy()); positive=diffs[diffs>0]
        dt=float(np.median(positive)) if len(positive) else .1
        max_gap=max(.25,2.5*dt)
        recent=deque(); first=None; prev=None; empty_since=None; absent_since=None
        occupied_history=False
        for r in g.itertuples(index=False):
            t=float(r.time_s); ambiguous=bool(r.ambiguous)
            if prev is None or t-prev>max_gap:
                recent.clear(); first=t; empty_since=None; absent_since=None
            prev=t
            # Les personnes comptées sont déjà attribuées à une seule table : une personne
            # ambiguë voisine ne doit pas effacer un client assis bien attribué.
            seated=r.seated_count>0
            inferred=int(getattr(r,'seated_inferred_count',0) or 0)
            seated_only_inferred=seated and inferred>=r.seated_count
            possible=r.uncertain_count>0 or ambiguous
            empty=r.person_count==0 and not ambiguous
            recent.append((t,int(seated),int(seated_only_inferred)))
            while recent and recent[0][0]<t-window_s-1e-8:
                recent.popleft()
            full=t-first>=window_s-1e-8 and recent[0][0]<=t-window_s+dt+1e-8
            ratio=sum(v for _,v,_ in recent)/len(recent)
            inferred_share=sum(i for _,_,i in recent)/max(1,sum(v for _,v,_ in recent))
            if empty:
                if empty_since is None: empty_since=t
            else: empty_since=None
            if seated or possible: absent_since=None
            elif absent_since is None: absent_since=t
            supported=full and ratio>=threshold and seated
            empty_confirmed=empty_since is not None and t-empty_since >= (depart_s if occupied_history else empty_s)-1e-8
            if supported:
                # Occupation déduite surtout de jambes masquées : gardée mais signalée.
                state='Occupée'; uncertain=inferred_share>.5; occupied_history=True
            elif empty_confirmed:
                state='Sans client détecté'; uncertain=False; occupied_history=False
            elif occupied_history:
                state='Départ à confirmer' if absent_since is not None and t-absent_since>=depart_s-1e-8 else 'Occupée'
                uncertain=True
            else:
                state='À vérifier'; uncertain=True
            rec=r._asdict()
            rec.update(state=state,uncertain=uncertain,posture_uncertain=bool(r.uncertain_count>0),
                       presence_ratio=ratio if full else np.nan, readiness='Non évaluée',
                       empty_duration_s=(t-empty_since if empty_since is not None else 0.0))
            rows.append(rec)
    return pd.DataFrame(rows)

