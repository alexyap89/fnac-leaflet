(function(){
  const canvas = document.getElementById('gl');
  const label  = document.getElementById('stepLabel');
  const note   = document.getElementById('stepNote');
  const chips  = document.getElementById('steps');
  const btnPlay= document.getElementById('btnPlay');
  const srText = document.getElementById('srText');
  const labelLayer = document.getElementById('sceneLabels');
  const root   = document.documentElement;

  /* Set true to disable all animation (accessibility / reduced motion). */
  const RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const STEPS = [
    {t:"Your neck and your thyroid",
     n:"This is the front of your neck, below the jaw. Inside is the thyroid, a small gland that sits over the windpipe. Nothing here is to scale with anything scary. It is just your neck.",
     /* xray 0, not 0.90. The leaflet opened on a see-through ghost body, which is
        the first and worst thing an anxious patient is shown. The opener is a
        solid person with the Head/Neck labels on it; the reveal starts at
        "Finding the lump", where the thyroid and nodule come into view. */
     a:{form:1, xray:0, noduleHi:0, probe:0, needle:0, passes:0, dressing:0, labels:1}},

    {t:"Finding the lump",
     n:"The lump your doctor wants to test is a nodule inside the thyroid. Nodules are common and most are not cancer, but a small sample is taken so it can be checked.",
     a:{form:1, xray:1, noduleHi:1, probe:0, needle:0, passes:0, dressing:0, labels:1}},

    {t:"Preparing the skin",
     n:"The skin over the lump is cleaned and the area is covered with a sterile drape. That is all this step involves, and it takes a moment.",
     a:{form:1, xray:0.15, noduleHi:0, probe:0, needle:0, passes:0, dressing:0, labels:0}},

    {t:"Holding the ultrasound probe",
     n:"The doctor rests the ultrasound probe on the front of your neck. It shows the lump on a screen, so its exact position and depth are known before anything else happens.",
     a:{form:1, xray:0.75, noduleHi:0, probe:1, needle:0, passes:0, dressing:0, labels:0}},

    {t:"Lining up the needle",
     n:"The needle is lined up at an angle just under the probe, so that it can reach the lump without touching anything it should not.",
     a:{form:1, xray:0.60, noduleHi:0.4, probe:1, needle:0.12, passes:0, dressing:0, labels:0}},

    {t:"The needle goes in",
     n:"A very fine, thin needle passes through the skin and into the lump. It is usually a quick, sharp scratch that lasts a moment. This is why the doctor keeps the probe in place while watching the screen.",
     a:{form:1, xray:0.50, noduleHi:1, probe:1, needle:1, passes:0, dressing:0, labels:0}},

    {t:"Collecting the cells",
     n:"Inside the lump the needle moves gently back and forth for a few seconds to collect cells. You may feel some pressure while this is happening. A few passes are made, depending on whether there are enough cells.",
     a:{form:1, xray:0.40, noduleHi:1, probe:1, needle:1, passes:1, dressing:0, labels:0}},

    {t:"The needle comes out",
     n:"The needle is removed and gentle pressure is held on the spot for a moment. Any discomfort settles quickly. The sample of cells goes to the laboratory.",
     /* Probe target was 0.7: the probe is OFF the neck by the time pressure is
        held — leaving it ghosted over the puncture read as it was still
        pressing on the site while the dressing went on underneath it. */
     a:{form:1, xray:0.20, noduleHi:0, probe:0.12, needle:0, passes:0, dressing:0, labels:0}},

    {t:"Afterwards, and your results",
     n:"A small dressing is placed over the spot. You can usually go home shortly afterwards. You can eat, drink and shower as normal, and carry on with your usual activities. Mild tenderness or a little bruising for a day or two is normal. Results usually take about two weeks.",
     a:{form:1, xray:0, noduleHi:0, probe:0, needle:0, passes:0, dressing:1, labels:0}},
  ];

  let cur=0, playing=false, timer=null, guided=false, curClip=null;
  const clipCache={};

  STEPS.forEach((s,i)=>{
    const b=document.createElement('button');
    b.className='stepchip'; b.setAttribute('role','tab');
    b.textContent=(i+1)+'. '+s.t;
    b.onclick=()=>{ stopPlay(); setStep(i); };
    chips.appendChild(b);
  });

  const A={form:0,xray:0,noduleHi:0,probe:0,needle:0,passes:0,dressing:0,labels:0};
  const TGT=Object.assign({},A);

  function setStep(i){
    cur=i; const s=STEPS[i];
    label.innerHTML='<b>Step '+(i+1)+' of '+STEPS.length+'.</b> '+s.t;
    note.textContent=s.n;
    srText.textContent='Step '+(i+1)+' of '+STEPS.length+'. '+s.t+'. '+s.n;
    stepCount.textContent=(i+1)+' / '+STEPS.length;
    refreshNav();
    [...chips.children].forEach((c,j)=>c.setAttribute('aria-current',String(j===i)));
    for(const k of Object.keys(TGT)) TGT[k]=(s.a[k]!==undefined)?s.a[k]:0;
    if(RM){ for(const k of Object.keys(TGT)) A[k]=TGT[k]; }
    if(audioOn) playStepAudio(i);
  }
  function stopPlay(){ playing=false; guided=false; clearTimeout(timer); stopClip(); btnPlay.textContent=playLabel(); }

  /* -------------------------------------------------- step navigation ----- */
  const btnPrev=document.getElementById('btnPrev');
  const btnNext=document.getElementById('btnNext');
  const btnSound=document.getElementById('btnSound');
  const stepCount=document.getElementById('stepCount');

  function refreshNav(){
    const atFirst=cur<=0, atLast=cur>=STEPS.length-1;
    if(btnPrev){ btnPrev.disabled=atFirst; btnPrev.setAttribute('aria-disabled',String(atFirst)); }
    if(btnNext){ btnNext.disabled=atLast; btnNext.setAttribute('aria-disabled',String(atLast)); }
  }
  function prevStep(){ stopPlay(); if(cur>0) setStep(cur-1); }
  function nextStep(){ stopPlay(); if(cur<STEPS.length-1) setStep(cur+1); }
  if(btnPrev) btnPrev.onclick=prevStep;
  if(btnNext) btnNext.onclick=nextStep;

  /* ---- language ----------------------------------------------------------
   * Translations in src/i18n/{ms,ta,zh}.json are model-generated and were checked for
   * terminology only, not clinically. A native clinical reviewer must review them before
   * this page is used for patient education. src/i18n/en.json is the source of truth.
     Every translatable element carries data-i18n; the English stays in the markup and is captured
     once at load, so switching back to English needs no second copy in the payload. The chapter
     titles and notes live in STEPS, so those are swapped in place and the current step re-rendered.
     Audio is not swapped here: the clips ship per locale and are loaded by playStepAudio. */
  const langPick=document.getElementById('langPick');
  let lang='en';
  const EN_TXT={};
  /* 3D callout balloons. Filled after this point, so the first applyLang sees an empty list —
     their English text stays in the markup until a language is actually chosen. */
  const sceneLabelEls=[];
  document.querySelectorAll('[data-i18n]').forEach(el=>{ EN_TXT[el.dataset.i18n]=el.textContent; });
  /* The sound button has two states but the catalogues only ever carried the ON label,
     so every language switch after a click pasted 'Sound on' onto a muted player.
     The OFF label gets a key of its own; English default here, locales in i18n/*.json. */
  if(!EN_TXT.k20off) EN_TXT.k20off='🔇 Sound off';
  const EN_STEPS=STEPS.map(s=>({t:s.t,n:s.n}));
  /* Replace the TEXT of a hooked element without destroying what it must keep. Three shapes
     occur in this page and each needs a different rule:
       legend  <i swatch></i>Label      -> keep the empty leading child, replace the label
       heading <span class=num>1</span> Title -> keep the numeric badge, replace the title
       prose   Text <strong>phrase</strong> more text -> the child is inline emphasis inside the
               sentence, so the whole sentence is replaced (keeping it would interleave two languages)
       k31     <strong>whole sentence</strong> -> replace the child's own text */
  function setText(el,text){
    const kids=[...el.children];
    if(!kids.length){ el.textContent=text; return; }
    const leadingText=el.firstChild && el.firstChild.nodeType===3 && el.firstChild.nodeValue.trim();
    if(leadingText){ el.textContent=text; return; }
    if(kids.length===1 && ![...el.childNodes].some(n=>n.nodeType===3 && n.nodeValue.trim())){
      kids[0].textContent=text; return;
    }
    const keep=[];
    for(const n of el.childNodes){
      if(n.nodeType===3){ if(n.nodeValue.trim()) break; continue; }
      if(n.nodeType!==1) continue;
      const t=n.textContent.trim();
      if(t==='' || /^\d+$/.test(t)) keep.push(n); else break;
    }
    el.textContent='';
    keep.forEach(k=>el.appendChild(k));
    el.appendChild(document.createTextNode(text));
  }
  function stepLabel(cat,n,m){
    const t=(cat&&cat.html&&cat.html.k80)||EN_TXT.k80||'Step {n} of {m}.';
    return t.replace('{n}',n).replace('{m}',m);
  }
  /* Play/Sound are stateful buttons, so they can't be plain data-i18n: the text depends
     on the current language AND on the toggle state. One lookup for both. */
  function curHtml(k){
    const c=(lang!=='en' && typeof I18N!=='undefined' && I18N[lang]) ? I18N[lang] : null;
    return (c&&c.html&&c.html[k]) || EN_TXT[k] || null;
  }
  function playLabel(){ return curHtml('k16') || '▶ Play all'; }
  function soundLabel(){ return curHtml(audioOn?'k20':'k20off') || '🔊 Sound on'; }
  function refreshCtlButtons(){
    if(btnPlay && !playing) btnPlay.textContent=playLabel();
    if(btnSound) btnSound.textContent=soundLabel();
  }
  function applyLang(code){
    lang=code;
    const cat=(code!=='en' && typeof I18N!=='undefined' && I18N[code]) ? I18N[code] : null;
    document.querySelectorAll('[data-i18n]').forEach(el=>{
      const v=cat&&cat.html ? cat.html[el.dataset.i18n] : null;
      setText(el, v||EN_TXT[el.dataset.i18n]||el.textContent);
    });
    STEPS.forEach((s,i)=>{
      const tr=cat&&cat.steps ? cat.steps['step'+String(i+1).padStart(2,'0')] : null;
      s.t=(tr&&tr.t)||EN_STEPS[i].t;
      s.n=(tr&&tr.n)||EN_STEPS[i].n;
    });
    [...chips.children].forEach((b,i)=>{ b.textContent=(i+1)+'. '+STEPS[i].t; });
    sceneLabelEls.forEach(o=>{ o.el.textContent=(cat&&cat.html&&cat.html[o.key])||o.en; });
    document.documentElement.lang=code;
    label.textContent='';
    const lb=document.createElement('b');
    lb.textContent=stepLabel(cat,cur+1,STEPS.length);
    label.appendChild(lb);
    label.appendChild(document.createTextNode(' '+STEPS[cur].t));
    note.textContent=STEPS[cur].n;
    srText.textContent=stepLabel(cat,cur+1,STEPS.length)+' '+STEPS[cur].t+'. '+STEPS[cur].n;
    refreshNav();
    refreshCtlButtons();
    if(langPick) langPick.value=code;
    try{ localStorage.setItem('fnac.lang',code); }catch(_){}
    try{ if(typeof buildToc==='function') buildToc(); }catch(_){}
    /* keep the 3D walk-through in the same language: reload its iframe with ?lang= */
    try{ var pf=document.querySelector('#povMount iframe');
      if(pf) pf.src='bakeoff/pov5/pov_v5.html?v=25&lang='+encodeURIComponent(code); }catch(_){}
  }
  if(langPick) langPick.addEventListener('change',()=>{ applyLang(langPick.value); if(audioOn) playStepAudio(cur); else stopClip(); });
  /* jump-to chips, built from the page's own <h2>s so they follow every language */
  function buildToc(){
    const row=document.getElementById('tocrow'); if(!row) return;
    row.innerHTML='';
    document.querySelectorAll('section > h2').forEach(h=>{
      const sec=h.closest('section'); if(!sec) return;
      const label=(h.textContent||'').replace(/^\s*\d+\s*/,'').trim();
      if(!label) return;
      const b=document.createElement('button');
      b.type='button'; b.className='tocchip'; b.textContent=label;
      b.addEventListener('click',()=>{
        const bar=document.querySelector('.bar');
        const off=(bar?bar.offsetHeight:0)+10;
        scrollTo({top:sec.getBoundingClientRect().top+scrollY-off,behavior:'smooth'});
      });
      row.appendChild(b);
    });
  }
  window.__buildToc=buildToc;

  /* the splash hands us ?lang= — open the guide already in that language */
  try{ var ql=new URLSearchParams(location.search).get('lang');
       if(ql && ql!==lang){ if(langPick) langPick.value=ql; applyLang(ql); } }catch(_){}
  try{ if(typeof buildToc==='function') buildToc(); }catch(_){}   // chips for the default (English) boot
  /* English is the default every visit. The language is still remembered for the switcher, but
     a returning patient should land on the language of the printed sheet, not the last pick. */

  /* Arrow / Home / End move between steps, but never while focus is on the
     canvas — there the arrows orbit the model. */
  document.addEventListener('keydown',e=>{
    const inCanvas=document.activeElement===canvas;
    let handled=false;
    if(!inCanvas){
      if(e.key==='ArrowLeft'){ prevStep(); handled=true; }
      else if(e.key==='ArrowRight'){ nextStep(); handled=true; }
      else if(e.key==='Home'){ stopPlay(); setStep(0); handled=true; }
      else if(e.key==='End'){ stopPlay(); setStep(STEPS.length-1); handled=true; }
    }
    if(handled) e.preventDefault();
  });

  /* -------------------------------------------------------------- audio ---
     Narration is inlined by the build as `AUDIO` (see head_top.html): a map of
     {mime, bytes, 1:{b64}, ..., 9:{b64}} keyed 1-by-step. It is omitted entirely
     from builds without audio files, so every reference is guarded. */
  let audioOn=false;

  function stopClip(){ if(curClip){ try{curClip.pause();}catch(_){} curClip=null; } }

  /* One clip per step per language. English is inlined (AUDIO); every other locale ships as
     audio/<code>/leaflet/stepNN.mp3 beside the page (AUDIO_LOCALES), because six locales
     inlined would add ~10 MB of base64. A missing or failing locale clip marks that language
     broken and falls back to the English clip rather than going silent. */
  const localeBroken={};

  function clipEnd(){ if(guided){ if(cur>=STEPS.length-1){ stopPlay(); } else { setStep(cur+1); } } }

  function localeSrc(code,i){
    if(!code || code==='en' || localeBroken[code]) return null;
    if(typeof AUDIO_LOCALES==='undefined') return null;
    const set=AUDIO_LOCALES[code];
    return (set && set[String(i+1)]) || null;
  }

  function getClip(i){
    const code=document.documentElement.lang||'en';
    const key=code+':'+i;
    if(clipCache[key]) return clipCache[key];
    const src=localeSrc(code,i);
    if(src){
      const a=new Audio(); a.src=src;
      a.addEventListener('ended',clipEnd);
      a.addEventListener('error',()=>{
        localeBroken[code]=true; delete clipCache[key];
        if(curClip===a) playStepAudio(i);
      });
      clipCache[key]=a;
      return a;
    }
    let a=null;
    try{
      const urls=(typeof AUDIO!=='undefined'&&AUDIO.urls)?AUDIO.urls:null;
      const entry=urls?urls[String(i+1)]:null;
      if(entry){
        a=new Audio(); a.src=entry;              /* a real file, fetched on first play */
        a.preload='none';
        a.addEventListener('ended',clipEnd);
        clipCache[key]=a;
      }
    }catch(_){ /* missing or failing clips degrade silently */ }
    return a;
  }

  function stepHasAudio(i){
    if(localeSrc(document.documentElement.lang||'en',i)) return true;
    return !!(typeof AUDIO!=='undefined' && AUDIO.urls && AUDIO.urls[String(i+1)]);
  }

  function playStepAudio(i){
    stopClip();
    const a=getClip(i);
    if(!a) return false;
    /* Rewind first. Clips are cached per step and stopClip only PAUSES, so without this a step
       replayed after being visited once resumes where it left off and plays only its tail. */
    try{ a.currentTime=0; }catch(_){}
    const p=a.play();
    if(p&&p.catch){ p.catch(()=>{}); }
    curClip=a;
    return true;
  }

  if(btnSound){
    btnSound.onclick=()=>{
      audioOn=!audioOn;
      btnSound.setAttribute('aria-pressed',String(audioOn));
      btnSound.textContent=soundLabel();
      if(audioOn) playStepAudio(cur); else { stopClip(); scheduleDwell(); }
    };
  }
  /* The markup shows the ON label for a player that boots muted; correct the
     button and its state before the first interaction ever happens. */
  btnSound.setAttribute('aria-pressed','false');
  refreshCtlButtons();

  /* Play all: a guided run. With audio on, each step plays its clip and the
     run advances when the clip ends; with no audio it falls back to the old
     5.2s timer. Either way it stops at the last step and toggles pause. */
  btnPlay.onclick=()=>{
    if(playing){ stopPlay(); return; }
    guided=true; playing=true; btnPlay.textContent='⏸ Pause';
    if(audioOn) playStepAudio(cur);
    else {
      audioOn=true;
      btnSound.setAttribute('aria-pressed','true');
      btnSound.textContent=soundLabel();
      /* ONE call. This used to call playStepAudio twice, and because playStepAudio stops the
         current clip before starting the next one, the second call restarted the clip it had just
         begun - an audible stutter on the first step of every Play all. */
      if(!playStepAudio(cur)) { stopClip(); scheduleDwell(); }
    }
  };

  /* ------------------------------------------------------------ Timer (dwell) -- */
  function timerForStep(i){
    const note = STEPS[i].n;
    return Math.max(3.0, Math.min(14.0, 2.0 + 0.055 * note.length));
  }

  function scheduleDwell(){
    /* The no-audio path, and the fallback when a clip is missing. It used to call itself
       recursively with no timer at all, so it advanced through every remaining step in one tick -
       the run arrived at the last step instantly. `timer` existed and was cleared by stopPlay but
       was never set; it is set now, and the recursion happens when the timer fires. */
    if(cur>=STEPS.length-1){ stopPlay(); return; }
    if(audioOn && stepHasAudio(cur)) return;
    stopClip();
    timer=setTimeout(()=>{ if(playing){ setStep(cur+1); scheduleDwell(); } }, timerForStep(cur)*1000);
  }

  /* ------------------------------------------------------------ UI prefs -- */
  const SIZES=['normal','large','xl']; let sizeIdx=0;
  document.getElementById('btnSize').onclick=(e)=>{
    sizeIdx=(sizeIdx+1)%SIZES.length; const v=SIZES[sizeIdx];
    if(v==='normal') root.removeAttribute('data-size'); else root.setAttribute('data-size',v);
    e.currentTarget.setAttribute('aria-pressed',String(v!=='normal'));
    e.currentTarget.textContent=v==='normal'?'Larger text'
      :(v==='large'?'Largest text':'Reset text size');
  };
  document.getElementById('btnContrast').onclick=(e)=>{
    const on=root.getAttribute('data-contrast')==='high';
    if(on) root.removeAttribute('data-contrast'); else root.setAttribute('data-contrast','high');
    e.currentTarget.setAttribute('aria-pressed',String(!on));
  };
  /* A rotate toggle used to be wired here, to `#btnRotate` - an element that is not in the markup,
     so it was never attached. Left in, it is the same trap that broke this page before: a handler
     for an element that does not exist. The model no longer turns on its own, which is what was
     asked for, so there is nothing to toggle. */
  document.getElementById('btnPrint').onclick=()=>window.print();

  /* ------------------------------------------------------------ three.js -- */
  /* The photoreal bust goes through the STOCK GLTFLoader before anything is
     built: the hand-rolled parser's own texture object uploads its 2K map to
     this WebGL context as a garbage mosaic (proven by A/B/C/D swap tests —
     bakeoff/isotest). The clay path is untouched: an empty payload or a failed
     parse just leaves the authored bust standing. */
  let BUST_GROUP=null;
  /* The scan shell is flatter than the clay it replaces (~45 mm at the neck),
     so push its vertices forward — but ramp that push with height: zero at
     the clavicle cut so the skirt stays buried flush in the authored chest
     (no floating shelf where head meets neck), full by y=1.40 where the
     thyroid/nodule live, so anatomy stays sub-dermal. Do it before anchors
     derive; the adopted post-paint twin gets the identical bump. */
  const bumpBust=(grp)=>{
    if(!grp) return;
    grp.traverse(o=>{
      if(!o.isMesh) return;
      const p=o.geometry&&o.geometry.getAttribute('position');
      if(!p) return;
      for(let i=0;i<p.count;i++){
        let t=(p.getY(i)-1.28)/0.12; t=Math.max(0,Math.min(1,t)); t=t*t*(3-2*t);
        p.setZ(i, p.getZ(i)+0.045*t);
      }
      p.needsUpdate=true;
      o.geometry.computeBoundingSphere();
    });
  };
  const bustDone = (GLB_BUST_B64 && THREE.GLTFLoader)
    ? new THREE.GLTFLoader().parseAsync(glbBufferBust(), '')
        .then(g=>{
          BUST_GROUP = g.scene || (g.scenes && g.scenes[0]) || null;
          bumpBust(BUST_GROUP);
        })
        .catch(e=>{ console.warn('[bust] GLTFLoader parse failed; clay bust stands', e); })
    : Promise.resolve();

  async function startScene(){
  const glbBytes = GLB_B64 ? glbBuffer() : await glbLoad('model/fnac_scene_v12.glb');
  const T = buildThreeScene(THREE, parseGLB(glbBytes), BUST_GROUP);
  const scene=T.scene, body=T.body, P=T.parts;
  const {NODULE_WORLD, ENTRY, AXIS, NEEDLE_HOME} = T.anchors;

  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true,
                                            preserveDrawingBuffer:true});
  renderer.setClearColor(0x000000,0);
  const camera = new THREE.PerspectiveCamera(38, 1.6, 0.1, 200);
  /* QA hooks (skill: threejs-viewer-debugging) — read-only handles so page
     audits are one expression instead of an injection dance. Harmless shipped. */
  window.__A=A; window.__cam=camera; window.__T=T; window.__SCENE=scene;

  /* ---------------------------------------------------------- framing -----
     The scene is one unit = 5 cm, so the whole patient (head to shoulders) is
     about 8.6 units tall while the anatomy the needle touches is about 3.2.
     A single fixed camera distance therefore either crops the body or makes
     the gland too small, so each frame is fitted to whatever that step shows:
     the body while the skin is opaque, the interior once it is see-through. */
  const look=new THREE.Vector3(), _lookT=new THREE.Vector3();
  let lookInit=false;
  const vFov = camera.fov*Math.PI/180;
  /* Exact perspective fit of a box for the current orbit: for every corner the
     camera must be far enough that the corner stays inside both frustum planes.
     Solving for the distance directly means rotating or zooming never crops. */
  const _p=new THREE.Vector3(), _u=new THREE.Vector3(), _r=new THREE.Vector3(),
        _up=new THREE.Vector3();
  function fitDist(box){
    _u.set(Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch));
    _r.set(Math.cos(yaw),0,-Math.sin(yaw));
    _up.crossVectors(_u,_r).normalize();
    const tV=Math.tan(vFov/2), tH=tV*Math.max(0.4, camera.aspect||1.6);
    let d=0.0005;
    for(let i=0;i<8;i++){
      _p.set(i&1?box.max.x:box.min.x, i&2?box.max.y:box.min.y, i&4?box.max.z:box.min.z);
      _p.sub(look);
      const qu=_p.dot(_u), qr=Math.abs(_p.dot(_r)), qp=Math.abs(_p.dot(_up));
      d=Math.max(d, qu+qr*1.10/tH, qu+qp*1.10/tV);
    }
    return d;
  }

  /* Declared BEFORE the render loop: the loop references these on frame 1,
     and a `const` declared later would throw a temporal-dead-zone error that
     silently kills the whole IIFE. */
  const SKIN_Y = ENTRY.y, SKIN_Z = ENTRY.z;

  /* --------------------------------------------------------- DOM labels --- */
  const LABELS = [
    /* The model is a headless bust — a 'Head' callout pointed at empty air
       above the cut neck. Removed; 'Neck' carries the establishing view. */
    {text:'Neck',        k:'k94',        pos:new THREE.Vector3(0.055,-0.02,0.03),shows:a=>a.form>.5&&a.xray<.4},
    {text:'Thyroid gland',k:'k95',pos:new THREE.Vector3(0.05,0.005,0.03),shows:a=>a.xray>.45},
    {text:'Windpipe',    k:'k96',    pos:new THREE.Vector3(0.045,-0.062,0.02),shows:a=>a.xray>.45},
    {text:'The lump',    k:'k97',    pos:new THREE.Vector3(-0.05,0.022,0.03),
                          shows:a=>a.noduleHi>.5},
    {text:'Ultrasound probe', k:'k98', pos:new THREE.Vector3(0.06,0.062,0.075), shows:a=>a.probe>.5},
    {text:'Needle',      k:'k99',      pos:new THREE.Vector3(-0.055,-0.045,0.035), shows:a=>a.needle>.45},
  ];
  const labelEls = LABELS.map(L=>{
    const d=document.createElement('div');
    d.className='scene-label'; d.textContent=L.text;
    labelLayer.appendChild(d);
    sceneLabelEls.push({key:L.k, el:d, en:L.text});
    return d;
  });

  /* ------------------------------------------------------------ controls -- */
  /* No spin by default - the user asked for the model to stop turning on its own; the rotate
     toggle still starts it if they want it. `manual` records that the viewer has moved the camera
     themselves, which is what stops the per-step framing below from pulling it back to a default. */
  let yaw=0.34, pitch=0.14, autoRotate=false, manual=false;
  const _bis=new THREE.Vector3();      /* reused each frame: no allocation in the render loop */
  let zoomMul=1.0, dist=0.9;
  let drag=false,lx=0,ly=0,pid=null,swX=0,swY=0;

  /* Every pointer currently down on the canvas. One finger rotates; two pinch to zoom.
     `touch-action:none` on #gl is what lets the browser hand the gesture over at all - without it a
     drag scrolls the page and the browser cancels the pointer, so the model never turns on a phone. */
  const touches=new Map();
  let pinchDist=0, pinchZoom=1;
  const ZOOM_MIN=0.55, ZOOM_MAX=2.2;
  const clampZoom=z=>Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,z));
  function touchSpread(){
    const p=[...touches.values()];
    if(p.length<2) return 0;
    return Math.hypot(p[0].x-p[1].x, p[0].y-p[1].y);
  }

  canvas.addEventListener('pointerdown',e=>{
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    autoRotate=false; manual=true;
    if(touches.size===2){
      /* second finger down: this is a pinch - not a rotate, and not a swipe. Clearing swX here is
         what stops the lift at the end of a pinch being read as "next step". */
      drag=false; swX=swY=null;
      pinchDist=touchSpread(); pinchZoom=zoomMul;
      return;
    }
    if(touches.size>2) return;
    drag=true; pid=e.pointerId;
    lx=e.clientX; ly=e.clientY; swX=e.clientX; swY=e.clientY;
    if(canvas.setPointerCapture){ try{ canvas.setPointerCapture(e.pointerId); }catch(_){} } });

  function endPointer(e){
    touches.delete(e.pointerId);
    if(touches.size<2) pinchDist=0;
    if(e.pointerId!==pid) return;
    const dir=(swX!==null)&&Math.abs(e.clientX-swX)>=40&&Math.abs(e.clientY-swY)<60?(e.clientX>swX?1:-1):0;
    drag=false;
    if(canvas.releasePointerCapture&&pid!==null){try{canvas.releasePointerCapture(pid);}catch(_){}}
    pid=null; swX=swY=null;
    if(dir===1) nextStep(); else if(dir===-1) prevStep();
  }
  canvas.addEventListener('pointerup',endPointer);
  canvas.addEventListener('pointercancel',endPointer);

  canvas.addEventListener('pointermove',e=>{
    if(!touches.has(e.pointerId)) return;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.size>=2){
      /* fingers apart = closer = SMALLER zoomMul, the same convention as the wheel below */
      const d=touchSpread();
      if(pinchDist>0 && d>0) zoomMul=clampZoom(pinchZoom*(pinchDist/d));
      return;
    }
    if(!drag) return;
    yaw+=(e.clientX-lx)*0.007;
    pitch=Math.max(-0.9,Math.min(1.2,pitch+(e.clientY-ly)*0.005));
    lx=e.clientX; ly=e.clientY; });
  canvas.addEventListener('wheel',e=>{ e.preventDefault();
    zoomMul=clampZoom(zoomMul+e.deltaY*0.0016); autoRotate=false; manual=true; },{passive:false});
  canvas.addEventListener('keydown',e=>{ const k=e.key; manual=true;
    if(k==='ArrowLeft'){yaw-=0.12;autoRotate=false;e.preventDefault();}
    else if(k==='ArrowRight'){yaw+=0.12;autoRotate=false;e.preventDefault();}
    else if(k==='ArrowUp'){pitch=Math.max(-0.7,pitch-0.07);autoRotate=false;e.preventDefault();}
    else if(k==='ArrowDown'){pitch=Math.min(1.0,pitch+0.07);autoRotate=false;e.preventDefault();}
    else if(k==='+'||k==='='){zoomMul=Math.max(0.55,zoomMul-0.12);e.preventDefault();}
    else if(k==='-'||k==='_'){zoomMul=Math.min(2.2,zoomMul+0.12);e.preventDefault();} });

  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1,2);
    const r=canvas.getBoundingClientRect();
    const w=Math.max(2,Math.round(r.width)), h=Math.max(2,Math.round(r.height));
    renderer.setPixelRatio(dpr); renderer.setSize(w,h,false);
    camera.aspect=w/h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize',resize); resize();

  /* -------------------------------------------------------- render loop --- */
  let t0=performance.now(), lastRaf=performance.now(), wdOn=false;
  const v3=new THREE.Vector3();
  const ENTRY_LIFT = ENTRY.clone();
  const ENTRY_SKIN = ENTRY.clone();

  /* ---- "Collecting the cells": complete passes, not a vibration ----------
     A pass is not a wobble, and it is not a step of its own. The clinician's words:
       "1 pass is: take needle, push in and out a few times, then pull out of skin.
        Pass 2 is a new needle insertion, push in and out, and pull out."
     So step 7 runs TWO passes, each one: a few strokes inside the lump, then all the way
     out of the skin, then a beat of stillness - after which the next pass brings the needle
     back in from outside. That is why the withdrawal belongs HERE and not to step 8: step 8
     is what happens after the last pass, not the way every pass ends.
     Distances are metres (1 unit = 1 m, despite the stale 5 cm note further up): the needle's
     travel from the nodule out to the skin is about 0.077, so OUT is 0.078 - just clear of it.
     The phase is anchored to the step's own start rather than to the page clock, so step 7
     always opens on the strokes with the needle in, never on a stray frame with it outside. */
  const PASS_OUT=0.078, PASS_STROKE=0.034, PASSES=2, PASS_MS=6000, PASS_STROKES=3;
  let lastCur=-1, stepT0=0;
  function passSlide(now){
    const amp=Math.min(1,Math.max(0,A.passes))*Math.min(1,Math.max(0,A.needle));
    if(amp<0.02) return 0;
    const cyc=(now-stepT0)/PASS_MS;
    /* the first pass opens on the strokes: step 6 has just shown the needle going in, so
       re-inserting it here would read as a duplicate. Later passes do come in from outside. */
    const ph=((cyc<1 ? 0.10+cyc : cyc) % 1);
    let t;                                        /* outward fraction: 0 in, 1 fully out */
    if(ph<0.10)       t=1-ph/0.10;                /* coming in, from outside the skin */
    else if(ph<0.70){                             /* a few strokes inside the lump */
      const s=(ph-0.10)/0.60;
      t=PASS_STROKE*(0.5-0.5*Math.cos(s*Math.PI*2*PASS_STROKES));
    }
    else if(ph<0.86)  t=PASS_STROKE+(1-PASS_STROKE)*((ph-0.70)/0.16);   /* all the way out */
    else              t=1;                        /* still, needle out, before the next pass */
    return -PASS_OUT*amp*(t*t*(3-2*t));           /* smoothstep; negative = withdrawn */
  }

  /* ---- need to know which meshes are "skin" so we can fade them ---------- */

  function step(now){
    const dt=Math.min(0.05,(now-t0)/1000); t0=now;
    const k = RM ? 1 : Math.min(1, dt*2.6);
    for(const key of Object.keys(TGT)){
      /* N13: the needle INSERTION gets its own slower time-constant. The one
         global k (~0.38 s) made 12%->100% read as a pop; a deliberate
         ~1.1 s rise matches how the insertion is narrated ("slowly, guided by
         the ultrasound"). Withdrawal and everything else keep the old k —
         real needles come out fast. Reduced-motion stays instant. */
      const kk = (key==='needle' && TGT.needle>A.needle && !RM)
        ? Math.min(1, dt*1.1) : k;
      A[key]+=(TGT[key]-A[key])*kk;
    }
    /* Anchor the pass sequence to the step's own start, so step 7 always opens with the
       needle in and the strokes under way - see passSlide. */
    if(lastCur!==cur){ lastCur=cur; stepT0=now; }
    /* Which step is "the procedure"? Steps 5-8: the ones with the probe or the needle in play.
       Used twice below - for the viewing angle, and to pull the camera in. */
    const proc=Math.max(TGT.probe, TGT.needle, TGT.passes);
    /* The body does not turn on its own any more - the user asked for that to stop - but the rotate
       toggle can still start it, and it is held during the procedure: you cannot follow a needle
       while the neck turns away from you. `manual` is set by any drag, wheel or key press, so a view
       the viewer has taken hold of is never pulled back to a default. */
    if(autoRotate && !RM && !manual && proc<0.05) yaw+=dt*0.10;
    /* The procedure steps are framed FOR the procedure: the camera eases to the bisector of the
       ultrasound's plane and the needle, so it looks from between them - the one direction where
       the probe's face on the skin and the needle going in under it are both visible. The
       ultrasound's plane is the skin surface, whose outward direction is +Z here, and the needle's
       axis points inward, so the bisector is +Z minus AXIS. wantYaw/wantPitch are that direction
       in the same spherical convention the camera placement below already uses. */
    if(!manual && proc>0.05){
      _bis.set(0,0,1).addScaledVector(AXIS,-1).normalize();
      const wYaw=Math.atan2(_bis.x,_bis.z);
      const wPitch=Math.asin(Math.max(-1,Math.min(1,_bis.y)));
      const k=Math.min(1,dt*1.6);
      yaw  +=(wYaw  -yaw  )*k;
      pitch+=(wPitch-pitch)*k;
    }

    /* ---------- skin: fades as the x-ray view rises ---------------------- */
    /* A semi-transparent NECK, not a ghost patient. The user's requirement is to
       read the anatomy through the skin without making the whole body see-through.
       The ramp now starts at 1.0 and falls to a floor of about 0.53 at full x-ray:
       it used to start at 0.95, which meant no step was ever fully opaque, so the
       patient's first impression was a faintly ghosted body with solid black hair
       floating over it. `solid` is where the skin stops writing as glass and
       starts occluding the anatomy behind it again. */
    const op = 1 - 0.47*A.xray;
    const solid = op > 0.90;
    P.skin.forEach(m=>{ m.opacity=op; m.transparent=!solid;
      m.depthWrite=solid || (m.userData && m.userData.keepDW===true); m.needsUpdate=true; });

    /* photoreal bust <-> clay ghost handover --------------------------------
       A dense organic scan-shell cannot alpha-ghost cleanly (thousands of
       overlapping hair/face facets blend into noise), while the single-surface
       clay ghost was purpose-built for it. So: the photoreal patient owns the
       opaque views; as the x-ray ramp starts the photoreal fades out over a
       narrow band and the clay ghost takes over the see-through steps. */
    /* photoreal bust <-> clay ghost handover --------------------------------
       The photoreal swap covers ONLY head+neck now (the clay v12 chest is the
       body), so the clay stays visible in every step — hiding it removed the
       patient's chest entirely (Alex's "no body" complaint). The dense scan
       shell cannot alpha-ghost cleanly, so through the x-ray band the photoreal
       fades to a low fixed ghost while the purpose-built clay keeps carrying
       the see-through look. */
    if(window.__BUST && window.__BUST.rt.parent){
      const B=window.__BUST;
      const f = 1 - Math.min(1, Math.max(0, (A.xray-0.03)/0.09));
      const op = 0.12 + 0.88*f;
      B.rt.visible=true; if(B.clay) B.clay.visible=true;
      const m=B.rt.material;
      if(op<0.999){ if(!m.transparent){ m.transparent=true; m.needsUpdate=true; } m.opacity=op; m.depthWrite=false; }
      else if(m.transparent){ m.transparent=false; m.needsUpdate=true; m.opacity=1; m.depthWrite=true; }
    }

    /* ---------- interior ------------------------------------------------- */
    P.inside.visible = true;
    P.thyroid.traverse(o=>{ if(!o.isMesh) return; const m=o.material;
      m.transparent=A.noduleHi>0.25; m.opacity=1-0.42*A.noduleHi; m.needsUpdate=true; });

    /* ---------- nodule emphasis ------------------------------------------ */
    /* The highlight is the material's own emissive, NOT a depth override. This
       used to set depthTest=false and renderOrder=6 while the nodule was
       highlighted, which meant the lump punched through whatever stood in front of
       it - the probe, the skin, the head - so it looked different depending on
       what you were looking at it through. Depth testing stays on: at every step
       where the nodule is meant to be seen the skin is translucent enough to show
       it, and the emissive is what makes it read through that skin. */
    P.nodule.traverse(o=>{ if(!o.isMesh) return; const m=o.material;
      m.emissiveIntensity=0.55+1.25*A.noduleHi;
      /* let the needle be seen inside the lump: while the highlight is up the
         nodule becomes a translucent red glow instead of an opaque egg that
         hides the very tip the step is about. */
      m.transparent=A.noduleHi>0.4; m.opacity=1-0.25*A.noduleHi;
      m.needsUpdate=true; });
    P.nodulePivot.scale.setScalar(1.15+0.45*A.noduleHi);

    /* ---------- hair ------------------------------------------------------
       The hair used to sit in the skin group, so it faded to 53% with the face and
       read as a dark ghost cap over a see-through head - reported by the user from
       more than one angle. Hair is dense, not a veil: it stays near-opaque at every
       step, and it is no longer one of the materials in P.skin. */
    if(P.G && P.G.hair) P.G.hair.traverse(o=>{ if(!o.isMesh) return; const m=o.material;
      m.transparent=true; m.opacity=0.92; m.depthWrite=true; m.needsUpdate=true; });

    /* ---------- probe and needle ----------------------------------------- */
    P.probe.visible = A.probe>0.03;
    P.probe.position.y = (A.probe>0.05 && !RM ? 0.0015*Math.sin(now/260) : 0);
    const active = A.needle>0.02 || A.passes>0.02;
    P.needle.visible = active;
    const slide = -(1-Math.min(1,A.needle))*0.075 + passSlide(now);
    P.needle.position.copy(NEEDLE_HOME).addScaledVector(AXIS, slide);

    /* ---------- dressing -------------------------------------------------- */
    /* Fade and settle instead of popping: the pad starts a few mm off the
       skin with a low opacity and lands as A.dressing reaches 1. */
    P.dressing.visible = A.dressing>0.03;
    P.dressing.traverse(o=>{ if(!o.isMesh) return; const m=o.material;
      const on=Math.min(1,Math.max(0,(A.dressing-0.03)/0.97));
      m.transparent=on<0.98; m.opacity=0.15+0.85*on; m.depthWrite=on>=0.98;
      m.needsUpdate=true; });
    if(P.dressing.userData.baseY===undefined) P.dressing.userData.baseY=P.dressing.position.y;
    P.dressing.position.y = P.dressing.userData.baseY + 0.004*(1-Math.min(1,Math.max(0,A.dressing)));

    /* ---------- camera ---------------------------------------------------- */
    /* Framing for every non-opening step is a FIXED NECK BOX anchored on the
       nodule (origin): the whole neck from a little above the skin cut to
       below the thyroid, plus whatever instrument is currently on screen.
       It used to fit the whole body (chest-centred, thyroid clipped off the
       top — the worst steps were the needle steps) and then a working set
       that changed with which instruments were visible, so the camera jumped
       between adjacent steps. One stable box, no jumps, chest excluded.
       The needle is deliberately NOT in the fit: its syringe dangles far off
       to the side and pulling the camera out for it makes the gland tiny;
       clipping the syringe is fine — the patient already knows what a
       syringe looks like. */
    const box=new THREE.Box3();
    const needleDeep=Math.max(A.needle, A.passes)>0.5;
    const working=A.xray>0.02||A.probe>0.05||A.needle>0.02||A.passes>0.02||A.dressing>0.03;
    if(!working){
      box.setFromObject(P.body);
    }else{
      if(needleDeep){
        /* Close-up box for the needle steps (Alex 2026-11-10, zoom request):
           ~124 mm wide — the 118 mm neck still fits with margin — centred on
           the nodule so the foot/entry/tip relationship fills the frame. */
        box.set(new THREE.Vector3(-0.062,-0.075,-0.055),
                new THREE.Vector3( 0.062, 0.050, 0.075));
      }else{
        box.set(new THREE.Vector3(-0.100,-0.130,-0.090),
                new THREE.Vector3( 0.100, 0.085, 0.105));
      }
      if(A.probe>0.05){
        /* Deep-needle steps (5-7): fit the probe FOOT, not the handle. The
           handle rising off-frame is the same trade the syringe already makes
           (documented above) — the relationship worth the pixels is the tip
           under the foot, in the nodule. ALEX 2026-11-10: zoom closer there. */
        const pb=new THREE.Box3().setFromObject(P.probe);
        if(needleDeep) pb.min.y += 0.45*(pb.max.y-pb.min.y);
        box.union(pb); }
      if(P.dressing.visible) box.union(new THREE.Box3().setFromObject(P.dressing));
    }
    /* fitDist fits the box corners with a 1.10 margin, so ANY factor below
       ~0.90 cuts fitted content off — the probe union did nothing while proc
       zoom pulled to 0.60. With the probe on screen floor the zoom at the fit
       distance (cycle 4 / N3: detector showed probe pixels on canvas row 0 at
       steps 4/6/7, 0 with the probe gone). Needle-only framing keeps its
       tighter 0.60 read; the syringe still clips by design. */
    let zm=(1-0.28*A.noduleHi)*(1-0.40*proc);
    /* floor split: with the whole probe fitted the floor was 0.98 (N3);
       during deep-needle steps the fit already dropped the handle, so 0.86
       is safe and brings the nodule/needle relationship much closer. */
    if(A.probe>0.5 && !needleDeep) zm=Math.max(zm, 0.98);
    else if(needleDeep) zm=Math.max(zm, 0.86);
    const dTarget=fitDist(box)*zoomMul*zm;
    dist+=(dTarget-dist)*Math.min(1,dt*3.0);
    box.getCenter(_lookT);
    if(!lookInit){ look.copy(_lookT); lookInit=true; }
    look.lerp(_lookT, Math.min(1,dt*3.0));
    camera.position.set(look.x+Math.sin(yaw)*Math.cos(pitch)*dist,
                        look.y+Math.sin(pitch)*dist,
                        look.z+Math.cos(yaw)*Math.cos(pitch)*dist);
    camera.lookAt(look);

    renderer.render(scene,camera);

    /* ---------- project labels -------------------------------------------- */
    const w=canvas.clientWidth, h=canvas.clientHeight;
    const PADX=48, PADY=30;
    const placed=[];
    LABELS.forEach((L,i)=>{
      const el=labelEls[i];
      const vis = A.labels>0.55 && L.shows(A);
      el.style.display = vis?'block':'none';
      if(!vis) return;
      v3.copy(L.pos).project(camera);
      /* keep callouts inside the canvas: at the default framing they landed on
         the canvas edge and the text was clipped by half */
      const x=Math.max(PADX,Math.min(w-PADX,(v3.x*0.5+0.5)*w)),
            y=Math.max(PADY,Math.min(h-PADY,(-v3.y*0.5+0.5)*h));
      /* pill size only re-measured when its text actually changed — reading
         offsetWidth forces layout, and this runs every frame */
      if(L._dw==null||L._t!==el.textContent){L._dw=el.offsetWidth;L._dh=el.offsetHeight;L._t=el.textContent;}
      placed.push({L,el,x,y,w:L._dw||60,h:L._dh||20});
    });
    /* de-overlap: at phone width the projected anchors crowd together and two
       pills sat on each other ("Thyroid gland" over "The lump", 390x844 step 6).
       Push vertically colliding pills apart, a few sweeps, then re-clamp. */
    for(let pass=0;pass<3&&placed.length>1;pass++){
      placed.sort((a,b)=>a.y-b.y);
      let dirty=false;
      for(let i=0;i<placed.length-1;i++){
        const a=placed[i], b=placed[i+1];
        const ox=Math.min(a.x+a.w/2,b.x+b.w/2)-Math.max(a.x-a.w/2,b.x-b.w/2);
        const oy=Math.min(a.y+a.h/2,b.y+b.h/2)-Math.max(a.y-a.h/2,b.y-b.h/2);
        if(ox>0&&oy>0){const s=(oy+4)/2; a.y-=s; b.y+=s; dirty=true;}
      }
      for(const p of placed){p.y=Math.max(PADY,Math.min(h-PADY,p.y));}
      if(!dirty) break;
    }
    for(const p of placed)
      p.el.style.transform='translate(-50%,-50%) translate('+p.x.toFixed(1)+'px,'+p.y.toFixed(1)+'px)';
  }

  /* fade helper: sets opacity on interior material groups without destroying
     their individual colours */

  function frame(now){ lastRaf=performance.now(); step(now); requestAnimationFrame(frame); }
  function startWatchdog(){ if(wdOn)return; wdOn=true;
    setInterval(()=>{ if(performance.now()-lastRaf>250) step(performance.now()); },33); }

  scene.updateMatrixWorld(true);
  setStep(0);
  requestAnimationFrame(frame);
  startWatchdog();

  /* ---- photoreal bust: adopt its texture after the first paint -----------
     See app_scene.js: the boot-parsed material samples its 2K map as a
     garbage mosaic (a boot-compiled program quirk of this WebGL context),
     while the identical material parsed and compiled post-paint renders
     clean — proven on this page by swapping both paths side by side. So
     the clay holds the face for the first moments, then the photoreal
     bust takes over in one clean transition. If any step fails, the clay
     stands: the patient is never lost. */
  if(GLB_BUST_B64 && THREE.GLTFLoader){
    const adopt=()=>{ try{
      let mine=null; scene.traverse(o=>{ if(o.name==='patient__bust_real') mine=o; });
      if(!mine){ console.warn('[bust] adopt: photoreal mesh missing'); return; }
      new THREE.GLTFLoader().parseAsync(glbBufferBust(), '').then(g=>{
        const grp=g.scene||(g.scenes&&g.scenes[0]); bumpBust(grp); let mm=null;
        if(grp) grp.traverse(o=>{ if(!mm && o.isMesh) mm=o; });
        if(!mm || !mm.material){ console.warn('[bust] adopt: no mesh'); return; }
        if(mm.material.map){
          /* trimesh exports a near-black baseColorFactor that multiplies the
             atlas into darkness — the texture carries all the colour */
          mm.material.color.setRGB(1,1,1);
          /* smart-projected atlas: islands inside [0,0.99], dilated margin —
             clamp at the edges (Repeat smears the opposite island edge in) */
          mm.material.map.wrapS=mm.material.map.wrapT=THREE.ClampToEdgeWrapping;
          mm.material.map.needsUpdate=true;
          mm.material.side=THREE.DoubleSide;
        }
        if(!mm.material.map){
          /* Geometry-only photoreal bust: the face arrives by runtime photo
             projection (armProj in app_scene), so an untextured twin is fine —
             give it skin material and arm the projection. */
          if(typeof PHOTO_B64==='undefined' || !PHOTO_B64){ console.warn('[bust] adopt: no texture and no photo'); return; }
          mm.material=new THREE.MeshPhysicalMaterial({color:0xefd0b4,roughness:0.62,metalness:0.0,sheen:0.35,sheenRoughness:0.7,sheenColor:new THREE.Color(0xffd8c0)});
          if(window.__armProj) window.__armProj(mm.material);
          mm.material.side=THREE.DoubleSide;
        }
        /* Attach the freshly parsed mesh rather than dressing the boot mesh in
           it: a program bound to the boot-created mesh/object graph keeps the
           bad texture path in this context, while a mesh added post-paint
           renders clean (V1/V2 swap tests). The boot mesh stays in the scene
           hidden — the needle/probe/dressing raycasts keep using its
           (identical) geometry. */
        mm.name='patient__bust_rt';
        // side must stay DoubleSide (the scan shell has mixed winding;
        // FrontSide culls half the faces into see-through shards)
        mine.parent.add(mm);
        /* The TRELLIS shell is flatter front-to-back than the clay it
           replaces (measured neck-front 34.7 mm vs anatomy front ~79 mm),
           which would let the thyroid pierce the skin. The boot pass in
           app_app already slid the parsed bust forward onto the clay's
           surface plane before anchors were derived; the adopted twin takes
           the same transform (same file, same parent). */
        mm.position.copy(mine.position);
        /* trimesh centres POSITION and hides the world offset in the gltf node
           TRS; adopting the bare mesh drops that node. Align by world box —
           identical geometry, so a centre match pins the full transform. */
        {
          mine.updateWorldMatrix(true,false);
          const b1=new THREE.Box3().setFromObject(mine);
          const b2=new THREE.Box3().setFromObject(mm);
          const d=new THREE.Vector3().subVectors(b1.getCenter(new THREE.Vector3()), b2.getCenter(new THREE.Vector3()));
          mm.position.add(d);
        }
        mine.visible=false;
        const clay=scene.getObjectByName('patient__bust');
        if(clay){ clay.visible=false;
          if(clay.material && P.skin.indexOf(clay.material)<0) P.skin.push(clay.material); }  // clay must fade with the rest when it takes over
        window.__BUST={rt:mm, clay:clay||null};        // frame-loop handover to the clay ghost (see below)
        console.log('[bust] photoreal bust live');
      }).catch(e=>console.warn('[bust] adopt parse failed; clay bust stands', e));
    }catch(e){ console.warn('[bust] adopt failed; clay bust stands', e); } };
    // rAF is throttled in background tabs; a timer always fires. 1.2 s after
    // the loop starts is comfortably past first paint.
    setTimeout(adopt, 1200);
  }
  }
  bustDone.then(startScene).catch(e=>console.warn('[scene] model load failed', e));
})();
