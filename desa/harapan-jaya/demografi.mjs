// Kode kategori mengikuti tabel referensi SID Harapan Jaya, 9 Januari 2014.
export const labels={"pendidikan_terakhir":{"1":"BELUM MASUK TK/KELOMPOK BERMAIN","2":"SEDANG TK/KELOMPOK BERMAIN","3":"TIDAK PERNAH SEKOLAH","4":"SEDANG SD/SEDERAJAT","5":"TAMAT SD/SEDERAJAT","6":"TIDAK TAMAT SD/SEDERAJAT","7":"SEDANG SLTP/SEDERAJAT","8":"TAMAT SLTP/SEDERAJAT","9":"SEDANG SLTA/SEDERAJAT","10":"TAMAT SLTA/SEDERAJAT","11":"SEDANG  D-1/SEDERAJAT","12":"TAMAT D-1/SEDERAJAT","13":"SEDANG D-2/SEDERAJAT","14":"TAMAT D-2/SEDERAJAT","15":"SEDANG D-3/SEDERAJAT","16":"TAMAT D-3/SEDERAJAT","17":"SEDANG  S-1/SEDERAJAT","18":"TAMAT S-1/SEDERAJAT","19":"SEDANG S-2/SEDERAJAT","20":"TAMAT S-2/SEDERAJAT","21":"SEDANG S-3/SEDERAJAT","22":"TAMAT S-3/SEDERAJAT","23":"SEDANG SLB A/SEDERAJAT","24":"TAMAT SLB A/SEDERAJAT","25":"SEDANG SLB B/SEDERAJAT","26":"TAMAT SLB B /SEDERAJAT","27":"SEDANG SLB C/SEDERAJAT","28":"TAMAT SLB C/SEDERAJAT","29":"TIDAK DAPAT MEMBACA DAN MENULIS HURUF LATIN/ARAB","30":"TIDAK SEDANG SEKOLAH"},"usaha":{"1":"BELUM/TIDAK BEKERJA","2":"MENGURUS RUMAH TANGGA","3":"PELAJAR/MAHASISWA","4":"PENSIUNAN","5":"PEGAWAI NEGERI SIPIL (PNS)","6":"TENTARA NASIONAL INDONESIA (TNI)","7":"KEPOLISIAN RI","8":"PERDAGANGAN","9":"PETANI/PEKEBUN","10":"PETERNAK","11":"NELAYAN/PERIKANAN","12":"INDUSTRI","13":"KONSTRUKSI","14":"TRANSPORTASI","15":"KARYAWAN SWASTA","16":"KARYAWAN BUMN","17":"KARYAWAN HONORER","18":"BURUH HARIAN LEPAS","19":"BURUH TANI/PERKEBUNAN","20":"BURUH NELAYAN/PERIKANAN","21":"BURUH PETERNAKAN","22":"PEMBANTU RUMAH TANGGA","23":"TUKANG CUKUR","24":"TUKANG BATU","25":"TUKANG LISTRIK","26":"TUKANG KAYU","27":"TUKANG SOL SEPATU","28":"TUKANG LAS/PANDAI BESI","29":"TUKANG JAIT","30":"TUKANG GIGI","31":"PENATA RIAS","32":"PENATA BUSANA","33":"PENATA RAMBUT","34":"MEKANIK","35":"SENIMAN","36":"TABIB","37":"PARAJI","38":"PERANCANG BUSANA","39":"PENTERJEMAH","40":"IMAM MASJID","41":"PENDETA","42":"PASTOR","43":"WARTAWAN","44":"USTADZ/MUBALIGH","45":"JURU MASAK","46":"PROMOTOR ACARA","47":"ANGGOTA DPR RI","48":"ANGGOTA DPD","49":"ANGGOTA BPK","50":"PRESIDEN","51":"WAKIL PRESIDEN","52":"ANGGOTA MAHKAMAH KONSTITUSI","53":"DUTA BESAR","54":"GUBERNUR","55":"WAKIL GUBERNUR","56":"BUPATI","57":"WAKIL BUPATI","58":"WALIKOTA","59":"WAKIL WALIKOTA","60":"ANGGOTA DPRD PROP","61":"ANGGOTA DPRD KAB. KOTA","62":"DOSEN","63":"GURU","64":"PILOT","65":"PENGACARA","66":"NOTARIS","67":"ARSITEK","68":"AKUNTAN","69":"KONSULTAN","70":"DOKTER","71":"BIDAN","72":"PERAWAT","73":"APOTEKER","74":"PSIKIATER/PSIKOLOG","75":"PENYIAR TELEVISI","76":"PENYIAR RADIO","77":"PELAUT","78":"PENELITI","79":"SOPIR","80":"PIALANG","81":"PARANORMAL","82":"PEDAGANG","83":"PERANGKAT DESA","84":"KEPALA DESA","85":"BIARAWATI","86":"WIRASWASTA"},"agama":{"1":"ISLAM","2":"KATOLIK","3":"PROTESTAN","4":"HINDU","5":"BUDHA","6":"KONGUCHU","7":"ALIRAN KEPERCAYAAN KEPADA TUHAN YME","8":"ALIRAN KEPERCAYAAN LAINNYA"},"status_kawin":{"1":"BELUM KAWIN","2":"KAWIN","3":"CERAI HIDUP","4":"CERAI MATI","5":"TIDAK KAWIN"}}
export const titles={age:'Kelompok umur',sex:'Jenis kelamin',pendidikan_terakhir:'Pendidikan',usaha:'Pekerjaan',agama:'Agama',status_kawin:'Status perkawinan'}
const ageLabels=['0–4 tahun','5–14 tahun','15–24 tahun','25–44 tahun','45–59 tahun','60 tahun ke atas']
const keys={...labels,sex:{1:'Laki-laki',2:'Perempuan'},age:Object.fromEntries(ageLabels.map((name,i)=>[i+1,name]))}
export function ageYears(birth,asOf){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||!Number.isFinite(Date.parse(birth))||new Date(birth).toISOString().slice(0,10)!==birth||birth>asOf)return null
 const years=Number(asOf.slice(0,4))-Number(birth.slice(0,4))-Number(asOf.slice(5)<birth.slice(5))
 return years>120?null:years
}
export function ageCode(birth,asOf){
 const years=ageYears(birth,asOf)
 return years===null?0:1+[5,15,25,45,60].filter(x=>years>=x).length
}
export function ageText(birth,asOf){
 const age=ageYears(birth,asOf)
 return age===null?'Belum diketahui':age+' tahun · '+ageLabels[ageCode(birth,asOf)-1]
}
export function summarize(people,date){
 const counts=Object.fromEntries(Object.keys(titles).map(k=>[k,{}]))
 for(const p of people)for(const k of Object.keys(titles)){
  const value=k==='age'?ageCode(p.tanggal_lahir,date):p[k]
  const code=Object.hasOwn(keys[k],value)?value:0
  counts[k][code]=(counts[k][code]||0)+1
 }
 return counts
}
export function distribution(parts,key){
 const merged={}
 for(const group of parts)for(const [code,n] of Object.entries(group[key]))merged[code]=(merged[code]||0)+n
 const codes=Object.keys(merged).filter(c=>c!=='0')
 if(key!=='age')codes.sort((a,b)=>merged[b]-merged[a])
 if(merged[0])codes.push('0')
 return codes.map(c=>[keys[key][c]||'Belum tercatat',merged[c]])
}
