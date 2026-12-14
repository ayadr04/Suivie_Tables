"""Les interventions humaines ne modifient jamais les prédictions IA."""
from datetime import datetime,timedelta
import sqlite3
import pandas as pd


def connect(path):
    c=sqlite3.connect(path)
    c.execute('CREATE TABLE IF NOT EXISTS corrections (id INTEGER PRIMARY KEY, table_id TEXT NOT NULL, video_time REAL NOT NULL, ai_state TEXT NOT NULL, corrected_state TEXT NOT NULL, corrected_count INTEGER, reason TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)')
    c.execute('CREATE TABLE IF NOT EXISTS reservations (id INTEGER PRIMARY KEY, table_id TEXT NOT NULL, starts TEXT NOT NULL, ends TEXT NOT NULL, guests INTEGER NOT NULL, note TEXT, status TEXT NOT NULL DEFAULT "active", created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)')
    c.commit(); return c


def correct(path,tid,t,ai,state,count,reason):
    if not reason.strip(): raise ValueError('Indiquer la raison de la correction.')
    with connect(path) as c:
        c.execute('INSERT INTO corrections(table_id,video_time,ai_state,corrected_state,corrected_count,reason) VALUES (?,?,?,?,?,?)',(tid,float(t),ai,state,None if count is None else int(count),reason.strip()))


def reserve(path,tid,start,duration,guests,note=''):
    if duration<=0 or guests<=0: raise ValueError('Durée et nombre de personnes positifs requis.')
    end=start+timedelta(minutes=duration); a=start.isoformat(timespec='minutes'); b=end.isoformat(timespec='minutes')
    with connect(path) as c:
        c.execute('BEGIN IMMEDIATE')
        clash=c.execute('SELECT id FROM reservations WHERE table_id=? AND status="active" AND starts<? AND ends>?',(tid,b,a)).fetchone()
        if clash: raise ValueError('Cette table est déjà réservée pendant ce créneau.')
        c.execute('INSERT INTO reservations(table_id,starts,ends,guests,note) VALUES (?,?,?,?,?)',(tid,a,b,guests,note))


def cancel(path,rid):
    with connect(path) as c: c.execute('UPDATE reservations SET status="annulée" WHERE id=?',(int(rid),))


def logs(path):
    with connect(path) as c:
        return (pd.read_sql_query('SELECT * FROM corrections ORDER BY id DESC',c),pd.read_sql_query('SELECT * FROM reservations ORDER BY starts',c))
