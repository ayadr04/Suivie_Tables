from pathlib import Path
from datetime import datetime, date, time
import hashlib, json, uuid
import cv2
import altair as alt
import pandas as pd
import streamlit as st
from src.vision import video_info, detect_tables, propose_zones, rects_to_zones, validate_zones, draw, zone_overlaps
from src.pipeline import analyze
from src.management import correct, reserve, cancel, logs

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'outputs'; OUT.mkdir(exist_ok=True)
st.set_page_config(page_title='TableVision',page_icon='🍽️',layout='wide')
st.markdown('''<style>
[data-testid="stMetric"]{background:white;padding:14px;border:1px solid #dbe3ed;border-radius:12px}
.tv-head{background:#142c45;color:white;padding:22px 26px;border-radius:14px;margin-bottom:18px}
.tv-head h1{color:white;margin:0;font-size:32px}.tv-head p{color:#d5e2ef;margin:5px 0 0}
</style>''',unsafe_allow_html=True)
st.markdown('<div class="tv-head"><h1>TableVision</h1><p>Vision artificielle · Analyse temporelle · Gestion des tables</p></div>',unsafe_allow_html=True)
st.caption('Prototype en analyse différée — caméra fixe. Les décisions IA ne garantissent ni la propreté ni la disponibilité commerciale.')

@st.cache_resource(show_spinner=False)
def model(name):
    from ultralytics import YOLO
    local=ROOT/'models'/name
    existing=ROOT/name
    return YOLO(str(local if local.is_file() else existing if existing.is_file() else name))

def get_device(choice):
    import torch
    if choice=='CPU': return 'cpu'
    if torch.cuda.is_available(): return 0
    return 'cpu'

def csv_download(label,df,key):
    st.download_button(label,df.to_csv(index=False).encode('utf-8-sig'),file_name=key+'.csv',mime='text/csv',key='dl_'+key)

def read_json(path): return json.loads(path.read_text(encoding='utf-8'))

def save_json(path,data): path.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')

def preview(path,frame):
    cap=cv2.VideoCapture(str(path)); cap.set(cv2.CAP_PROP_POS_FRAMES,int(frame)); ok,img=cap.read(); cap.release()
    return img if ok else None

def occupancy_series(states_df,total_tables):
    """Calcule l'évolution temporelle du taux d'occupation (%) à partir des états validés."""
    series=(
        states_df.assign(occupied=states_df['state'].eq('Occupée').astype(int))
        .groupby('time_s',as_index=False)['occupied']
        .sum()
        .sort_values('time_s')
    )
    series['occupancy_rate']=(series['occupied']/total_tables*100.0) if total_tables else 0.0
    series['rate_label']=series['occupancy_rate'].map(lambda v:f'{v:.1f} %')
    series['occupied_label']=series['occupied'].map(lambda n:f'{int(n)} / {total_tables}')
    return series

