from datetime import datetime
from types import SimpleNamespace
import cv2
import numpy as np
import pandas as pd
import pytest
from src.vision import detect_tables, validate_zones, rects_to_zones, observations
from src.state_machine_v4 import run_fsm_v4
from src.management import reserve,cancel,correct,logs
from src.pipeline import analyze

class Array:
    def __init__(self,a): self.a=np.asarray(a)
    def cpu(self): return self
    def numpy(self): return self.a
class Boxes:
    def __init__(self,boxes): self.xyxy=Array(np.array(boxes).reshape(-1,4)); self.conf=Array([.9]*len(boxes))
    def __len__(self): return len(self.conf.a)
class FakeTable:
    names={60:'dining table'}
    def predict(self,*a,**kw): return [SimpleNamespace(boxes=Boxes([[30,20,75,55],[90,20,125,55]]))]
class FakePose:
    def predict(self,*a,**kw):
        kp=np.zeros((1,17,3)); kp[0,[11,13,15]]=[[40,30,.9],[55,30,.9],[55,50,.9]]
        return [SimpleNamespace(boxes=Boxes([[32,15,70,55]]),keypoints=SimpleNamespace(data=Array(kp)))]
@pytest.fixture
def video(tmp_path):
    p=tmp_path/'demo.mp4'; w=cv2.VideoWriter(str(p),cv2.VideoWriter_fourcc(*'mp4v'),10,(160,100))
    assert w.isOpened()
    for i in range(70): w.write(np.zeros((100,160,3),np.uint8))
    w.release(); return p

def test_detection(video):
    tables,evidence,im,info=detect_tables(video,FakeTable(),'cpu')
    assert len(tables)==2 and all(t['hits']==5 for t in tables)
    assert info['width']==160 and len(evidence)==5

def test_analysis(video,tmp_path):
    zones=rects_to_zones([dict(table_id='T1',x1=20,y1=10,x2=80,y2=80),dict(table_id='T2',x1=90,y1=10,x2=150,y2=80)],160,100)
    folder=tmp_path/'run'; meta=analyze(video,folder,zones,FakePose(),'cpu',target_fps=5)
    assert meta['processed_frames']==35
    states=pd.read_csv(folder/'states.csv'); last=states.groupby('table_id').tail(1).set_index('table_id')
    assert last.loc['T1','state']=='Occupée'; assert last.loc['T2','state']=='Sans client détecté'
    assert (folder/'annotated.mp4').stat().st_size>0 and (folder/'analysis.db').exists()

def test_management(tmp_path):
    p=tmp_path/'db.sqlite'; start=datetime(2030,1,1,19,0)
    reserve(p,'T1',start,90,2)
    with pytest.raises(ValueError): reserve(p,'T1',start,30,2)
    reserve(p,'T2',start,30,4); cancel(p,1); reserve(p,'T1',start,30,2)
    correct(p,'T1',4.0,'À vérifier','Occupée',2,'Vérification manuelle')
    a,b=logs(p); assert len(a)==1 and len(b)==3 and b.status.eq('active').sum()==2

def test_invalid_zones():
    with pytest.raises(ValueError): rects_to_zones([dict(table_id='T1',x1=30,y1=20,x2=10,y2=30)],160,100)
    with pytest.raises(ValueError): validate_zones([dict(table_id='T1',polygon=[[0,0],[200,0],[200,10]])],160,100)

@pytest.mark.parametrize('kind,expected', [('empty','Sans client détecté'),('standing','À vérifier'),('seated','Occupée'),('unknown','À vérifier'),('departure','Sans client détecté'),('brief_gap','Occupée')])
def test_fsm(kind,expected):
    n=140;s=np.zeros(n,int);d=s.copy();u=s.copy()
    if kind=='standing': d[:]=1
    if kind=='seated': s[:]=1;u[:]=2
    if kind=='unknown': u[:]=1
    if kind=='departure': s[:40]=1
    if kind=='brief_gap': s[:130]=1
    g=pd.DataFrame(dict(frame=range(n),time_s=np.arange(n)/10,table_id='T1',person_count=s+d+u,seated_count=s,standing_count=d,uncertain_count=u,ambiguous=False))
    assert run_fsm_v4(g).iloc[-1].state==expected


# --- Améliorations après le premier test réel (zones superposées, jambes masquées) ---
from src.vision import assign_table, zone_overlaps, infer_people
from src.posture import posture_details

class DupTable:
    names={60:'dining table'}
    def predict(self,*a,**kw): return [SimpleNamespace(boxes=Boxes([[30,20,75,55],[32,22,70,35]]))]

def test_duplicate_table_merged(video):
    tables,*_=detect_tables(video,DupTable(),'cpu')
    assert len(tables)==1

def test_overlapping_zones_assign_to_deepest():
    P={'A':np.array([[0,0],[100,0],[100,100],[0,100]],np.float32),'B':np.array([[90,0],[160,0],[160,100],[90,100]],np.float32)}
    # (95,50) : 5 px du bord dans A (taille 100) et dans B (taille ~84) -> égalité, ambiguë
    assert assign_table((95,50),['A','B'],P)==(None,True)
    # (91,20) : 1 px dans B contre 9 px dans A -> A
    assert assign_table((91,20),['A','B'],P)==('A',False)
    assert assign_table((120,50),['B'],P)==('B',False)
    assert zone_overlaps([dict(table_id=k,polygon=v.tolist()) for k,v in P.items()],170,110)

def test_hidden_legs_seated():
    kp=np.zeros((17,3)); kp[[5,6,11,12],2]=.9
    kp[5,:2]=[40,10]; kp[6,:2]=[60,10]; kp[11,:2]=[42,40]; kp[12,:2]=[58,40]
    assert posture_details(kp)==('Assise','jambes masquées')
    kp[[11,12],2]=.1
    assert posture_details(kp)[0]=='Incertaine'

def test_seated_not_erased_by_neighbour_ambiguity():
    n=60; g=pd.DataFrame(dict(frame=range(n),time_s=np.arange(n)/10,table_id='T1',person_count=1,seated_count=1,standing_count=0,uncertain_count=0,ambiguous=True))
    assert run_fsm_v4(g).iloc[-1].state=='Occupée'

def test_inferred_seated_flagged_uncertain():
    n=60; g=pd.DataFrame(dict(frame=range(n),time_s=np.arange(n)/10,table_id='T1',person_count=1,seated_count=1,seated_inferred_count=1,standing_count=0,uncertain_count=0,ambiguous=False))
    last=run_fsm_v4(g).iloc[-1]; assert last.state=='Occupée' and bool(last.uncertain)
