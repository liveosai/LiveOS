/* LiveOS LNI — source orchestration with Qwen as the actual answer generator.
   General knowledge answers come from the pretrained local language model.
   Search evidence is required for time-sensitive claims, not for basic explanations.
*/
const clean=(v,n=2400)=>String(v??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g," ").trim().slice(0,n);
const tokens=v=>clean(v,5000).toLocaleLowerCase("de-DE").normalize("NFD").replace(/[\u0300-\u036f]/g,"").match(/[a-z0-9]{3,}/g)||[];
const isCurrentQuestion=q=>/\b(aktuell\w*|heute|gestern|morgen|neueste|neuesten|jetzt|momentan|derzeit|preis\w*|öffnung\w*|stand|news|nachrichten|wetter|gesetz\w*|regelung\w*|präsident\w*|minister\w*|kurs\w*|wechselkurs\w*|verfügbarkeit|spielplan|ergebnis\w*|version\w*|update\w*|veröffentlich\w*|markt|wahl\w*|regierung|börsenkurs|termin\w*|fahrplan|flugstatus)\b/i.test(q);
export function createLiveOSLNI({knowledgeCore,memoryCore,searchProvider,answerProvider,onStage=()=>{}}={}){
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
   const replies=socialReplies[socialKind],answer=replies[Math.floor(Math.random()*replies.length)];
   const verification={passed:true,score:100,type:"conversational",checks:{intentRecognized:true,appropriateResponse:true,evidenceNotRequired:true}};
   return {text:answer,verification,learning:{saved:false,reason:"Gesprächsreaktionen werden nicht als Fachwissen gespeichert."},sourceCount:0,knowledgeCount:0,memoryCount:0,qwenAvailable:false,sources:[]};
  }
  onStage("preparing","LiveOS bereitet die Anfrage vor.");
  const [knowledge,memory]=await Promise.all([
   knowledgeCore?.findRelevant?knowledgeCore.findRelevant(userId,q,5):[],
   memoryCore?.retrieve?memoryCore.retrieve(userId,q,5):[]
  ]);
  onStage("sources","Knowledge Core und Langzeitgedächtnis wurden abgefragt.");
  let search={attempted:false,results:[]};
  if(searchProvider){try{search=await searchProvider(q);}catch(e){search={attempted:true,results:[],error:clean(e.message,300)};}}
  onStage("qwen","Das vortrainierte Qwen-Sprachmodell formuliert die Antwort.");
  if(typeof answerProvider!=="function")throw new Error("Der LNI-Antwortgenerator ist nicht verfügbar.");
  const generated=await answerProvider(q,{knowledge:knowledge||[],memory:memory||[],search:search.results||[],history});
  const answer=clean(generated?.text,12000);
  onStage("verify","LiveOS prüft Antwortqualität und Aktualitätsbedarf.");
  const verification=verify({question:q,answer,sources:search.results||[]});
  const learning={saved:false,reason:"Automatische Wissensübernahme bleibt bis zur unabhängigen Quellenprüfung deaktiviert."};
  onStage("complete","Antwortgenerierung abgeschlossen.");
  return {text:answer,verification,learning,sourceCount:(search.results||[]).length,knowledgeCount:(knowledge||[]).length,memoryCount:(memory||[]).length,qwenAvailable:Boolean(generated?.model),model:generated?.model||"",sources:search.results||[]};
 }
 function verify({question,answer,sources}){
  if(!answer||answer.length<25)return {passed:false,score:0,reason:"Das Sprachmodell hat keine vollständige Antwort geliefert."};
  const unsupportedAbsolute=/\b(immer|garantiert|definitiv|zweifellos|100 ?% sicher)\b/i.test(answer);
  if(unsupportedAbsolute)return {passed:false,score:55,reason:"Die Antwort enthält möglicherweise unbelegte absolute Aussagen."};
  const needsSources=isCurrentQuestion(question);
  const hasSourceUrls=sources.some(s=>/^https?:\/\//i.test(s.url||""));
  if(needsSources&&!sources.length)return {passed:false,score:60,reason:"Für diese aktuelle Frage wurden keine Recherchequellen gefunden. Die Modellantwort wird als möglicherweise nicht aktuell gekennzeichnet."};
  return {passed:true,score:hasSourceUrls?88:82,checks:{answered:true,absoluteClaimsChecked:true,liveSourcesRequired:needsSources,sourceUrlsPresent:hasSourceUrls},note:"Antwortqualität wurde grundlegend geprüft; dies ist noch kein unabhängiger semantischer Faktenprüfer."};
 }
 return {process,verify};
}