def occupancy_chart(series):
    """Construit la courbe en escalier Altair du taux d'occupation des tables."""
    blue='#2563eb'
    base=alt.Chart(series).encode(
        x=alt.X(
            'time_s:Q',
            title='Temps de la vidéo (s)',
            scale=alt.Scale(nice=False),
            axis=alt.Axis(grid=False,labelColor='#475569',titleColor='#182c43'),
        ),
        y=alt.Y(
            'occupancy_rate:Q',
            title="Taux d'occupation (%)",
            scale=alt.Scale(domain=[0,100]),
            axis=alt.Axis(
                values=[0,25,50,75,100],
                labelExpr="datum.value + ' %'",
                grid=True,
                gridColor='#e2e8f0',
                gridDash=[3,3],
                labelColor='#475569',
                titleColor='#182c43',
            ),
        ),
    )
    area=base.mark_area(
        interpolate='step-after',
        color=blue,
        fillOpacity=0.14,
        line={'color':blue,'width':2.5},
    )
    hover=alt.selection_point(
        fields=['time_s'],
        nearest=True,
        on='pointerover',
        empty=False,
        clear='pointerout',
    )
    guide=alt.Chart(series).mark_rule(
        color='#94a3b8',
        strokeDash=[4,4],
        strokeWidth=1,
    ).encode(
        x='time_s:Q',
        opacity=alt.condition(hover,alt.value(1),alt.value(0)),
    )
    point_opacity=alt.value(1) if len(series)==1 else alt.condition(hover,alt.value(1),alt.value(0))
    points=base.mark_circle(color=blue,size=70).encode(opacity=point_opacity)
    hover_target=alt.Chart(series).mark_rule(opacity=0,strokeWidth=14).encode(
        x='time_s:Q',
        tooltip=[
            alt.Tooltip('time_s:Q',title='Temps (s)',format='.2f'),
            alt.Tooltip('rate_label:N',title="Taux d'occupation"),
            alt.Tooltip('occupied_label:N',title='Tables occupées'),
        ],
    ).add_params(hover)
    return alt.layer(area,guide,points,hover_target).properties(height=320).configure_view(strokeWidth=0)

