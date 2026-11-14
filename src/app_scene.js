function buildThreeScene(THREE, root, bustGroup){
  const scene=new THREE.Scene();
  scene.add(new THREE.AmbientLight(0x8899bb,0.75));
  const key=new THREE.DirectionalLight(0xfff2e4,1.15); key.position.set(0.5,1.2,0.9);
  scene.add(key);
  /* Fill from FRONT-left, desaturated. Two bugs in the old back-left blue
     fill: it never reached the front of the chest, so that area was lit only
     by blue from behind -> a cold blue-grey "dirty smudge" patch on the warm
     skin (pixel detector: 350 interior navy px at step 1); and moving a
     saturated cool fill to the front only spread the smudge (2416 px).
     0xc4ccd4 front-left reads neutral warm-neutral: 0 navy px, 0 dark px,
     mean luminance 145 -> 153. */
  const fill=new THREE.DirectionalLight(0xc4ccd4,0.55); fill.position.set(-0.8,0.4,0.6);
  scene.add(fill);
  /* Under-fill. With a real head on the neck the jaw overhangs the throat, and
     the key light alone leaves that whole region as a black crease that reads
     as a seam in the model. A weak warm light from below-front lifts it. */
  const under=new THREE.DirectionalLight(0xffd8bf,0.42); under.position.set(0.1,-0.9,0.7);
  scene.add(under);

  root.updateMatrixWorld(true);
  const byRole={};
  root.traverse(o=>{ if(!o.isMesh) return;
    (byRole[o.userData.role]=byRole[o.userData.role]||[]).push(o); });

  const G={};
  for(const r in byRole){
    const g=new THREE.Group(); g.name=r; G[r]=g;
    byRole[r].forEach(o=>{
      const isNeedle=(r==='needle'), isProbe=(r==='probe');
      o.material=new THREE.MeshStandardMaterial({
        color:ROLE_COL[r]!==undefined?ROLE_COL[r]:0x999999,
        roughness:isNeedle?0.45:(isProbe?0.45:0.6),
        metalness:isNeedle?0.25:(isProbe?0.30:0.0), side:THREE.DoubleSide,
        emissive:r==='nodule'?0xd97e22:0x000000, emissiveIntensity:0});
      g.add(o);
    });
  }
  const shell=new THREE.Group(); scene.add(shell);
  for(const r in G) shell.add(G[r]);
  /* the GLB still carries the department's own body meshes, but they are laid
     out supine with the head detached from the neck, so they stay hidden; the
     authored bust takes their place. The neck muscles stay hidden too: they
     overrun the new skin and their shape is already carried by the bust. */
  ['strap','skeletalmuscle'].forEach(r=>{ if(G[r]) G[r].visible=false; });
  ['patient__head','patient__neck','patient__shoulders'].forEach(nm=>{
    const o=shell.getObjectByName(nm); if(o) o.visible=false;
  });

  const inside=new THREE.Group();
  ['thyroid','nodule','airway','parathyroid','soft']
    .forEach(r=>{ if(G[r]) inside.add(G[r]); });
  ['Oropharynx','Tongue'].forEach(nm=>{
    const o=inside.getObjectByName('airway__'+nm)||inside.getObjectByName('soft__'+nm);
    if(o) o.visible=false;
  });
  shell.add(inside);

  /* ---- teaching scale for the two structures the page is about ------------
     The thyroid and the nodule are life size, which on a neck 12 cm wide is
     small enough to be hard to read at phone scale. The user's requirement is
     that both be identifiable at first glance, so they are scaled up modestly
     about their own centres; every position stays exactly where the anatomy puts
     it, and the needle is still anchored to the nodule centroid afterwards. */
  (function(){
    const grow=(grp, k)=>{ if(!grp) return;
      const c=new THREE.Box3().setFromObject(grp).getCenter(new THREE.Vector3());
      const pv=new THREE.Group(); pv.position.copy(c);
      [...grp.children].forEach(o=>{ o.position.sub(c); pv.add(o); });
      pv.scale.setScalar(k); grp.add(pv); };
    /* ALEX 2026-11-10: thyroid and trachea were NOT to scale with the neck.
       Measured in the GLB (trimesh, world transforms): gland 48.6 mm wide,
       trachea 27.2 mm. The old x1.26 put the gland at 52% of neck width and
       the x1.15 trachea at 27% — real ratios are ~41% and ~23%. Both teaching
       boosts are removed; the nodule keeps its x1.30 because it is the
       teaching target and life-size it is a freckle on a phone. */
    grow(G.thyroid, 1.0);
    grow(G.nodule, 1.30);
    /* The pyramidal/Riedel lobe in the department segmentation is a 22 mm
       tongue off the isthmus midline — a real variant, but the longest seen
       and the first thing the eye catches ("the thyroid has a LONG lobe").
       A GLB re-export needs your approval, so it is trimmed at load: inside
       a |x|<6 mm midline window, vertex heights above the saddle (y0 1.476 m)
       collapse to 18% of their excess — a calm 2 mm bump where the lobe was.
       The clamp runs in WORLD space through matrixWorld so it is independent
       of the grow() reparenting above. */
    shell.updateMatrixWorld(true);
    (function(){
      const m=G.thyroid&&G.thyroid.getObjectByName('thyroid__Thyroid gland');
      if(!m||!m.geometry) return;
      const pa=m.geometry.getAttribute('position'); if(!pa) return;
      const iw=new THREE.Matrix4().copy(m.matrixWorld).invert();
      const p=new THREE.Vector3(), Y0=1.476, K=0.18;
      for(let i=0;i<pa.count;i++){
        p.fromBufferAttribute(pa,i).applyMatrix4(m.matrixWorld);
        if(Math.abs(p.x)<0.006&&p.y>Y0){
          p.y=Y0+(p.y-Y0)*K; p.applyMatrix4(iw);
          pa.setXYZ(i,p.x,p.y,p.z);
        }
      }
      pa.needsUpdate=true;
      m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox();
    })();
    /* The trachea is the other structure the text names, and it had never been
       scaled. Scale the trachea MESH about its own centre rather than the whole
       airway group: the group also holds the oropharynx, laryngopharynx and
       epiglottis, and growing all of that about the group centre would push the
       upper airway up through the jaw. This takes the trachea from 27 mm to 31 mm
       radially - the "slightly bigger" that was asked for - and it stays well
       inside the neck, because the neck is ~118 mm wide and the trachea sits on
       its axis. */
    (function(){
      const m=G.airway && G.airway.getObjectByName('airway__Trachea');
      if(!m || !m.geometry) return;
      const pa=m.geometry.getAttribute('position'); if(!pa) return;
      const c=new THREE.Box3().setFromBufferAttribute(pa).getCenter(new THREE.Vector3()), k=1.0;
      for(let i=0;i<pa.count;i++)
        pa.setXYZ(i, c.x+(pa.getX(i)-c.x)*k, c.y+(pa.getY(i)-c.y)*k, c.z+(pa.getZ(i)-c.z)*k);
      pa.needsUpdate=true;
    })();
  })();

  /* ---- skin envelope, fitted to the viscera ------------------------------ */
  /* Skin was the reference build's pale near-white; patient feedback 2026-11-10
     ("I'd be scared to see this") called it corpse-wax, so it is now a warm
     light tan — more human, still stylized. Watch the trade-off the original
     note flagged: the viscera read THROUGH this skin in the x-ray steps, so if
     the gland/muscles go muddy against the tan, lift it toward 0xf4dfc8. */
  const SKIN_MAT=()=>new THREE.MeshPhysicalMaterial({color:0xefd0b4,roughness:0.62,
    clearcoat:0.2,clearcoatRoughness:0.6,side:THREE.DoubleSide,transparent:false});
  function buildBody(contents){
    const box=new THREE.Box3(), v=new THREE.Vector3();
    contents.forEach(o=>{ const pa=o.geometry.getAttribute('position'); if(!pa) return;
      for(let i=0;i<pa.count;i+=2){
        v.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld); box.expandByPoint(v); } });
    const zc=(box.min.z+box.max.z)/2, ylo=box.min.y, yhi=box.max.y;
    const NB=40, dy=(yhi-ylo)/(NB-1), r=new Array(NB).fill(0);
    contents.forEach(o=>{ const pa=o.geometry.getAttribute('position'); if(!pa) return;
      for(let i=0;i<pa.count;i++){
        v.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld);
        let b=Math.round((v.y-ylo)/dy); if(b<0)b=0; if(b>NB-1)b=NB-1;
        const d=Math.hypot(v.x, v.z-zc); if(d>r[b]) r[b]=d; } });
    for(let i=0;i<NB;i++) if(r[i]===0) r[i]=i?r[i-1]:(r.find(x=>x>0)||0.04);
    const sm=r.slice();
    for(let pass=0;pass<3;pass++) for(let i=0;i<NB;i++){
      const a=sm[Math.max(0,i-2)], b=sm[Math.min(NB-1,i+2)];
      sm[i]=(sm[i]*2+a+b)/4;
    }
    const margin=0.014, rB=sm[0]+margin, rT=sm[NB-1]+margin;
    const yB=ylo-0.085, yT=yhi+0.055;
    const pts=[[rB*1.06,yB],[rB*1.02,yB+0.034],[rB*1.00,ylo]];
    for(let i=1;i<NB-1;i++) pts.push([sm[i]+margin, ylo+i*dy]);
    pts.push([rT,yhi],[rT*0.94,yhi+0.026],[rT*0.74,yT]);
    const g=new THREE.Group(); g.name='body';
    g.userData.zc=zc; g.userData.pts=pts;
    const neck=new THREE.Mesh(new THREE.LatheGeometry(
      pts.map(p=>new THREE.Vector2(p[0],p[1])),64),SKIN_MAT());
    neck.scale.set(1.10,1,0.94);
    neck.position.set(0,0,zc);
    g.add(neck);
    return g;
  }
  shell.updateMatrixWorld(true);
  const contents=[]; inside.traverse(o=>{ if(o.isMesh) contents.push(o); });
  /* ---- body ------------------------------------------------------------
     The authored bust from the GLB is the skin: a lofted head, neck and
     shoulders fitted so the reported needle entry point lies on its surface.
     If a build ever ships without it, the old fitted envelope is the fallback
     so the page still renders something. */
  let BUST=shell.getObjectByName('patient__bust');
  let REALBUST=false;
  /* Photoreal patient bust (image-to-3D of a photogrammetric-quality portrait,
     texture baked, registration/trim baked into the GLB). It replaces ONLY the
     clay skin: thyroid, nodule, needle, probe stay hand-built. If the payload
     is missing or fails to parse, the clay bust stands — the page must never
     lose the patient. */
  if(bustGroup){
    try{
      const bs=bustGroup;
      let m=null; bs.traverse(o=>{ if(!m && o.isMesh) m=o; });
      if(m){ m.name='patient__bust_real';
        /* VISIBLE from frame one. The old "boot programs compile a mosaic"
           diagnosis was made while the bake genuinely desynced UVs (the
           process=True weld bug, fixed 2026-11-12); with clean UVs the boot
           mesh renders fine, and hiding it left patients staring at a
           headless neck for the whole payload parse (Alex 2026-11-13).
           app_app still adopts a post-paint twin as insurance: if the twin
           never lands, this mesh simply stays — textured, with a head. */
        BUST=m; REALBUST=true;
        /* Boot-context programs render this mesh as extruded shards no matter
           the material (bustBody re-assigns one anyway) — the clean textured
           twin lands post-paint; meanwhile the mesh wears a flat MeshBasic
           skin tone, assigned after bustBody (it overwrites before that). */
        /* the clay envelope in the shipped scene GLB is a headless chest
           (its head came from the photoreal swap); while a photoreal mesh
           stands, it must not peek under it. The ghost handover re-shows it
           per-frame once __BUST exists, so keep it in standby, not deleted. */
        /* v12 clay is the HEADLESS body — it must stay visible: the photoreal
           swap only covers head+neck. (Old full-torso bust needed this hidden
           to avoid a double chest; that design is gone.) */
        console.log('[bust] photoreal mesh live from boot; twin adoption as insurance'); }
    }catch(e){ console.warn('[bust] photoreal bust failed; clay bust stands', e); }
  }
  function bustBody(bust){
    const g=new THREE.Group(); g.name='body';
    if(!(bust.material && bust.material.map)) bust.material=SKIN_MAT();
    bust.material.side=THREE.FrontSide;   // a closed shell can be single sided
    if(REALBUST) bust.material.side=THREE.DoubleSide;   // open clavicle cut: no cap
    g.add(bust);
    g.userData.zc=0;
    return g;
  }
  const body=BUST?bustBody(BUST):buildBody(contents);
  if(REALBUST && !(BUST.material && BUST.material.map)) BUST.material=new THREE.MeshBasicMaterial({color:0xe9c8a8, side:THREE.DoubleSide});
  /* ---- photoreal face projection ----------------------------------------
     A portrait painted onto the head skin in the fragment shader by
     orthographic WORLD-space projection along the face normal (+z is the
     patient's face direction in the world rig). The photo IS the face: the
     knob geometry for eyes/brows/lips and the hair cap hide, so nothing
     protrudes from the skin. Works for ANY head mesh (clay or the adopted
     photoreal twin) because it keys off world position — armProj() is
     exposed so app_app can arm the post-paint twin too. All calibration
     lives in window.__PJ for the live QA loop. */
  const HAVE_PHOTO = typeof PHOTO_B64!=='undefined' && !!PHOTO_B64;
  let pjTex=null;
  const PJ={cx:0.49, cy:0.02, kx:1.96, ky:2.35, hcx:0.003, ax:0, ay:1, az:0,
            chinY:-0.33, crownY:0.236, halfW:0.108, op:1.0};
  window.__PJ=PJ;
  window.__PJmats=[];
  function armProj(mat){
    if(!HAVE_PHOTO) return;
    if(!pjTex){ pjTex=new THREE.TextureLoader().load(PHOTO_B64); pjTex.colorSpace=THREE.SRGBColorSpace; }
    mat.onBeforeCompile=(sh)=>{
      sh.uniforms.PJtex={value:pjTex};
      sh.uniforms.PJc={value:new THREE.Vector2(PJ.cx,PJ.cy)};
      sh.uniforms.PJk={value:new THREE.Vector2(PJ.kx,PJ.ky)};
      sh.uniforms.PJm={value:new THREE.Vector3(PJ.chinY,PJ.crownY,PJ.halfW)};
      sh.uniforms.PJh={value:new THREE.Vector2(PJ.hcx,0)};
      sh.uniforms.PJt={value:new THREE.Vector3(PJ.ax||0,PJ.ay||1,PJ.az||0)};
      sh.uniforms.PJo={value:PJ.op};
      sh.uniforms.PJov={value:PJ.ov===undefined?1.0:PJ.ov};
      sh.uniforms.PJf={value:new THREE.Vector2(PJ.f0===undefined?-0.05:PJ.f0,PJ.f1===undefined?0.25:PJ.f1)};
      sh.vertexShader=sh.vertexShader
        .replace('#include <common>','#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.0)).xyz; vWN=normalize(mat3(modelMatrix)*normal);');
      sh.fragmentShader=sh.fragmentShader
        .replace('#include <common>','#include <common>\nuniform sampler2D PJtex; uniform vec2 PJc; uniform vec2 PJk; uniform vec3 PJm; uniform vec2 PJh; uniform vec3 PJt; uniform float PJo; uniform float PJov; uniform vec2 PJf;\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <map_fragment>',
          '#include <map_fragment>\n'+
          '{ float front=smoothstep(PJf.x,PJf.y,vWN.z);\n'+
          '  vec3 d=vWP-vec3(PJh.x,PJm.y,0.0);\n'+
          '  vec2 q=vec2(d.x, dot(d,PJt));\n'+
          '  float inH=smoothstep(PJm.x,PJm.x+0.05,q.y)*(1.0-smoothstep(PJm.z,PJm.z+0.04,abs(q.x)));\n'+
          '  vec2 uv=vec2(PJc.x - q.x*PJk.x, PJc.y - q.y*PJk.y);\n'+
          '  vec3 pc=texture2D(PJtex, clamp(uv,vec2(0.002),vec2(0.998))).rgb;\n'+
          '  diffuseColor.rgb=mix(diffuseColor.rgb, pc, clamp(front*inH*PJo*PJov,0.0,1.0)); }');
      mat.userData.sh=sh;
    };
    mat.needsUpdate=true;
    if(window.__PJmats.indexOf(mat)<0) window.__PJmats.push(mat);
  }
  window.__armProj=armProj;
  setInterval(()=>{ for(const m of window.__PJmats){ const sh=m.userData.sh; if(!sh) continue;
      sh.uniforms.PJc.value.set(PJ.cx,PJ.cy); sh.uniforms.PJk.value.set(PJ.kx,PJ.ky);
      sh.uniforms.PJm.value.set(PJ.chinY,PJ.crownY,PJ.halfW);
      sh.uniforms.PJh.value.set(PJ.hcx,0); sh.uniforms.PJo.value=PJ.op;
      sh.uniforms.PJt.value.set(PJ.ax||0,PJ.ay||1,PJ.az||0); sh.uniforms.PJov.value=(PJ.ov===undefined?1.0:PJ.ov); sh.uniforms.PJf.value.set(PJ.f0===undefined?-0.05:PJ.f0,PJ.f1===undefined?0.25:PJ.f1); } },250);
  if(HAVE_PHOTO && !REALBUST){
    ['eye','iris','brow','lip','mouth','hair'].forEach(r=>{ if(G[r]) G[r].visible=false; });
    body.traverse(o=>{ if(!o.isMesh) return;
      const mat=o.material; if(mat && (mat.isMeshStandardMaterial||mat.isMeshPhysicalMaterial)) armProj(mat); });
    console.log('[face] photo projection armed; knobs hidden');
  }
  /* The facial detail - eyeballs, irises, eyebrows, lips and the mouth line - is
     separate geometry so it can carry its own colour. It has to fade WITH the
     skin: left opaque it would float as a solid mouth and eyes over a ghost of a
     face at the see-through steps. The nostril marks are gone: two dark ovals at
     that scale only ever read as dots. */
  ['eye','iris','brow','lip','mouth'].forEach(r=>{
    if(REALBUST){ if(G[r]) G[r].visible=false; return; }   // face is painted on the real bust
    if(G[r] && G[r].parent!==body) body.add(G[r]);
  });
  /* The HAIR is deliberately NOT in that group. It was, on the reasoning that an
     opaque cap over a see-through head reads as a floating wig - and it does. But
     fading it instead only traded one fault for another: at 53% a near-black cap
     over a translucent head reads as a dark ghost, which the user reported from
     more than one angle. Hair is dense geometry, not a veil, so it goes on `shell`
     (same anchor, `body` carries no transform, so this is transform-neutral) and
     app_app.js holds it near-opaque at every step. The real fix for "floating wig"
     is the hair's SHAPE (hair.py), not its opacity. */
  if(G.hair){ if(REALBUST) G.hair.visible=false;   // hair is baked into the real bust
    else if(G.hair.parent!==shell) shell.add(G.hair); }
  /* ---- dressing: dock it onto the real skin ------------------------------
     The exported dressing is authored inside the body. The old code pushed it
     radially outward from a body of revolution, which against a real bust left
     it floating in space beside the neck. Instead: find the nearest point on
     the skin surface, take the outward normal there, then rotate the pad so its
     thin axis follows that normal, offset it clear of the surface, and scale it
     so it reads as a dressing at phone size. */
  const skinMeshes=[]; body.traverse(o=>{ if(o.isMesh) skinMeshes.push(o); });
  const _np=new THREE.Vector3(), _nn=new THREE.Vector3();
  function nearestSkin(p, outPoint, outNormal){
    let bestD=Infinity;
    skinMeshes.forEach(o=>{
      const pa=o.geometry.getAttribute('position'); if(!pa) return;
      const na=o.geometry.getAttribute('normal');
      for(let i=0;i<pa.count;i++){
        _np.fromBufferAttribute(pa,i);
        const d=_np.distanceToSquared(p);
        if(d<bestD){ bestD=d; outPoint.copy(_np);
          if(na){ outNormal.fromBufferAttribute(na,i).normalize(); } else { outNormal.set(0,0,1); } }
      } });
    return bestD;
  }
  const dressP=new THREE.Box3().setFromObject(G.dressing).getCenter(new THREE.Vector3());
  const dockP=new THREE.Vector3(), dockN=new THREE.Vector3();
  nearestSkin(dressP, dockP, dockN);
  const outwardToSkin=new THREE.Vector3().subVectors(dockP, dressP);
  if(outwardToSkin.lengthSq()>0 && dockN.dot(outwardToSkin)<0) dockN.negate();
  if(dockN.lengthSq()<0.5) dockN.copy(outwardToSkin).normalize();
  const DRESS_LIFT=0.006, DRESS_SCALE=2.0;
  const dq=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1), dockN);
  const _dp=new THREE.Vector3();
  [...G.dressing.children].forEach(o=>{
    _dp.subVectors(o.position, dressP).multiplyScalar(DRESS_SCALE).applyQuaternion(dq);
    o.position.copy(dressP).add(_dp).addScaledVector(dockN, DRESS_LIFT);
    o.quaternion.premultiply(dq);
    o.scale.multiplyScalar(DRESS_SCALE);
  });
  shell.add(body);
  shell.updateMatrixWorld(true);

  /* ---- nodule pivot: the lesion is scaled on highlight ------------------- */
  const nodC=new THREE.Box3().setFromObject(G.nodule).getCenter(new THREE.Vector3());
  const nodulePivot=new THREE.Group(); nodulePivot.position.copy(nodC);
  [...G.nodule.children].forEach(o=>{ o.position.sub(nodC); nodulePivot.add(o); });
  G.nodule.add(nodulePivot);

  /* ---- anchor the whole scene on the nodule ------------------------------ */
  /* Reported skin entry, restored with the model: this is the value the pre-graft build used, because
     the entry has to lie on THIS bust. It was re-derived for the grafted head, and the graft has now
     been reverted - the earlier model was judged better and the head/neck is its own. If the bust ever
     changes again, re-derive it by casting the needle's axis from the nodule out to the skin.
     Original note (grafted head):
     The sculpt's neck is not the loft's, and the shoulder junction moved from
     1.365 to 1.420 to shorten the visible neck, so the entry was recomputed both
     times by casting the needle's own axis from the nodule out to the skin:
     now (-0.0495, 1.4169, 0.0524), which is 77.2 mm of travel from the nodule.
     Direction is unchanged (entry lateral-inferior-anterior of the nodule,
     needling past the trachea), only the point moved. */
  const ENTRY_G=new THREE.Vector3(-0.0462,1.4216,0.049);
  let AXIS=new THREE.Vector3().subVectors(nodC,ENTRY_G).normalize();
  /* On the photoreal bust the skin sits where the scan put it, not where the
     clay was modelled: slide the entry along the needle axis onto THIS skin,
     2 mm clear of the surface, and re-point the axis at the nodule. Direction
     stays lateral-inferior-anterior, so the approach is still the real one. */
  if(REALBUST){
    const _rc=new THREE.Raycaster(
      nodC.clone().addScaledVector(AXIS,0.15), AXIS.clone().negate(), 0, 0.25);
    const _hits=_rc.intersectObjects(skinMeshes, false);
    const _h=_hits.find(t=>t.point.z>nodC.z);
    if(_h){
      ENTRY_G.copy(_h.point).addScaledVector(AXIS,-0.002);
      AXIS.copy(nodC).sub(ENTRY_G).normalize();
      console.log('[bust] entry re-derived on real skin at '
        +_h.point.toArray().map(v=>v.toFixed(3)).join(','));
    } else console.warn('[bust] no skin hit on needle axis; keeping authored entry');
  }
  const shaft=G.needle.getObjectByName('needle__shaft')||G.needle.children[0];
  const sv=new THREE.Vector3(), tip=new THREE.Vector3(); let best=-1e9;
  if(shaft && shaft.geometry){
    shaft.updateMatrix();
    const pa=shaft.geometry.getAttribute('position');
    for(let i=0;i<pa.count;i++){
      sv.fromBufferAttribute(pa,i).applyMatrix4(shaft.matrix);
      const t=sv.dot(AXIS); if(t>best){ best=t; tip.copy(sv); }
    }
  }
  /* ---- orient the needle along the insertion axis -------------------------
     The authored needle points in its own arbitrary direction, so translating it
     until the tip reached the nodule left the SHAFT hanging in mid-air beside the
     neck. Rotate the assembly about its tip until its own long axis lies along
     the insertion axis (skin entry -> nodule), then translate the tip onto the
     nodule. Rotating about the tip first keeps the tip where it belongs. */
  const hub=G.needle.getObjectByName('needle__syringe')||G.needle.children[0];
  const hv=new THREE.Vector3(), _m=new THREE.Matrix4();
  hub.updateMatrix();
  const hp=hub.geometry.getAttribute('position');
  const hubC=new THREE.Vector3();
  for(let i=0;i<hp.count;i++){ hv.fromBufferAttribute(hp,i).applyMatrix4(hub.matrix); hubC.add(hv); }
  hubC.divideScalar(hp.count);
  const ownAxis=new THREE.Vector3().subVectors(tip,hubC).normalize();
  if(ownAxis.lengthSq()>0.5 && AXIS.lengthSq()>0.5){
    const q=new THREE.Quaternion().setFromUnitVectors(ownAxis,AXIS);
    const _tp=new THREE.Vector3(), _dp=new THREE.Vector3();
    [...G.needle.children].forEach(o=>{
      _dp.subVectors(o.position,tip).applyQuaternion(q);
      o.position.copy(tip).add(_dp);
      o.quaternion.premultiply(q);
    });
  }
  const aim=new THREE.Vector3().subVectors(nodC,tip);
  [...G.needle.children].forEach(o=>{ o.position.add(aim); });
  const NEEDLE_HOME=G.needle.position.clone();

  /* ---- make sure the needle actually clears the skin ----------------------
     The tip is in the nodule; the shaft has to reach from there back out through
     the skin, or the needle appears to begin inside the neck. Stretch the shaft
     AWAY from the tip (never move the tip) until its far end clears the skin. */
  (function(){
    const sh=G.needle.getObjectByName('needle__shaft');
    if(!sh||!sh.geometry) return;
    const _sp=new THREE.Vector3(), _sn=new THREE.Vector3(), _q=new THREE.Vector3();
    // how far is the skin from the nodule, measured along the needle axis?
    let skinDist=1e9;
    for(let t=-0.01;t<=0.11;t+=0.002){
      _q.copy(nodC).addScaledVector(AXIS,t);
      const d=nearestSkin(_q.clone(), _sp, _sn);
      if(d<skinDist) skinDist=d;
    }
    skinDist=Math.sqrt(skinDist);
    sh.updateMatrix();
    const pa=sh.geometry.getAttribute('position');
    const _v=new THREE.Vector3(); let lo=1e9, hi=-1e9;
    for(let i=0;i<pa.count;i++){ _v.fromBufferAttribute(pa,i).applyMatrix4(sh.matrix);
      const t=_v.dot(AXIS); if(t<lo)lo=t; if(t>hi)hi=t; }
    const have=hi-lo, need=skinDist+0.015;    // N14: far end 1.5 cm past the skin (was 2.5) —
    /* the syringe hung a visibly loose span above the neck between passes;
       at 1.5 cm it sits over the site like a real hand-held syringe does.
       The TIP clearance is unaffected (still ~0.8 mm past the skin at full
       withdrawal); this only shortens the visible shaft/syringe stand-off. */
    /* The stretch pushes along the WORLD axis but used to write it into LOCAL
       vertex coordinates. After the assembly was rotated onto the insertion
       axis, mesh.local != world, so the push skewed the shaft sideways off its
       own hub — the kinked needle. Push in world space, transform back. */
    const mi=new THREE.Matrix4().copy(sh.matrix).invert();
    if(need>have){
      const stretch=need-have;
      for(let i=0;i<pa.count;i++){
        _v.fromBufferAttribute(pa,i).applyMatrix4(sh.matrix);
        const f=(_v.dot(AXIS)-lo)/Math.max(1e-6,have);   // 1 at the tip, 0 at the hub end
        _v.addScaledVector(AXIS,-(1-f)*stretch).applyMatrix4(mi);
        pa.setXYZ(i,_v.x,_v.y,_v.z);
      }
      pa.needsUpdate=true;
      console.log('[needle] stretched '+stretch.toFixed(3)+' m so the hub clears the skin');
    }
    /* ---- teaching thickness -------------------------------------------
       A 21G needle is 0.7 mm; on a phone it is a hairline against grey skin
       and the needle steps read as nothing. Same teaching-scale logic the
       thyroid and the nodule already use, about the insertion axis. */
    const NEEDLE_THICKEN=2.6, _pp=new THREE.Vector3();
    for(let i=0;i<pa.count;i++){
      _v.fromBufferAttribute(pa,i).applyMatrix4(sh.matrix);
      _pp.subVectors(_v,nodC); _pp.addScaledVector(AXIS,-_pp.dot(AXIS));  // radial offset
      if(_pp.lengthSq()>1e-12) _v.addScaledVector(_pp,NEEDLE_THICKEN-1);
      _v.applyMatrix4(mi);
      pa.setXYZ(i,_v.x,_v.y,_v.z);
    }
    pa.needsUpdate=true;

    /* ---- stitch the needle assembly -------------------------------------
       The three authored meshes (shaft, hub, syringe) meet with 2–3 mm
       butt-gaps; on a phone every gap reads as a detached floating segment
       and the needle stops reading as one instrument. Measure each mesh's
       extent along the insertion axis and slide the hub, then the syringe,
       inward until each joint overlaps ~6 mm. The shaft — and therefore the
       tip inside the nodule — never moves. */
    (function(){
      const getMesh=(nm)=>{let r=null;G.needle.traverse(o=>{if(o.isMesh&&o.name.indexOf(nm)===0)r=o;});return r;};
      const hubM=getMesh('needle__hub'), syrM=getMesh('needle__syringe');
      if(!hubM||!syrM){ console.log('[needle] stitch skipped (mesh missing)'); return; }
      G.needle.updateMatrixWorld(true);
      const _q=new THREE.Vector3();
      const trange=(msh)=>{const pa=msh.geometry.getAttribute('position');
        let lo=1e9,hi=-1e9;
        for(let i=0;i<pa.count;i++){ _q.fromBufferAttribute(pa,i).applyMatrix4(msh.matrixWorld);
          const t=_q.dot(AXIS); if(t<lo)lo=t; if(t>hi)hi=t; }
        return {lo,hi};};
      const OV=0.006;
      const s=trange(sh), h0=trange(hubM);
      let d1=0;
      if(s.lo > h0.hi - OV){ d1 = s.lo - h0.hi + OV;
        if(d1>0) hubM.position.addScaledVector(AXIS,d1); }
      hubM.updateMatrixWorld(true);
      const h1=trange(hubM), y=trange(syrM);
      let d2=0;
      if(h1.lo > y.hi - OV){ d2 = h1.lo - y.hi + OV;
        if(d2>0) syrM.position.addScaledVector(AXIS,d2); }
      console.log('[needle] stitched joints: hub+'+d1.toFixed(4)+' syringe+'+d2.toFixed(4));
    })();
  })();

  /* ---- rest the ultrasound probe on the neck -----------------------------
     The probe is authored pointing anteriorly from about the jaw, so it hung in
     the air over the face. A transducer is held with its face flat on the skin,
     over the target, with the body pointing away from the neck. Find the skin in
     front of the nodule, then rotate the probe so its contact face lies in that
     surface and translate it until the face is ON the skin with a hair of contact. */
  (function(){
    const face=G.probe.getObjectByName('probe__footprint');
    const body=G.probe.getObjectByName('probe__body')||G.probe.children[0];
    if(!body) return;
    /* Anchor 26 mm in front of the nodule put the seek point INSIDE the
       photoreal shell (skin front ~80 mm), and the old vertex scan then found
       the nearest VERTEX — a sparse one — so the probe buried itself. Raycast
       from behind the nodule outward instead: the first intersection along the
       outward ray is the true outer surface, wherever the skin actually lies. */
    const deep=nodC.clone().add(new THREE.Vector3(-0.004, -0.004, 0.0));
    const _rc2=new THREE.Raycaster(deep, new THREE.Vector3(0,0,1), 0, 0.25);
    /* Dock to the frontmost skin: in the see-through steps the clay ghost is
       what the user SEES (it sits slightly forward of the photoreal shell at
       mid-neck), so the probe must rest on whichever surface faces it. */
    const clayM=shell.getObjectByName('patient__bust');
    const targets=clayM?[...skinMeshes, clayM]:skinMeshes;
    const _ph=_rc2.intersectObjects(targets, false).find(t=>t.face);
    if(!_ph) return;
    const sp=_ph.point.clone(), sn=_ph.face.normal.clone()
      .applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(_ph.object.matrixWorld)).normalize();
    if(sn.z<0) sn.negate();                        // outward, whatever the winding
    if(sn.lengthSq()<0.25) return;
    const faceC=new THREE.Box3().setFromObject(face||body).getCenter(new THREE.Vector3());
    const bodyC=new THREE.Box3().setFromObject(body).getCenter(new THREE.Vector3());
    const own=new THREE.Vector3().subVectors(faceC,bodyC).normalize();   // body -> contact face
    if(own.lengthSq()<0.25) return;
    const q=new THREE.Quaternion().setFromUnitVectors(own, sn.clone().negate());
    const _dp=new THREE.Vector3();
    [...G.probe.children].forEach(o=>{
      _dp.subVectors(o.position,faceC).applyQuaternion(q);
      o.position.copy(faceC).add(_dp);
      o.quaternion.premultiply(q);
    });
    const fc2=new THREE.Box3().setFromObject(face||body).getCenter(new THREE.Vector3());
    /* fc2 is the footprint BOX CENTER — aligning the center to the surface
       buries half the pad. Lift by the pad's half-thickness along the normal
       so the contact face touches skin and nothing more. */
    const _fs=new THREE.Box3().setFromObject(face||body).getSize(new THREE.Vector3());
    const halfOwn=Math.abs(_fs.dot(own))/2;
    const move=new THREE.Vector3().subVectors(sp,fc2).addScaledVector(sn,halfOwn+0.0012);
    [...G.probe.children].forEach(o=>{ o.position.add(move); });
    console.log('[probe] contact face onto the skin at '
      +sp.toArray().map(v=>v.toFixed(3)).join(','));
    G.probe.userData.contact=sp.clone();
  })();

  /* ---- probe teaching scale -------------------------------------------
     Authored at real size (a 32 mm footprint against a 118 mm neck vanishes on
     a phone). A pivot at the contact point, children re-centred about it,
     pivot scaled — the contact face never moves off the skin. */
  (function(){
    const c=G.probe && G.probe.userData.contact;
    if(!c || !G.probe.children.length) return;
    const pv=new THREE.Group(); pv.position.copy(c);
    [...G.probe.children].forEach(o=>{ o.position.sub(c); pv.add(o); });
    /* 1.35 pushed the handle past the canvas top during the procedure steps
       (proc zoom pulls the camera to 60% of fit distance); 1.2 keeps the
       footprint legible and the whole handle on screen. Cycle 4 / N3. */
    pv.scale.setScalar(1.2);
    /* Roll about the contact point so the handle leans across the neck
       (screen-right) instead of running straight up through the canvas top
       edge at the zoomed procedure steps. Footprint stays on the skin. */
    pv.rotation.z = -0.55;
    G.probe.add(pv);
  })();

  shell.position.copy(nodC).negate();
  shell.updateMatrixWorld(true);

  const ENTRY=ENTRY_G.clone().sub(nodC);
  const NODULE_WORLD=new THREE.Vector3(0,0,0);
  const SKIN=[]; body.traverse(o=>{ if(o.isMesh){
    if(!REALBUST) o.material.side=THREE.FrontSide;   // the photoreal shell has mixed winding: FrontSide culls it into shards
    SKIN.push(o.material); } });

  return {
    scene, root, body, inside, thyroid:G.thyroid,
    parts:{body, inside, skin:SKIN, G, thyroid:G.thyroid, nodule:G.nodule,
           nodulePivot, needle:G.needle, probe:G.probe, dressing:G.dressing,
           needleShaft:G.needle.getObjectByName('needle__shaft'),
           skinMesh:body.children[0]},
    anchors:{NODULE_WORLD, ENTRY, TIP:NODULE_WORLD.clone(), AXIS, NEEDLE_HOME}
  };
}

/* neckGroupAdd(parent, child){ parent.add(child); } stood here, a no-op with no call
   sites. Removed: it only ever invited someone to think it did something. */



/* ================================================================ RENDERER ==
   Sequence (Alex, 2026-10-11): head/face/neck -> translucent reveals thyroid
   -> nodule -> back to neck -> probe on the lesion -> needle at 45 deg under
   the probe into the lesion -> 3 passes -> out -> dressing.
   ========================================================================== */
