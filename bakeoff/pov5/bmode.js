// Thyroid FNA B-mode — LONG AXIS (longitudinal lobe) + IN-PLANE needle, double-line shaft sign.
// Layout (S = h/400): skin/fat -> strap muscles (longitudinal fibrils) -> lobe lens ->
// carotid anechoic deep-left, trachea bright arc + dirty shadow deep-right. Needle from superolateral
// shallow angle (~26 deg, top-left of field) through strap muscle + capsule into nodule. drawBMode(ctx,w,h,needleT,calipers).
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const _bmodeStatic = {};
function _lobe(px,py,w,S){ // lobe lens interior test
  const cx=w*0.55, cy=205*S, rx=w*0.42, ry=105*S;
  const dx=(px-cx)/rx, dy=(py-cy)/ry;
  return dx*dx+dy*dy;
}
function _staticLayer(w,h){
  const key = w+"x"+h;
  if (_bmodeStatic[key]) return _bmodeStatic[key];
  const cv = document.createElement("canvas"); cv.width=w; cv.height=h;
  const x = cv.getContext("2d");
  const img = x.createImageData(w,h);
  const d = img.data;
  const rnd = mulberry32(2024);
  const S = h/400;
  const dead = 14*S, fat1 = 58*S, m1 = 95*S;
  // speckle grain: AR(1) vertical + horizontal mix
  const gv = new Float32Array(w*h), gh = new Float32Array(w*h);
  for(let y=1;y<h;y++)for(let p2=0;p2<w;p2++) gv[y*w+p2]=0.22*gv[(y-1)*w+p2]+0.78*(rnd()-0.5);
  for(let y=0;y<h;y++)for(let p2=1;p2<w;p2++) gh[y*w+p2]=0.18*gh[y*w+p2-1]+0.82*(rnd()-0.5);
  for(let py=0;py<h;py++){
    for(let px=0;px<w;px++){
      let base;
      if(py<dead) base=0;
      else if(py<fat1) base=150;
      else if(py<m1) base=82;                       // strap muscles
      else {base=58;
        for(const fy of [150,205,260]){if(Math.abs(py-fy*S)<1.2*S && Math.sin(px*0.03+fy)>0.1) base=118;}}
      const e = _lobe(px,py,w,S);
      if(e<1) base=138;
      else if(e<1.05 && py>m1){
        const anterior = py<205*S || px<w*0.45;
        base = anterior?195:158;                     // capsule strong ant/inf-lat, feathered post
      }
      // nodule
      {const dx=(px-w*0.56)/(32*S), dy=(py-195*S)/(20*S);
       const ne=dx*dx+dy*dy;
       if(ne<1) base=60; else if(ne<1.3) base=146;}
      // carotid: anechoic round, bright posterior wall (deep-left)
      {const dx=(px-w*0.10)/(26*S), dy=(py-315*S)/(23*S);
       const ce=dx*dx+dy*dy;
       if(ce<1) base=6;
       else if(ce<1.18 && py>315*S) base=205;}
      // trachea deep-right: bright curvilinear + dirty shadow
      {const dx=(px-w*0.90)/(w*0.15), dy=(py-300*S)/(10*S);
       const te=dx*dx+dy*dy;
       if(te<1 && te>0.45 && py<300*S) base=238;
       else if(py>304*S && px>w*0.75) base=4+((px/5|0)%2)*20;}
      // strap fibrils: horizontal, interrupted
      if(py>=fat1+5*S && py<m1-3*S){
        for(let i=0;i<2;i++){const sy=fat1+(i+0.5)/2*(m1-fat1)+Math.sin(px*0.018+i*1.7)*1.6*S;
          if(Math.abs(py-sy)<0.9*S && Math.sin(px*0.035+i*2.1)>0.35){base=148;break;}}
      }
      const g = 0.6*gv[py*w+px] + 0.4*gh[py*w+px];
      let v = base + g*(base>8?34:5)*2;
      if(py>=16*S && py<18.5*S) v=245;               // skin line
      if(py>=m1-1.5*S && py<m1+1*S) v=215;           // fascia muscle/gland
      if(Math.hypot(px-(w*0.56-9*S),py-205*S)<1.6*S) v=250; // microcalc focus
      v=v<0?0:v>255?255:v;
      const i=(py*w+px)*4;
      d[i]=d[i+1]=d[i+2]=v; d[i+3]=255;
    }
  }
  x.putImageData(img,0,0);
  _bmodeStatic[key]=cv; return cv;
}
function drawBMode(ctx,w,h,needleT,calipers){
  const S=h/400;
  ctx.clearRect(0,0,w,h);
  ctx.drawImage(_staticLayer(w,h),0,0);
  const tx=w*0.56, ty=195*S;                       // target: nodule centre
  const sx=-0.02*w, sy=40*S;                        // entry: superolateral, shallow in-plane (top-left to lesion)
  const dir=Math.atan2(ty-sy, tx-sx);
  const tipX=sx+(tx-Math.cos(dir)*4*S-sx)*needleT;
  const tipY=sy+(ty-Math.sin(dir)*4*S-sy)*needleT;
  if(needleT>0.02){
    const L=420*S;
    const tailX=tipX-Math.cos(dir)*L, tailY=tipY-Math.sin(dir)*L;
    const nx2=-Math.sin(dir), ny2=Math.cos(dir);    // perpendicular for double-line sign
    ctx.lineCap="butt";
    for(const off of [-1.7*S, 1.7*S]){              // near + far wall of shaft
      ctx.strokeStyle="rgba(255,255,255,0.92)"; ctx.lineWidth=1.6*S;
      ctx.beginPath(); ctx.moveTo(tailX+nx2*off,tailY+ny2*off); ctx.lineTo(tipX+nx2*off*0.35,tipY+ny2*off*0.35); ctx.stroke();
    }
    ctx.fillStyle="rgba(255,255,255,0.98)";         // bright tip dot
    ctx.beginPath(); ctx.arc(tipX,tipY,2.2*S,0,7); ctx.fill();
  }
  if(calipers){
    ctx.strokeStyle="rgba(255,255,255,0.9)"; ctx.lineWidth=1.3*S;
    [[w*0.56-32*S,195*S],[w*0.56+32*S,195*S]].forEach(p=>{
      ctx.beginPath();ctx.moveTo(p[0]-5*S,p[1]);ctx.lineTo(p[0]+5*S,p[1]);
      ctx.moveTo(p[0],p[1]-5*S);ctx.lineTo(p[0],p[1]+5*S);ctx.stroke();});
    ctx.setLineDash([5*S,5*S]);
    ctx.beginPath(); ctx.ellipse(w*0.56,195*S,32*S,20*S,0,0,7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle="rgba(255,255,255,0.95)"; ctx.font=(13*S|0)+"px Menlo,monospace";
    ctx.fillText("0.9 cm", w*0.56-16*S, 195*S+20*S+16*S);
  }
  ctx.fillStyle="rgba(255,255,255,0.88)"; ctx.font="600 "+(12*S|0)+"px Menlo,monospace";
  ctx.fillText("L15-4", 8*S, 12*S);
  ctx.fillText("Gn 62  Dyn 150  Depth 4.0", 8*S, h-8*S);
  ctx.textAlign="right";
  ctx.fillText("MI 0.7   TIS 0.4", w-40*S, 12*S);
  ctx.fillText("THYROID  LR", w-40*S, 26*S);
  ctx.textAlign="left";
  ctx.strokeStyle="rgba(255,255,255,0.7)"; ctx.lineWidth=1;
  ctx.font=(9*S|0)+"px Menlo,monospace";
  const deadT=14*S;
  for(let cm=0;cm<=4;cm++){const y=deadT+cm*(h-deadT-12*S)/4;
    ctx.beginPath();ctx.moveTo(w-30*S,y);ctx.lineTo(w-25*S,y);ctx.stroke();
    ctx.fillText(String(cm), w-22*S, y+3*S);}
  for(let i=0;i<30;i++){const v=i*8.6|0;ctx.fillStyle="rgb("+v+","+v+","+v+")";ctx.fillRect(w-10*S,34*S+i*7*S,8*S,7*S);}
  ctx.fillStyle="rgba(255,255,255,0.9)"; ctx.beginPath(); ctx.arc(14*S,24*S,3.5*S,0,7); ctx.fill();
}
