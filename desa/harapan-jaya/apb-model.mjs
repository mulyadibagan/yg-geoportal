export const names=['Sungai Makam','Sumber Harum','Tunas Baru','Sukajadi','Lintas dusun','Tingkat desa']
export function amount(v,max=999999999999){
 if(v===''||v==null)return null
 if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0||v>max)throw Error('Nilai rupiah harus berupa bilangan bulat positif atau nol.')
 return v
}
function label(v,n=120){
 if(typeof v!=='string'||!v.trim()||v.length>n||/[<>@]|\b(?:nik|nomor kk)\b|\d{12,}/i.test(v))throw Error('Periksa teks dan hapus data pribadi.')
 return v.trim()
}
export function validate(input,proposals){
 const {period,rows}=input
 if(typeof period!=='string'||!/^20\d\d-(0[1-9]|1[012])$/.test(period)||!Array.isArray(rows)||!rows.length||rows.length>500)throw Error('Pilih bulan dan isi 1–500 baris.')
 const seen=new Set()
 const result=rows.map((r,i)=>{
 try{
 const {dusun,progress,ref}=r
 if(!names.includes(dusun))throw Error('Nama dusun tidak sesuai.')
 const code=label(r.code,45),title=label(r.title),fund=label(r.fund,70),source=label(r.source,200)
 const id=JSON.stringify([code,dusun,fund]).toLowerCase()
 if(seen.has(id))throw Error('Kode, dusun dan sumber dana sama. Gabungkan nilainya atau gunakan subkode.')
 seen.add(id)
 const budget=amount(r.budget),spent=amount(r.spent)
 if(budget===null)throw Error('Pagu wajib diisi.')
 if(progress!==null&&(!Number.isFinite(progress)||progress<0||progress>100))throw Error('Progres fisik harus 0–100%.')
 const proposal=ref?proposals.find(p=>p.id===ref):null
 if(ref&&(!proposal||proposal.dusun!==dusun))throw Error('Usulan tidak tersedia atau dusun berbeda.')
 const xy=proposal?.xy||r.xy||null
 if(xy&&(!Array.isArray(xy)||xy.length!==2||!xy.every(Number.isFinite)))throw Error('Koordinat tidak valid.')
 return {code,title,dusun,fund,source,budget,spent,progress,ref:proposal?.id||null,xy}
 }catch(e){throw Error('Baris '+(i+1)+' · '+e.message)}
 })
 return {period,rows:result,income:amount(input.income),received:amount(input.received),finIn:amount(input.finIn),finOut:amount(input.finOut),total:amount(input.total)}
}
export function sum(rows){
 const budget=rows.length?rows.reduce((s,r)=>s+r.budget,0):null
 const spent=rows.length&&rows.every(r=>r.spent!==null)?rows.reduce((s,r)=>s+r.spent,0):null
 return {budget,spent,left:spent==null?null:budget-spent,rate:spent==null||!budget?null:100*spent/budget}
}
