import {change,polygon,today} from '../desa/harapan-jaya/services.mjs'
import assert from 'node:assert/strict'
import layers from '../desa/harapan-jaya/layers.json' with {type:'json'}
const d={people:[],families:[],date:'2014-01-09'}
const v={kind:'Kelahiran',nama:'Contoh',lahir:today(),date:today(),nik:'0'.repeat(16),no:'1'.repeat(16),dusun:'2',newKK:true}
const a=change(d,v),person=a.people[0].id
assert.equal(d.people.length,0)
assert.equal(a.families.length,1)
assert.throws(()=>change(a,v))
const b=change(a,{...v,kind:'Datang',nik:'2'.repeat(16)})
assert.equal(b.families.length,1)
assert.equal(b.people.length,2)
const c=change(b,{...v,person,kind:'Perbaikan',nama:'Baru'})
assert.equal(c.people[0].nama,'Baru')
const e=change(c,{...v,person,kind:'Pindah dusun',no:'3'.repeat(16),dusun:'1'})
assert.equal(e.people[0].dusun,'1')
const g=change(e,{...v,person,kind:'Surat',number:'A',purpose:'Contoh'})
assert.equal(g.letters.length,1)
assert.throws(()=>polygon('0 0\n1 1\n2 2',layers.dusun))
const ring=polygon('102.7848 -0.453\n102.7849 -0.453\n102.7848 -0.4531',layers.dusun)
assert.equal(ring.length,4)
const h=change(g,{...v,person,kind:'Bidang',ring,number:'B',area:100})
assert.equal(h.plots.length,1)
for(const kind of ['Pindah keluar','Meninggal']){
 const out=change(h,{...v,person,kind})
 assert.equal(out.people[0].out.kind,kind)
 assert.throws(()=>change(out,{...v,person,kind}))
}