pages=['Nouvelle analyse','Résultats et vidéo','Gestion des tables','Exports']
page=st.sidebar.radio('Navigation',pages)
completed=[p for p in OUT.iterdir() if p.is_dir() and (p/'result.json').is_file() and (p/'states.csv').is_file()]
completed.sort(key=lambda p:p.stat().st_mtime,reverse=True)
active=st.sidebar.selectbox('Analyse enregistrée',completed,format_func=lambda p:f"{read_json(p/'source.json').get('name','Vidéo')} · {p.name}" if (p/'source.json').exists() else p.name,index=0 if completed else None,placeholder='Aucune analyse')
st.sidebar.caption('Les analyses sont enregistrées localement dans outputs/.')
if page=='Nouvelle analyse':
    st.header('1. Importer une vidéo')
    upload=st.file_uploader('Vidéo MP4, AVI, MOV ou MKV',type=['mp4','avi','mov','mkv'])
    if upload is None:
        st.info('Importe une vidéo avec les tables immobiles et une caméra fixe. Une vidéo de 30 à 60 secondes est idéale pour la démonstration.')
        st.stop()
    data=upload.getvalue(); digest=hashlib.sha256(data).hexdigest()
    if st.session_state.get('upload_digest')!=digest:
        st.session_state['upload_digest']=digest; st.session_state['draft_id']=uuid.uuid4().hex[:12]; st.session_state.pop('detection',None); st.session_state.pop('approved',None)
    draft=OUT/('draft_'+st.session_state['draft_id']); draft.mkdir(exist_ok=True)
    source=draft/('source'+Path(upload.name).suffix.lower())
    if not source.exists(): source.write_bytes(data)
    try: info,first=video_info(source)
    except Exception as e: st.error(str(e)); st.stop()
    cols=st.columns(3); cols[0].metric('Durée',f"{info['duration']:.1f} s"); cols[1].metric('Résolution',f"{info['width']} × {info['height']}"); cols[2].metric('FPS',f"{info['fps']:.1f}")
    st.image(first,channels='BGR',caption='Première image de la vidéo',use_container_width=True)
    with st.expander('Paramètres de calcul'):
        device_choice=st.selectbox('Calcul',['Automatique (GPU si disponible)','CPU']); device=get_device(device_choice)
        imgsz=st.selectbox('Résolution YOLO',[640,768,960],index=2)
        pose_conf=st.slider('Confiance personnes',.10,.60,.20,.05)
        table_conf=st.slider('Confiance tables',.10,.70,.20,.05)
        target_fps=st.selectbox('Images analysées par seconde (cible)',[5,10,15],index=1)
        st.caption(f'Appareil : {device}. 5 FPS = mode rapide, à revalider ; 10 FPS correspond à la V3/V4 étudiée.')
    st.header('2. Reconnaître les tables')
    if st.button('Détecter automatiquement les tables',type='primary'):
        try:
            with st.spinner('YOLO11n analyse plusieurs images de référence…'):
                tables,evidence,_,_=detect_tables(source,model('yolo11n.pt'),device,imgsz,table_conf)
            st.session_state['detection']=(tables,evidence); st.session_state.pop('approved',None)
            st.session_state['edit_version']=uuid.uuid4().hex[:8]
        except Exception as e: st.error(f'Détection non terminée : {e}')
    tables,evidence=st.session_state.get('detection',([],[]))
    if 'detection' in st.session_state:
        st.write(f'**{len(tables)} proposition(s) de table** — à valider.')
        if tables:
            st.image(draw(first,[],tables=tables),channels='BGR',caption='Boîtes consolidées à partir des images de référence (pas une détection directe de cette seule image).',use_container_width=True)
            st.dataframe(pd.DataFrame([dict(table=t['table_id'],confiance=round(t['score'],3),images=t['hits']) for t in tables]),hide_index=True,use_container_width=True)
        if evidence:
            with st.expander('Vérifier les détections brutes sur les images'):
                for frame,boxes,scores in evidence:
                    im=preview(source,frame)
                    if im is None: continue
                    for box,score in zip(boxes,scores):
                        x1,y1,x2,y2=map(int,box); cv2.rectangle(im,(x1,y1),(x2,y2),(255,180,0),2); cv2.putText(im,f'table {score:.2f}',(x1,max(15,y1-4)),0,.5,(255,180,0),2)
                    st.image(im,channels='BGR',caption=f'{frame/info["fps"]:.2f} s — {len(boxes)} détection(s)',use_container_width=True)
        if not tables: st.warning('Aucune table détectée : configure les zones manuellement ou importe un JSON.')
    st.header('3. Valider les zones de sièges')
    st.caption('Les rectangles proposés sont élargis autour des tables. Ajuste les limites afin de couvrir les sièges sans inclure les passages. Des zones superposées entraînent des associations ambiguës.')
    method=st.radio('Configuration des ROI',['Rectangles automatiques ou manuels','Importer des polygones JSON'],horizontal=True)
    zones=None
    if method.startswith('Rectangles'):
        pad=st.slider('Élargissement des zones autour des tables',0.,.80,.15,.05)
        defaults=propose_zones(tables,info['width'],info['height'],pad)
        df=pd.DataFrame(defaults,columns=['table_id','x1','y1','x2','y2']).astype({'table_id':'str','x1':'float64','y1':'float64','x2':'float64','y2':'float64'})
        if not len(df): st.caption('Ajoute une ligne par table avec les coordonnées en pixels, ou importe un fichier JSON.')
        edited=st.data_editor(df,num_rows='dynamic',hide_index=True,use_container_width=True,key=f"edit_{digest[:10]}_{st.session_state.get('edit_version','0')}_{pad}",column_config={k:st.column_config.NumberColumn(k,min_value=0,step=1) for k in ['x1','y1','x2','y2']})
        if len(edited):
            try: zones=rects_to_zones(edited.to_dict('records'),info['width'],info['height'])
            except Exception as e: st.warning(str(e))
    else:
        zonefile=st.file_uploader('Fichier zones.json existant (même caméra, même résolution)',type=['json'])
        st.caption('config/zones_demo.json correspond à la vidéo de développement de six tables (1280×720). config/zones_restaurant_demo.json correspond à la vidéo restaurant_demo.mp4 (596×336) du premier test.')
        if zonefile:
            try: zones=validate_zones(json.loads(zonefile.getvalue().decode('utf-8-sig')),info['width'],info['height'])
            except Exception as e: st.error(str(e))
    if zones:
        st.image(draw(first,zones),channels='BGR',caption='Zones réellement utilisées pour l’analyse',use_container_width=True)
        clashes=zone_overlaps(zones,info['width'],info['height'])
        if clashes:
            st.warning('Zones superposées (part de la plus petite zone) : '+', '.join(f'{a}/{b} {int(100*r)} %' for a,b,r in clashes)+'. Une personne dans deux zones est attribuée à la zone où elle est le plus au centre ; si les deux sont à égalité, elle n’est comptée nulle part. Resserre ces zones (une zone = une table et ses chaises) et supprime les doublons.')
        st.download_button('Télécharger ces zones JSON',json.dumps(zones,ensure_ascii=False,indent=2).encode(),file_name='zones.json',mime='application/json')
    confirmed=st.checkbox('Je confirme les zones et le cadrage fixe de cette vidéo',value=False)
    st.header('4. Analyser les personnes et les états')
    st.caption('YOLO11n-Pose + filtrage des doublons + point d’appui hanches/cuisses + attribution à une seule table + FSM V4 (3 s / 70 %, absence 5 s ou 8 s après occupation). Une posture « assise * » est déduite de jambes masquées par la table.')
    if st.button('Lancer l’analyse complète',type='primary',disabled=not(zones and confirmed)):
        run=OUT/(datetime.now().strftime('%Y%m%d_%H%M%S')+'_'+uuid.uuid4().hex[:6]); run.mkdir()
        run_source=run/source.name
        import shutil
        shutil.copyfile(source,run_source)
        save_json(run/'source.json',{'name':upload.name,'file':run_source.name,'sha256':digest})
        save_json(run/'table_proposals.json',tables)
        bar=st.progress(0.,text='Chargement du modèle Pose')
        try:
            meta=analyze(run_source,run,zones,model('yolo11n-pose.pt'),device,imgsz,pose_conf,target_fps,lambda p,m:bar.progress(float(min(1,max(0,p))),text=m))
            st.success(f"Analyse enregistrée : {run.name}. {meta['processed_frames']} images traitées.")
            st.info('Sélectionne Résultats et vidéo dans la navigation, puis cette analyse. Les CSV sont disponibles dans Exports.')
            if meta['codec']=='h264': st.video(str(run/'annotated.mp4'))
            else: st.warning('Codec navigateur indisponible : la vidéo annotée reste téléchargeable.')
        except Exception as e:
            st.error(f'Analyse interrompue : {e}'); st.caption('Les analyses précédentes restent intactes. Aucun résultat incomplet ne sera proposé dans la liste.')
    st.stop()

