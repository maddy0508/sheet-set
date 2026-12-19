import {reportFailure} from './diagnostics'
import {useState,useRef} from 'react'
import {readOutbox,exportWorkspaceBackup,restoreWorkspaceBackup} from './job-store'
import {maxBackupBytes,verifyBackup} from '../../../packages/jobs/backup.ts'
export function BackupSettings({disabled}:{disabled:boolean}){
 const [password,setPassword]=useState(''),[file,setFile]=useState<File|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const active=useRef(false)
 async function run(kind:'export'|'verify'|'restore'){
  if(active.current||disabled||password.length<12)return
  if(kind==='restore'&&(!file||!window.confirm('Restore this authenticated backup into an empty workspace? Existing records will never be overwritten.')))return
  active.current=true;setBusy(true);setMessage('')
  try{
   if(kind==='export'){
    const json=await exportWorkspaceBackup(password),url=URL.createObjectURL(new Blob([json],{type:'application/json'}))
    const link=document.createElement('a');link.href=url;link.download='sheet-set-'+new Date().toISOString().slice(0,10)+'.ssbackup';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
    setMessage('Encrypted backup prepared. Store the downloaded file and passphrase separately.')
   }else if(file){
    if(file.size>maxBackupBytes)throw Error('Backup exceeds recovery limit.')
    if(kind==='verify'){
     const {workspace}=await readOutbox()
     const result=await verifyBackup(await file.text(),password,workspace)
     setMessage(`Backup verified. Jobs: ${result.jobs}. Images: ${result.images}. Commercial histories: ${result.commercialHistories}. No records changed.`)
     return
    }
    await restoreWorkspaceBackup(await file.text(),password)
    window.location.reload()
   }
  }catch(error){reportFailure('backup');setMessage(error instanceof Error?error.message:'Backup operation failed.')}
  finally{active.current=false;setBusy(false);setPassword('')}
 }
 return <section className="panel detail"><h2>Backup and recovery</h2><p>Encrypted device snapshot includes saved jobs, files, business settings, commercial history and sync state. Restore only into an empty workspace bound to the same operator, or an empty local workspace for local backups. Keep the passphrase separately; it cannot be recovered.</p>
 <fieldset disabled={busy||disabled}><div className="field"><label htmlFor="backup-password">Backup passphrase (12+ characters)</label><input id="backup-password" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password"/></div>
 <button disabled={password.length<12} onClick={()=>void run('export')}>Export encrypted backup</button>
 <div className="field"><label htmlFor="backup-file">Restore backup file</label><input id="backup-file" type="file" accept=".ssbackup" onChange={e=>{setMessage('');setFile(e.target.files?.[0]??null)}}/></div>
 <p>Verify the selected file and passphrase without changing this device. A full restore still requires a clean workspace.</p>
 <button disabled={!file||password.length<12} onClick={()=>void run('verify')}>Verify backup</button>
 <button disabled={!file||password.length<12} onClick={()=>void run('restore')}>Restore encrypted backup</button></fieldset>
 {message&&<p role="status">{message}</p>}</section>
}
