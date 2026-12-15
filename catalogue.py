"""Refresh IUBDC's search index using the two public motion browsers."""
from pathlib import Path
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import gzip, json, re, hashlib, time, html, sys
from datetime import date
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

root=Path(__file__).parent
work=root/"work"
work.mkdir(exist_ok=True)
public=root/"public"/"library"
public.mkdir(exist_ok=True)
def session():
    client=requests.Session()
    client.mount("https://",HTTPAdapter(max_retries=Retry(total=4,backoff_factor=2,status_forcelist=[429,500,502,503,504],allowed_methods=["POST","GET"])))
    return client

def collect(source):
    client=session()
    limit=1000
    rows={}
    if source=="hello":
        page=client.get("https://hellomotions.org/",timeout=30)
        if page.status_code==403:
            import subprocess
            page_text=subprocess.check_output(["curl.exe" if sys.platform=="win32" else "curl","-fsS","https://hellomotions.org/"]).decode()
        else:
            page.raise_for_status()
            page_text=page.text
        url,key=[re.search(r'const supabase'+s+r' = .([^\s;]+).;',page_text)[1] for s in ['Url','Key']]
        if not re.fullmatch(r'https://[a-z0-9]+\.supabase\.co',url): raise ValueError("Review HelloMotions provider")
    else:
        url="https://debatedata.io/api/motion/"
        query=dict(primaryTypes=[],secondaryTypes=[],motionType=[],roundType=[],citiesActivated=[],video=False,sortDate=False,level=[],style=[],searchText='',randomActivated=False,dateRange=[1981,2026],biasMetrics={},difficultyMetrics={},selectedAdjudicators=None)
        total=client.post(url+"get-motions-count",json=query,timeout=50).json()["totalCount"]
    offset=0
    while True:
        if source=="hello":
            r=client.get(url+"/rest/v1/motions",params=dict(select="original_id,slug,motion_text,infoslide,tournament,tab_url,motion_type,date,categories,level,region,style",order="original_id.asc",limit=limit,offset=offset),headers={"apikey":key,"Prefer":"count=exact" if offset==0 else "count=none"},timeout=50)
            r.raise_for_status()
            if offset==0:total=int(r.headers["content-range"].split("/")[-1])
            page=r.json()
        else:
            r=client.post(url+"update-infinite-motions",json=dict(query,pageNumber=offset//limit,pageLimit=limit),timeout=60)
            r.raise_for_status()
            page=r.json()["motions"]
        if not page:break
        if not offset:limit=len(page)
        before=len(rows)
        for item in page:
            uid=item["original_id" if source=="hello" else "id"]
            rows[uid if uid else len(rows)]=item
        offset+=len(page)
        if not before or offset%1500==0 or offset>=total:
            print(source,offset,len(rows),total,flush=True)
        if offset>=total or len(rows)==before:break
        time.sleep(.25)
    if source=="debatedata" and len(rows)<total:
        for page_no in range(1,41):
            block=client.post(url+"update-infinite-motions",json=dict(query,pageNumber=page_no*10-1,pageLimit=101),timeout=60).json()["motions"]
            for item in block: rows[item["id"]]=item
            if len(rows)>=total:break
    (work/(source+".json")).write_text(json.dumps(dict(total=total,rows=list(rows.values()))),encoding="utf8")

if __name__=="__main__" and "--cached" not in sys.argv:
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(collect,["hello","debatedata"]))



def clean(value):
    return " ".join(html.unescape(re.sub(r'<[^>]{1,70}>',' ',str(value or ''))).split())
def token(value):
    s=clean(value).lower().replace('this house','th')
    for long,short in [(' believes that','bt'),(' would','w'),(' prefers','p'),(' regrets','r'),(' supports','s'),(' opposes','o')]:
        if s.startswith('th'+long+' '):s='th'+short+s[2+len(long):]
    return re.sub(r'[\W_]+','',s)

def build():
    index={}
    counts={}
    errors=[]
    for source in ['debatedata','hello']:
        payload=json.loads((work/(source+'.json')).read_text(encoding='utf8'))
        counts[source]=[len(payload['rows']),payload['total']]
        for row in payload['rows']:
            dd=source=='debatedata'
            def get(a,b):return clean(row.get(a if dd else b))
            title=get('Motion','motion_text')
            event=get('Tournament','tournament')
            year=get('Date','date')[:4]
            style=get('Style','style').replace('Australs/Asians','Asians/Australs').replace('Asians/Australa','Asians/Australs')
            topic=row.get('Types' if dd else 'categories') or []
            if not isinstance(topic,list):topic=[]
            if len(title)<5 or not re.search(r'[^\W\d_]',title):
                errors.append([source,title])
                continue
            tags=[clean(t) for t in topic if t and len(t)<48 and not clean(t).isdigit()]
            identity=token(title)+'|'+token(event)+'|'+year
            key=hashlib.sha256(identity.encode()).hexdigest()[:16]
            if key not in index:
                index[key]=[key,title,event,year,style,tags,get("Round",""),get('Level','level'),get('Infoslide','infoslide'),'', '',get('Country','region'),get('MotionType','motion_type')]
            entry=index[key]
            if not entry[8]:entry[8]=get('Infoslide','infoslide')
            entry[5]=list(dict.fromkeys(entry[5]+tags))
            entry[9 if dd else 10]=get('id','slug') or get('id','original_id') or 'archive'
    rows=sorted(index.values(),key=lambda x:x[3],reverse=True)
    topics=Counter(t for x in rows for t in set(x[5]))
    meta=dict(counts=counts,excluded=len(errors),size=len(rows),updated=date.today().isoformat(),topics=dict(topics.most_common(80)))
    print(meta['counts'],len(errors),len(rows),topics.most_common(8))
    (root/'app'/'stats.json').write_text(json.dumps(meta,ensure_ascii=False),encoding='utf8')
    (work/'excluded.json').write_text(json.dumps(errors),encoding='utf8')
    with gzip.open(public/'motions.bin','wt',encoding='utf8',compresslevel=7) as out:
        json.dump(rows,out,separators=(',',':'),ensure_ascii=False)
if __name__=='__main__':build()