if active is None:
    st.info('Importe et analyse d’abord une vidéo dans Nouvelle analyse.'); st.stop()
meta=read_json(active/'result.json'); zones=read_json(active/'zones.json'); states=pd.read_csv(active/'states.csv'); events=pd.read_csv(active/'events.csv'); obs=pd.read_csv(active/'observations.csv'); db=active/'analysis.db'
for c in ('uncertain','posture_uncertain','ambiguous'):
    if c in states: states[c]=states[c].astype(str).str.lower().isin(['true','1','1.0'])
corrections,reservations=logs(db)
latest=states.sort_values(['time_s','table_id']).groupby('table_id').tail(1).sort_values('table_id')
tids=latest.table_id.tolist()
if page=='Résultats et vidéo':
    st.header('Analyse du restaurant')
    st.caption(f"{meta['processed_frames']} images · {meta['effective_fps']:.2f} FPS analysés · {meta['seconds_processing']:.1f} s de traitement (inclut annotation et export)")
    k=st.columns(4); k[0].metric('Tables',len(tids)); k[1].metric('Occupées',int(latest.state.eq('Occupée').sum())); k[2].metric('Sans client détecté',int(latest.state.eq('Sans client détecté').sum())); k[3].metric('Personnes associées',int(latest.person_count.sum()))
    st.subheader('Vidéo annotée')
    if meta['codec']=='h264': st.video(str(active/'annotated.mp4'))
    else: st.warning('MP4V : lecture dans le navigateur non garantie. Télécharger la vidéo depuis Exports.')
    st.caption('Boîtes : vert = assise, rouge = debout, orange = posture incertaine. Les ROI et leur état sont superposés. Lecture sans audio, à la cadence échantillonnée.')
    st.subheader('Explorer un instant de la vidéo')
    times=sorted(states.time_s.unique().tolist()); selected=st.select_slider('Temps vidéo (secondes)',options=times,value=times[-1],format_func=lambda x:f'{x:.2f} s') if len(times)>1 else times[0]
    current=states[states.time_s.eq(selected)].sort_values('table_id'); frame=int(current.frame.iloc[0]); src=active/read_json(active/'source.json')['file']; im=preview(src,frame)
    if im is not None: st.image(draw(im,zones,states=current.set_index('table_id').to_dict('index'),timestamp=selected),channels='BGR',caption='États des tables à cet instant',use_container_width=True)
    cards=st.columns(min(3,len(current)))
    for i,r in enumerate(current.itertuples()):
        with cards[i%len(cards)]:
            st.metric(r.table_id,r.state,help='État automatique, distinct de la disponibilité commerciale.')
            st.caption(f'{r.person_count} personne(s) · {r.seated_count} assise(s) · {"À vérifier" if r.uncertain else "Occupation non incertaine"}')
            if r.posture_uncertain: st.caption('Postures partiellement incertaines')
    st.dataframe(current[['table_id','person_count','seated_count','standing_count','uncertain_count','state','uncertain','posture_uncertain']],hide_index=True,use_container_width=True)
    st.subheader("Évolution du taux d'occupation des tables")
    total_tables=len(zones) or len(tids)
    trend=occupancy_series(states,total_tables)
    final_occupied=int(latest.state.eq('Occupée').sum())
    final_rate=(final_occupied/total_tables*100.0) if total_tables else 0.0
    st.metric("Taux d'occupation final",f'{final_rate:.1f} %',help=f'{final_occupied} table(s) occupée(s) sur {total_tables} validée(s)')
    st.caption(f'Formule : (tables classées « Occupée » / {total_tables} tables validées) × 100. Les tables indéterminées sont incluses dans le nombre total de tables, mais pas dans le nombre de tables occupées.')
    st.altair_chart(occupancy_chart(trend),alt="Évolution du taux d'occupation des tables en fonction du temps vidéo")
    st.metric('Incertitude d’occupation sur toutes les observations',f'{states.uncertain.mean()*100:.1f} %'); st.caption('Indicateur interne, pas une mesure d’accuracy. Une évaluation exige des annotations réelles.')
    st.subheader('Historique des changements'); st.dataframe(events[['time_s','table_id','state','person_count','uncertain']],hide_index=True,use_container_width=True)
