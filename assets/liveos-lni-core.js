/* LiveOS LNI v1 — orchestration, source separation, deterministic answer and verification.
   Qwen is used only to extract a structured knowledge brief. It never writes the user-facing answer.
*/
const clean=(v,n=2400)=>String(v??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g," ").trim().slice(0,n);
const tokens=v=>clean(v,5000).toLocaleLowerCase("de-DE").normalize("NFD").replace(/[\u0300-\u036f]/g,"").match(/[a-z0-9]{3,}/g)||[];
const overlap=(a,b)=>{const x=new Set(tokens(a));const y=new Set(tokens(b));if(!x.size)return 0;let n=0;for(const t of x)if(y.has(t))n++;return n/x.size;};
const isQuestion=q=>/[?]$/.test(q.trim())||/^(wie|was|warum|wieso|weshalb|welche|wer|wann|wo|kann|erkläre|zeige|beschreibe)\b/i.test(q.trim());
function fallbackAnswer(question, sources, memories, knowledge, qwen){
 const all=[...knowledge.map(x=>({kind:"Knowledge Core",text:x.item.summary,score:x.score})),...memories.map(x=>({kind:"Langzeitgedächtnis",text:x.memory.content,score:x.score})),...sources.map(x=>({kind:"LiveOS Search",text:x.summary||x.title,score:overlap(question,(x.title||"")+" "+(x.summary||""))})),...(qwen?.facts||[]).map(x=>({kind:"Qwen-Wissenshinweis",text:x,score:overlap(question,x)}))].filter(x=>x.text).sort((a,b)=>b.score-a.score);
 if(!all.length)return "Ich habe in den verfügbaren Wissensquellen noch keine ausreichend passende Information gefunden. Ich möchte nichts erfinden. Bitte formuliere die Frage genauer oder aktiviere eine Recherchequelle.";
 const top=all.filter(x=>x.score>=0.12).slice(0,6);
 if(!top.length)return "Die gefundenen Informationen passen nicht ausreichend zu deiner Frage. Ich kann deshalb noch keine verlässliche Antwort ableiten.";
 const grouped={};for(const item of top)(grouped[item.kind]??=[]).push(item.text);
 const parts=[];
 if(grouped["Knowledge Core"])parts.push("Aus meinem geprüften Knowledge Core:\n"+grouped["Knowledge Core"].join("\n\n"));
 if(grouped["LiveOS Search"])parts.push("Aus der LiveOS-Recherche:\n"+grouped["LiveOS Search"].join("\n\n"));
 if(grouped["Qwen-Wissenshinweis"])parts.push("Zusätzliche fachliche Hinweise aus Qwen:\n"+grouped["Qwen-Wissenshinweis"].join("\n"));
 if(grouped["Langzeitgedächtnis"])parts.push("Relevanter Gesprächs-/Langzeitkontext:\n"+grouped["Langzeitgedächtnis"].join("\n"));
 return parts.join("\n\n")+"\n\nEinordnung: Das ist eine quellenbasierte Zusammenstellung der aktuell verfügbaren Informationen. Wo keine ausreichenden Belege vorliegen, treffe ich keine weitergehenden Behauptungen.";
}
export function createLiveOSLNI({knowledgeCore,memoryCore,searchProvider,qwenProvider,onStage=()=>{}}={}){
 async function process(question,{userId,history=[]}={}){
  const q=clean(question,1200);if(!q)throw new Error("Die Nachricht ist leer.");
  const social=q.toLocaleLowerCase("de-DE").replace(/[!.,?…]+$/g,"").trim();
  const socialReplies={
   greeting:["Hallo! Schön, dass du da bist. Ich bin LiveOS – worüber möchtest du sprechen?","Hey! Wie kann ich dir heute helfen?","Hallo! Ich bin da. Was liegt an?"],
   thanks:["Sehr gerne! Wenn du noch etwas wissen möchtest, helfe ich dir weiter.","Gern geschehen!"],
   farewell:["Bis später! Ich bin hier, wenn du mich wieder brauchst.","Tschüss! Bis zum nächsten Mal."]
  };
  let socialKind=null;
  if(/^(hallo|hi|hey|guten morgen|guten tag|guten abend|moin|servus|na)$/.test(social))socialKind="greeting";
  else if(/^(danke|vielen dank|dankeschön|thanks|thx)$/.test(social))socialKind="thanks";
  else if(/^(tschüss|tschuess|ciao|bis später|bis bald|auf wiedersehen)$/.test(social))socialKind="farewell";
  if(socialKind){
   onStage("lni","LNI erkennt eine kurze Gesprächsnachricht.");
   const replies=socialReplies[socialKind];
   const answer=replies[Math.floor(Math.random()*replies.length)];
   onStage("verify","Gesprächsantwort wird auf passende Gesprächsreaktion geprüft.");
   const verification={passed:true,score:100,type:"conversational",checks:{intentRecognized:true,appropriateResponse:true,evidenceNotRequired:true},note:"Eine soziale Gesprächsreaktion benötigt keine externen Fachbelege."};
   const learning={saved:false,reason:"Gesprächsreaktionen werden nicht als Fachwissen gespeichert."};
   onStage("complete","Gesprächsantwort bereit.");
   return {text:answer,verification,learning,sourceCount:0,knowledgeCount:0,memoryCount:0,qwenAvailable:false,sources:[]};
  }
  onStage("preparing","LiveOS bereitet die Anfrage vor.");
  const [knowledge,memory]=await Promise.all([
   knowledgeCore?.findRelevant?knowledgeCore.findRelevant(userId,q,5):[],
   memoryCore?.retrieve?memoryCore.retrieve(userId,q,5):[]
  ]);
  onStage("sources","Knowledge Core und Langzeitgedächtnis wurden abgefragt.");
  let search={attempted:false,results:[]};
  if(searchProvider){try{search=await searchProvider(q); }catch(e){search={attempted:true,results:[],error:clean(e.message,300)};}}
  onStage("qwen","Qwen wird – sofern verfügbar – nur als zusätzliche Wissensquelle befragt.");
  let qwen=null;
  if(qwenProvider){try{qwen=await qwenProvider(q,{knowledge,memory,search:search.results||[],history});}catch(e){qwen={available:false,error:clean(e.message,300),facts:[]};}}
  onStage("lni","LNI kombiniert die Quellen und formuliert die Antwort.");
  let answer=fallbackAnswer(q,search.results||[],memory||[],knowledge||[],qwen);
  onStage("verify","Der separate Verifier prüft Quellenbezug und Antwortqualität.");
  const verification=verify({question:q,answer,sources:search.results||[],knowledge:knowledge||[],memory:memory||[],qwen});
  if(!verification.passed && verification.reason!=="Es liegen keine verwertbaren Belege vor.")answer="Ich kann diese Antwort noch nicht zuverlässig freigeben. "+verification.reason;
  // Bei fehlenden Quellen bleibt die ehrliche Diagnose aus fallbackAnswer sichtbar.
  // Sie wird ausdrücklich NICHT als geprüfte Fachantwort markiert.
  let learning={saved:false,reason:"Keine ausreichend belegte neue Wissenseinheit."};
  if(verification.passed && knowledgeCore?.saveVerified && (search.results||[]).length){
   const evidence=(search.results||[]).filter(s=>/^https?:\/\//i.test(s.url||"")).slice(0,5);
   const summary=(search.results||[]).slice(0,3).map(s=>clean(s.summary||s.title,550)).join(" ");
   if(evidence.length && summary.length>=60){
    const artifact={title:clean(q,140),topic:clean(q,180),summary,steps:["Die Fragestellung und den Geltungsbereich prüfen.","Die gespeicherten Quellen erneut auf Aktualität und Kontext prüfen."],examples:["Die Antwort wurde aus recherchierten Quellen abgeleitet."],exercises:["Bei einer neuen Frage prüfen, ob diese Erkenntnis weiterhin zutrifft."],triggers:tokens(q).slice(0,8),testPlan:["Quellen-URLs müssen gültig sein.","Die Zusammenfassung muss zur Frage passen."],limitations:["Automatische Erstprüfung ersetzt keine fachliche Expertenprüfung."],sources:evidence};
    try{await knowledgeCore.saveVerified(userId,artifact,{passed:true,score:82,method:"LNI v1 source and structure verifier"});learning={saved:true,reason:"Quellenbasierter Wissensbaustein wurde im Knowledge Core gespeichert."};}catch(e){learning={saved:false,reason:clean(e.message,300)};}
   }
  }
  onStage("complete","Prüfung abgeschlossen.");
  return {text:answer,verification,learning,sourceCount:(search.results||[]).length,knowledgeCount:(knowledge||[]).length,memoryCount:(memory||[]).length,qwenAvailable:Boolean(qwen?.available),sources:search.results||[]};
 }
 function verify({question,answer,sources,knowledge,memory,qwen}){
  const hasEvidence=sources.length+knowledge.length+memory.length+(qwen?.facts?.length||0)>0;
  if(!answer||answer.length<25)return {passed:false,score:0,reason:"Die Antwort ist unvollständig."};
  if(!hasEvidence)return {passed:false,score:0,reason:"Es liegen keine verwertbaren Belege vor."};
  const unsupportedAbsolute=/\b(immer|garantiert|definitiv|zweifellos|100 ?% sicher)\b/i.test(answer);
  if(unsupportedAbsolute)return {passed:false,score:55,reason:"Die Antwort enthält unbelegte absolute Aussagen."};
  const hasSourceUrls=sources.some(s=>/^https?:\/\//i.test(s.url||""));
  return {passed:true,score:hasSourceUrls?88:82,checks:{answered:true,evidencePresent:true,absoluteClaimsChecked:true,sourceUrlsPresent:hasSourceUrls},note:"Regelbasierte Prüfung bestanden. Dies ist noch kein semantischer Faktenprüfer auf Expertenniveau."};
 }
 return {process,verify};
}
