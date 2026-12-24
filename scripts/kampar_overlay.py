"""Build staff-only Kampar tables. Run with an isolated working directory."""
import json, shapefile, shapely as s, numpy as np, pyproj, sys
from shapely.geometry import shape,box
from collections import defaultdict
from pathlib import Path
project=pyproj.Transformer.from_crs(4326,6933,always_xy=True).transform
def area(g):
 return s.area(s.transform(g,project,interleaved=False))/10000
def fix(g):
 if not g.is_valid:g=s.make_valid(g)
 if g.geom_type=='GeometryCollection':return s.union_all([a for a in g.geoms if a.geom_type in ('Polygon','MultiPolygon')])
 return g
polys=[];years=[];base=[]
for y in range(2021,2026):
 with shapefile.Reader('Kampar_HP_%d.zip'%y) as rd:
  assert len(rd)>0
  base.append(sum(a.LUAS_HA for a in rd.iterRecords()))
  for a in rd.iterShapes():
   polys.append(shape(a.__geo_interface__));years.append(y-2021)
polys=np.array(polys);years=np.array(years);tree=s.STRtree(polys)
def sums(i,g):return np.bincount(years[i],weights=area(g),minlength=5)
assert np.allclose(sums(np.arange(len(polys)),polys),base,atol=.002)
bounds=box(*s.total_bounds(polys))
layers={}
def build(title,file,keys,admin=False):
 groups=defaultdict(list)
 for f in json.load(open(file))['features']:
  p=f.get('properties') or {}
  if not f.get('geometry'):continue
  if admin and 'Kampar' not in str(p.get('WADMKK')):continue
  g=shape(f['geometry'])
  if not bounds.intersects(g):continue
  g=fix(fix(g).intersection(bounds))
  if g.area<=0:continue
  name=' · '.join(str(p.get(k) or '').strip() for k in keys if p.get(k)) or 'Tanpa keterangan'
  if admin and p['WADMKK']!='Kampar':name+=' ('+p['WADMKK']+')'
  groups[name].append(g)
 if not groups:raise ValueError(title+' empty reference')
 entries=[];covered={}
 for name,gs in groups.items():
  g=fix(s.union_all(gs))
  s.prepare(g)
  i=tree.query(g,predicate='intersects')
  if not len(i):continue
  clipped=polys[i].copy()
  edge=~s.contains(g,clipped)
  clipped[edge]=s.intersection(clipped[edge],g)
  a=sums(i,clipped)
  if sum(a)<1e-9:continue
  entries.append([name,*a])
  for j,h in zip(i,clipped):
   covered[j]=s.union(covered[j],h) if j in covered else h
 unique=sums(np.array(list(covered),dtype=int),np.array(list(covered.values()),dtype=object)) if covered else np.zeros(5)
 assert np.all(unique<=np.array(base)+.003)
 layers[title]=dict(rows=sorted(entries,key=lambda a:-sum(a[1:])),unique=unique.tolist(),excess=np.maximum(0,sum((np.array(e[1:]) for e in entries),np.zeros(5))-unique).tolist())
 print(title,'OK',flush=True)
v='batas_administrasi_desa_riau.json'
build('Desa',v,['WADMKD','WADMKC'],True)
build('Kecamatan',v,['WADMKC'],True)
build('Kawasan hutan','kawasan_hutan_sk_903.json',['fungsi'])
build('Gambut','Gambut_BBSDLP_2019.json',['KELAS_GBT','KETEBALAN'])
if '--local' not in sys.argv:
 build('PBPH','pbph.json',['NAMOBJ','NO_SK'])
 build('Perkebunan sawit','rspo.json',['PO_COMPANY','Parent'])
 build('Perhutanan sosial','ps.json',['NAMA_HKM','NAMA_DESA','NO_IUPHKM'])
import zipfile
with zipfile.ZipFile('adm.zip') as z:
 boundary,=[f['geometry'] for f in json.loads(z.read(z.namelist()[0]))['features'] if f['properties']['GID_2']=='IDN.24.5_1']
assert shape(boundary).is_valid and shape(boundary).buffer(1e-8).covers(bounds.centroid)
json.dump(dict(base=base,layers=layers,boundary=boundary),open('summary.json','w'),allow_nan=False)