elif page=='Gestion des tables':
    st.header('Gestion et intervention du manager')
    st.warning('La réservation est une information commerciale indépendante de la vidéo enregistrée. Une table sans client détecté peut être sale ou déjà réservée.')
    management_view=latest[['table_id','state','person_count','uncertain']].rename(columns={'state':'État IA (fin vidéo)'})
    if len(corrections):
        recent=corrections.drop_duplicates('table_id')[['table_id','corrected_state','corrected_count','video_time']].rename(columns={'corrected_state':'Dernier état corrigé','corrected_count':'Comptage corrigé','video_time':'Instant corrigé (s)'})
        management_view=management_view.merge(recent,on='table_id',how='left')
    now=datetime.now().isoformat(timespec='minutes')
    booked=reservations[reservations.status.eq('active') & reservations.starts.le(now) & reservations.ends.gt(now)]
    management_view['Réservation en cours (heure locale)']=management_view.table_id.isin(booked.table_id)
    st.dataframe(management_view,hide_index=True,use_container_width=True)
    st.caption('Les corrections sont liées à un instant vidéo ; elles ne sont pas des prédictions sur les images suivantes.')
    st.subheader('Corriger une observation IA')
    with st.form('correction'):
        tid=st.selectbox('Table',tids); t=st.number_input('Temps vidéo (s)',min_value=0.,max_value=float(meta['last_time']),value=float(meta['last_time']),step=.1)
        corrected=st.selectbox('État corrigé',['Occupée','Sans client détecté','À vérifier','Départ à confirmer','Libre / prête','À débarrasser','Indisponible'])
        use_count=st.checkbox('Corriger aussi le nombre de personnes'); count=st.number_input('Nombre corrigé',min_value=0,value=0,step=1); reason=st.text_input('Motif de la correction')
        submitted=st.form_submit_button('Enregistrer la correction')
    if submitted:
        g=states[states.table_id.eq(tid)]; r=g.loc[(g.time_s-t).abs().idxmin()]
        try: correct(db,tid,r.time_s,r.state,corrected,count if use_count else None,reason); st.success('Correction enregistrée séparément.'); st.rerun()
        except ValueError as e: st.error(str(e))
    st.subheader('Corrections enregistrées')
    if len(corrections):
        st.dataframe(corrections,hide_index=True,use_container_width=True)
        st.caption('Dernière intervention par table (à l’instant vidéo indiqué, sans réécrire les prédictions).')
        st.dataframe(corrections.drop_duplicates('table_id')[['table_id','video_time','ai_state','corrected_state','corrected_count','reason']],hide_index=True,use_container_width=True)
    else: st.info('Aucune correction.')
    st.subheader('Créer une réservation')
    with st.form('reservation'):
        rtid=st.selectbox('Table à réserver',tids); d=st.date_input('Date',value=date.today()); hour=st.time_input('Heure',value=time(19,0)); duration=st.number_input('Durée (minutes)',min_value=15,max_value=720,value=90,step=15); guests=st.number_input('Nombre de convives',min_value=1,value=2,step=1); note=st.text_input('Note facultative (éviter les données personnelles)'); consent=st.checkbox('Je confirme manuellement la disponibilité et la capacité de la table'); submit=st.form_submit_button('Réserver')
    if submit:
        try:
            if not consent: raise ValueError('Confirmer la disponibilité avant de réserver.')
            start=datetime.combine(d,hour)
            if start<datetime.now(): raise ValueError('Choisir un créneau futur.')
            reserve(db,rtid,start,int(duration),int(guests),note); st.success('Réservation enregistrée.'); st.rerun()
        except ValueError as e: st.error(str(e))
    st.dataframe(reservations,hide_index=True,use_container_width=True)
    active_res=reservations[reservations.status.eq('active')]
    if len(active_res):
        rid=st.selectbox('Réservation à annuler',active_res.id.tolist(),format_func=lambda i:f"#{i} — {active_res.loc[active_res.id.eq(i),'table_id'].iloc[0]}")
        if st.button('Annuler la réservation sélectionnée'): cancel(db,rid); st.rerun()
else:
    st.header('Télécharger les résultats')
    for label,df,key in [('Observations brutes',obs,'observations'),('États IA',states,'states'),('État final par table',latest,'tables_finales'),('Transitions',events,'events'),('Corrections du manager',corrections,'corrections'),('Réservations',reservations,'reservations')]: csv_download('Télécharger '+label,df,key)
    st.download_button('Télécharger la vidéo annotée',(active/'annotated.mp4').read_bytes(),file_name='tablevision_annotee.mp4',mime='video/mp4')
    st.download_button('Télécharger les zones JSON',(active/'zones.json').read_bytes(),file_name='zones.json',mime='application/json')
    st.download_button('Télécharger la base SQLite',db.read_bytes(),file_name='tablevision.db',mime='application/octet-stream')
    st.json(meta)
