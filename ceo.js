/* Echo CEO and moderation dashboard. Admin access is enforced by Supabase RLS. */
(()=>{
 const $=id=>document.getElementById(id), state={enabled:false,busy:false,reportsBusy:false};
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const say=(s,bad=false)=>{const e=$("ceo-feedback");if(e){e.textContent=s;e.classList.toggle("error",bad)}};
 const reportSay=(s,bad=false)=>{const e=$("ceo-reports-feedback");if(e){e.textContent=s;e.classList.toggle("error",bad)}};
 async function check(){
  if(typeof S==="undefined"||!S.db||!S.user){state.enabled=false;$("open-ceo")?.classList.add("hidden");return}
  const {data,error}=await S.db.from("admin_users").select("user_id").eq("user_id",S.user.id).maybeSingle();
  state.enabled=!error&&!!data;
  $("open-ceo")?.classList.toggle("hidden",!state.enabled);
 }
 async function count(table){const {count,error}=await S.db.from(table).select("*",{count:"exact",head:true});if(error)throw error;return count||0}
 async function loadReports(){
  if(!state.enabled||state.reportsBusy)return;
  state.reportsBusy=true;reportSay("Loading reports…");
  try{
   const {data,error}=await S.db.from("user_reports").select("id,reporter_id,reported_user_id,category,details,status,created_at").order("created_at",{ascending:false}).limit(100);
   if(error)throw error;
   const rows=data||[];
   $("ceo-reports-list").innerHTML=rows.map(r=>'<article class="ceo-report-card"><div class="ceo-report-top"><b>'+esc(r.category.replaceAll("_"," "))+'</b><span class="ceo-report-status status-'+esc(r.status)+'">'+esc(r.status)+'</span></div><p>'+esc(r.details||"No details provided.")+'</p><small>Submitted: '+esc(new Date(r.created_at).toLocaleString())+'</small><small>Reporter ID: '+esc(r.reporter_id)+'</small><small>Reported user ID: '+esc(r.reported_user_id||"Account unavailable")+'</small><div class="ceo-report-controls"><label>Status <select data-report-status><option value="open" '+(r.status==="open"?"selected":"")+'>Open</option><option value="reviewing" '+(r.status==="reviewing"?"selected":"")+'>Reviewing</option><option value="resolved" '+(r.status==="resolved"?"selected":"")+'>Resolved</option><option value="dismissed" '+(r.status==="dismissed"?"selected":"")+'>Dismissed</option></select></label><label class="ceo-report-note-label">Moderator note <textarea data-report-note maxlength="1000" rows="2" placeholder="Record what you checked or did…"></textarea></label><button type="button" data-report-save="'+esc(r.id)+'">Save review</button></div></article>').join("")||'<p class="muted">No reports have been submitted.</p>';
   reportSay(rows.length+" report(s) loaded. Showing the latest 100.");
   const log=await S.db.from("moderation_actions").select("id,report_id,admin_id,action,note,created_at").order("created_at",{ascending:false}).limit(30);
   if(log.error)throw log.error;
   $("ceo-moderation-log").innerHTML=(log.data||[]).map(a=>'<div class="ceo-row"><b>'+esc(a.action)+'</b><small>'+esc(a.note||"No moderator note")+'</small><small>Report '+esc(a.report_id)+' · '+esc(new Date(a.created_at).toLocaleString())+'</small></div>').join("")||"No moderation actions recorded.";
  }catch(e){reportSay(e.message||String(e),true)}
  finally{state.reportsBusy=false}
 }
 async function load(){
  if(!state.enabled||state.busy)return;state.busy=true;say("Loading overview…");
  try{
   const values=await Promise.all(["profiles","servers","messages","friendships"].map(count));
   $("ceo-stats").innerHTML=["Users","Servers","Messages","Friend links"].map((n,i)=>'<div class="ceo-stat"><small>'+n+'</small><b>'+values[i].toLocaleString()+'</b></div>').join("");
   const [p,s,a]=await Promise.all([
    S.db.from("profiles").select("id,username").order("username").limit(100),
    S.db.from("servers").select("id,name,owner_id,created_at").order("created_at",{ascending:false}).limit(50),
    S.db.from("announcements").select("id,title,body,created_at").order("created_at",{ascending:false}).limit(20)
   ]);
   if(p.error)throw p.error;if(s.error)throw s.error;if(a.error)throw a.error;
   $("ceo-users").innerHTML=(p.data||[]).map(x=>'<div class="ceo-row"><b>'+esc(x.username)+'</b><small>'+esc(x.id)+'</small></div>').join("")||"No users yet.";
   $("ceo-servers").innerHTML=(s.data||[]).map(x=>'<div class="ceo-row"><b>'+esc(x.name)+'</b><small>Owner: '+esc(x.owner_id)+'</small></div>').join("")||"No servers yet.";
   $("ceo-announcements").innerHTML=(a.data||[]).map(x=>'<article class="ceo-announcement"><b>'+esc(x.title)+'</b><p>'+esc(x.body)+'</p><small>'+new Date(x.created_at).toLocaleString()+'</small> <button class="ceo-delete" data-ceo-delete="'+esc(x.id)+'">Delete</button></article>').join("")||"No announcements yet.";
   say("CEO access verified. Overview refreshed.");
   await loadReports();
  }catch(e){say(e.message||String(e),true)}finally{state.busy=false}
 }
 document.addEventListener("click",async e=>{
  if(e.target.closest("#open-ceo")){if(!state.enabled)return;$("ceo-modal").showModal();load()}
  if(e.target.closest("#ceo-refresh"))load();
  if(e.target.closest("#ceo-reports-refresh"))loadReports();
  const save=e.target.closest("[data-report-save]");
  if(save){
   if(!state.enabled)return;
   const card=save.closest(".ceo-report-card"),status=card?.querySelector("[data-report-status]")?.value,note=card?.querySelector("[data-report-note]")?.value.trim()||"",id=save.dataset.reportSave;
   if(!["open","reviewing","resolved","dismissed"].includes(status))return;
   save.disabled=true;reportSay("Saving review…");
   try{
    const {error}=await S.db.from("user_reports").update({status}).eq("id",id);
    if(error)throw error;
    const audit=await S.db.from("moderation_actions").insert({report_id:id,admin_id:S.user.id,action:"status_changed_to_"+status,note:note.slice(0,1000)});
    if(audit.error){reportSay("Report status saved, but the activity log failed: "+audit.error.message,true);return}
    reportSay("Report review saved.");await loadReports();
   }catch(err){reportSay(err.message||String(err),true)}
   finally{save.disabled=false}
  }
  const b=e.target.closest("[data-ceo-delete]");
  if(b&&confirm("Delete this announcement?")){const {error}=await S.db.from("announcements").delete().eq("id",b.dataset.ceoDelete);if(error)say(error.message,true);else load()}
 });
 $("ceo-announcement-form")?.addEventListener("submit",async e=>{
  e.preventDefault();if(!state.enabled)return;
  const button=$("ceo-publish");button.disabled=true;
  try{
   const {error}=await S.db.from("announcements").insert({title:$("ceo-title").value.trim(),body:$("ceo-body").value.trim(),created_by:S.user.id});
   if(error)throw error;$("ceo-title").value="";$("ceo-body").value="";await load();say("Announcement published.");
  }catch(error){say(error.message||String(error),true)}finally{button.disabled=false}
 });
 const wait=setInterval(()=>{if(typeof S!=="undefined"&&S.db){clearInterval(wait);check();S.db.auth.onAuthStateChange(()=>setTimeout(check,0))}},200);
 window.yapperCheckCEO=check;
})();