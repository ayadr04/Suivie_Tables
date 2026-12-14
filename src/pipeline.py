"""Analyse d'une vidéo importée : V3 perception + V4 décision, sans notebooks."""
from pathlib import Path
import json, sqlite3, subprocess, time
import cv2
import numpy as np
import pandas as pd
from .vision import video_info, validate_zones, infer_people, observations, draw
from .state_machine_v4 import run_fsm_v4


def analyze(path, folder, zones, model, device, imgsz=960, conf=.20, target_fps=10, progress=lambda p,m: None):
    folder=Path(folder); folder.mkdir(parents=True,exist_ok=True)
    info,_=video_info(path); fps=info['fps']; w,h=info['width'],info['height']
    zones=validate_zones(zones,w,h)
    polygons={z['table_id']:np.array(z['polygon'],np.float32) for z in zones}
    stride=max(1,round(fps/target_fps)); effective=fps/stride
    cap=cv2.VideoCapture(str(path)); rows=[]; people_by_frame={}; frame=-1; removed=0; started=time.monotonic()
    try:
        while True:
            ok,img=cap.read()
            if not ok: break
            frame+=1
            if frame%stride: continue
            people,n=infer_people(img,model,polygons,device,imgsz,conf)
            removed+=n; people_by_frame[frame]=people; rows.extend(observations(people,polygons,frame,frame/fps))
            if len(people_by_frame)%5==0: progress(min(.76,.76*(frame+1)/max(1,info['frames'])),f'Analyse : {frame/fps:.1f} s de vidéo')
    finally: cap.release()
    if not rows: raise ValueError('Aucune observation générée.')
    obs=pd.DataFrame(rows); states=run_fsm_v4(obs).sort_values(['frame','table_id'])
    ordered=states.sort_values(['table_id','time_s']); events=ordered[ordered.state.ne(ordered.groupby('table_id').state.shift())].sort_values(['time_s','table_id'])
    obs.to_csv(folder/'observations.csv',index=False); states.to_csv(folder/'states.csv',index=False); events.to_csv(folder/'events.csv',index=False)
    (folder/'zones.json').write_text(json.dumps(zones,ensure_ascii=False,indent=2),encoding='utf-8')
    states_by_frame={int(i):g.set_index('table_id').to_dict('index') for i,g in states.groupby('frame')}
    tmp=folder/'annotated_raw.mp4'; final=folder/'annotated.mp4'
    writer=cv2.VideoWriter(str(tmp),cv2.VideoWriter_fourcc(*'mp4v'),effective,(w,h))
    if not writer.isOpened(): raise RuntimeError('Impossible de créer la vidéo annotée (codec MP4V).')
    cap=cv2.VideoCapture(str(path)); frame=-1; drawn=0
    try:
        while True:
            ok,img=cap.read()
            if not ok: break
            frame+=1
            if frame not in people_by_frame: continue
            writer.write(draw(img,zones,people_by_frame[frame],states_by_frame[frame],timestamp=frame/fps)); drawn+=1
            if drawn%20==0: progress(.76+.18*drawn/len(people_by_frame),'Création de la vidéo annotée')
    finally: cap.release(); writer.release()
    # H.264 compatible navigateur. Si indisponible, MP4V téléchargeable.
    try:
        import imageio_ffmpeg
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-y','-loglevel','error','-i',str(tmp),'-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',str(final)],check=True,capture_output=True)
        tmp.unlink(); codec='h264'
    except Exception:
        tmp.replace(final); codec='mp4v'
    with sqlite3.connect(folder/'analysis.db') as conn:
        states.to_sql('observations',conn,if_exists='replace',index=False)
        events.to_sql('events',conn,if_exists='replace',index=False)
    meta=dict(info,processed_frames=len(people_by_frame),effective_fps=effective,requested_fps=target_fps,confidence=conf,imgsz=imgsz,device=str(device),duplicates_removed=removed,seconds_processing=round(time.monotonic()-started,2),codec=codec,last_time=float(states.time_s.max()))
    (folder/'result.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
    progress(1.,'Analyse terminée')
    return meta
