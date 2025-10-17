<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Batman Arkham 3D — Terza Persona</title>
  <style>
    html,body{height:100%;margin:0;overflow:hidden;background:#05060a;font-family:Inter,system-ui,Arial;color:#e6eef8}
    #hud{position:fixed;left:12px;top:12px;z-index:50}
    #hud .panel{background:rgba(0,0,0,0.45);padding:10px;border-radius:8px}
    #clues{display:flex;gap:6px;margin-top:8px}
    .clue{background:rgba(255,255,255,0.03);padding:6px;border-radius:6px;font-size:13px}
    #blocker{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:60}
    #start{padding:12px 16px;border-radius:8px;border:none;background:#0ea5a4;color:#061018;font-weight:800;cursor:pointer}
    #overlay{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:70}
    .modal{width:840px;background:linear-gradient(180deg,#09101a,#0f1724);padding:18px;border-radius:10px;border:1px solid rgba(255,255,255,0.03);color:#e6eef8}
    table{width:100%;border-collapse:collapse;margin-top:8px}
    th,td{padding:8px;border-bottom:1px dashed rgba(255,255,255,0.03);text-align:left}
    input[type="text"]{width:95%;padding:6px;border-radius:6px;border:1px solid rgba(255,255,255,0.06);background:transparent;color:var(--text)}
    #healthBar{width:220px;height:14px;border:2px solid rgba(255,255,255,0.12);border-radius:6px;background:rgba(255,255,255,0.03);overflow:hidden}
    #healthFill{height:100%;background:linear-gradient(90deg,#e11d48,#f97316);width:100%}
    .hint{font-size:13px;color:rgba(255,255,255,0.7);margin-top:6px}
  </style>
</head>
<body>
  <div id="hud">
    <div class="panel">
      <div style="font-weight:900">Batman — Arkham (Terza persona)</div>
      <div class="hint">WASD muovi • Mouse guarda • E interagisci • Barra spaziatrice per attacco in mischia</div>
      <div style="margin-top:8px">Indizi raccolti: <span id="clueCount">0</span>/6</div>
      <div id="clues"></div>
      <div style="margin-top:8px">Joker: <div id="healthBar"><div id="healthFill"></div></div></div>
    </div>
  </div>

  <div id="blocker">
    <div style="text-align:center;color:#e6eef8">
      <h2>Premi AVVIA per iniziare (richiede server locale per pointer lock in alcuni browser)</h2>
      <button id="start">Avvia</button>
      <div class="hint">Consiglio: esegui con `python -m http.server` nella cartella e apri http://localhost:8000</div>
    </div>
  </div>

  <div id="overlay"><div class="modal" id="modal"></div></div>

  <script type="module">
    import * as THREE from 'https://unpkg.com/three@0.152.2/build/three.module.js';
    import { PointerLockControls } from 'https://unpkg.com/three@0.152.2/examples/jsm/controls/PointerLockControls.js';

    // Basic 3D world, third-person camera that follows the player
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05060a);
    const camera = new THREE.PerspectiveCamera(75, innerWidth/innerHeight, 0.1, 200);
    const renderer = new THREE.WebGLRenderer({antialias:true}); renderer.setSize(innerWidth, innerHeight); document.body.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.HemisphereLight(0xffffff,0x111122,0.6));
    const dir = new THREE.DirectionalLight(0xffffff,0.6); dir.position.set(5,10,3); scene.add(dir);

    // Floor and simple level geometry
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(120,120), new THREE.MeshStandardMaterial({color:0x101217,roughness:0.95})); floor.rotation.x = -Math.PI/2; scene.add(floor);

    // Simple corridor walls to feel like Arkham
    const wallMat = new THREE.MeshStandardMaterial({color:0x0b0f15});
    const walls = new THREE.Mesh(new THREE.BoxGeometry(120,8,2), wallMat); walls.position.set(0,4,-60); scene.add(walls);

    // Player (third-person) as group: body + cape
    const player = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9,1.6,0.6), new THREE.MeshStandardMaterial({color:0x0b1220})); body.position.y=0.9; player.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.35,12,12), new THREE.MeshStandardMaterial({color:0x111827})); head.position.set(0,1.8,0); player.add(head);
    const cape = new THREE.Mesh(new THREE.BoxGeometry(1.6,1.8,0.05), new THREE.MeshStandardMaterial({color:0x071029,transparent:true,opacity:0.95})); cape.position.set(0,0.6,-0.4); player.add(cape);
    player.position.set(0,0,10); scene.add(player);

    // Camera follows from behind and above
    const camOffset = new THREE.Vector3(0,3,6);

    // NPC placeholders with simple skins
    const npcInfos = [
      {id:'kroc',name:'Killer Croc',pos:[-6,0,-6],color:0x2b7a2b,clue:'Ho visto Joker vicino al ponte sud.'},
      {id:'twoface',name:'Due Facce',pos:[-2,0,-12],color:0x887744,clue:'Preferisce agire dove la folla si raduna.'},
      {id:'hush',name:'Hush',pos:[3,0,-9],color:0x556677,clue:'Parla di un vecchio teatro.'},
      {id:'bane',name:'Bane',pos:[7,0,-6],color:0x6b6b6b,clue:'Ha bisogno di distrazioni.'},
      {id:'robot',name:'Robot Superman',pos:[10,0,-12],color:0x2b5fbf,clue:'Ho rilevato segnali elettromagnetici.'},
      {id:'ivy',name:'Poison Ivy',pos:[-10,0,-10],color:0x0f8b58,clue:'La traccia odorosa porta verso i giardini.'}
    ];

    const npcs = {};
    const npcGroup = new THREE.Group(); scene.add(npcGroup);

    function makeNameSprite(name){
      const canvas = document.createElement('canvas'); canvas.width=256; canvas.height=64; const ctx = canvas.getContext('2d');
      ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.fillRect(0,0,256,64);
      ctx.fillStyle='white'; ctx.font='28px Arial'; ctx.textAlign='center'; ctx.fillText(name,128,40);
      const tex = new THREE.CanvasTexture(canvas); tex.needsUpdate=true;
      const mat = new THREE.SpriteMaterial({map:tex}); const sp = new THREE.Sprite(mat); sp.scale.set(3,0.8,1); return sp;
    }

    npcInfos.forEach(info=>{
      const g = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9,1.6,0.6), new THREE.MeshStandardMaterial({color:info.color})); torso.position.y=0.9; g.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32,10,10), new THREE.MeshStandardMaterial({color:0x222222})); head.position.y=1.8; g.add(head);
      g.position.set(...info.pos);
      const nameSprite = makeNameSprite(info.name); nameSprite.position.set(0,2.6,0); g.add(nameSprite);
      g.userData = {id:info.id,name:info.name,clue:info.clue,used:false};
      npcGroup.add(g); npcs[info.id]=g;
    });

    // Joker (final boss) initially hidden
    const joker = new THREE.Group();
    const jTorso = new THREE.Mesh(new THREE.BoxGeometry(1,1.8,0.6), new THREE.MeshStandardMaterial({color:0x9f2b63})); jTorso.position.y=0.9; joker.add(jTorso);
    const jHead = new THREE.Mesh(new THREE.SphereGeometry(0.36,12,12), new THREE.MeshStandardMaterial({color:0xffe6e6})); jHead.position.y=1.9; joker.add(jHead);
    const jName = makeNameSprite('Joker'); jName.position.set(0,2.6,0); joker.add(jName);
    joker.position.set(0,0,-40); joker.visible=false; joker.userData = {health:100}; scene.add(joker);

    // Controls: simple third-person movement with pointer lock for camera rotation
    const controls = new PointerLockControls(camera, renderer.domElement);
    document.getElementById('start').addEventListener('click',()=>{
      controls.lock(); document.getElementById('blocker').style.display='none';
    });

    controls.addEventListener('lock',()=>{ /* locked */ });
    controls.addEventListener('unlock',()=>{ document.getElementById('blocker').style.display='flex'; });

    // Movement state
    const move = {forward:0,back:0,left:0,right:0}; let velocity = new THREE.Vector3();
    window.addEventListener('keydown',e=>{ if(e.code==='KeyW') move.forward=1; if(e.code==='KeyS') move.back=1; if(e.code==='KeyA') move.left=1; if(e.code==='KeyD') move.right=1; if(e.code==='KeyE') tryInteract(); if(e.code==='Space') meleeAttack(); });
    window.addEventListener('keyup',e=>{ if(e.code==='KeyW') move.forward=0; if(e.code==='KeyS') move.back=0; if(e.code==='KeyA') move.left=0; if(e.code==='KeyD') move.right=0; });

    // Update loop
    const clock = new THREE.Clock();
    function animate(){
      const dt = clock.getDelta();
      // player orientation from controls
      const dir = new THREE.Vector3(); controls.getDirection(dir); // camera forward
      // compute right vector
      const right = new THREE.Vector3(); right.crossVectors(dir, new THREE.Vector3(0,1,0)).normalize();
      // movement vector
      velocity.set(0,0,0);
      if(move.forward) velocity.add(dir);
      if(move.back) velocity.sub(dir);
      if(move.right) velocity.add(right);
      if(move.left) velocity.sub(right);
      velocity.y=0; if(velocity.length()>0) velocity.normalize().multiplyScalar(6*dt);
      player.position.add(velocity);
      // keep player above floor
      player.position.y = 0;
      // rotate player to face movement direction if moving
      if(velocity.length()>0.0001){ const look = velocity.clone().normalize(); const ang = Math.atan2(look.x, look.z); player.rotation.y = ang; }
      // camera follows behind
      const camPos = player.position.clone().add(new THREE.Vector3(0,3,6).applyAxisAngle(new THREE.Vector3(0,1,0), player.rotation.y));
      camera.position.lerp(camPos, 0.12);
      camera.lookAt(player.position.clone().add(new THREE.Vector3(0,1.5,0)));

      // update name sprites to always face camera
      npcGroup.children.forEach(n=>{ n.children.forEach(c=>{ if(c.type==='Sprite') c.quaternion.copy(camera.quaternion); }); });
      joker.children.forEach(c=>{ if(c.type==='Sprite') c.quaternion.copy(camera.quaternion); });

      // check proximity hints
      updateProximityHint();

      renderer.render(scene,camera);
      requestAnimationFrame(animate);
    }
    animate();

    // Interaction: when near NPC and press E, open interrogation (same verbs quiz)
    const verbList = [ ['be',['was','were'],'been'], ['go',['went'],'gone'], ['take',['took'],'taken'], ['see',['saw'],'seen'], ['have',['had'],'had'], ['say',['said'],'said'] ];

    function getNearestNPC(range=2.2){
      let nearest=null; let dist=999;
      npcGroup.children.forEach(n=>{
        const d = n.position.distanceTo(player.position);
        if(d<range && d<dist && !n.userData.used){ nearest=n; dist=d; }
      });
      // also check joker if visible
      if(joker.visible && joker.position.distanceTo(player.position)<range) return joker;
      return nearest;
    }

    function tryInteract(){ const near = getNearestNPC(); if(!near) return; if(near===joker) { openFight(); } else { openInterrogation(near); } }

    // Modal helpers
    function showModal(html){ const overlay=document.getElementById('overlay'); const modal=document.getElementById('modal'); modal.innerHTML=html; overlay.style.display='flex'; }
    function closeModal(){ document.getElementById('overlay').style.display='none'; }

    function openInterrogation(npc){
      // build form
      const id = npc.userData.id; const name = npc.userData.name; const clue = npc.userData.clue;
      let rows=''; for(let i=0;i<verbList.length;i++){ rows += `<tr><td><strong>${verbList[i][0]}</strong></td><td><input name="p${i}" required></td><td><input name="pp${i}" required></td></tr>`; }
      const html = `
        <h2>Interrogatorio: ${name}</h2>
        <div class="small">Compila la tabella entro <span id="timer">60</span>s per ottenere la risposta.</div>
        <form id="quizForm"><table><thead><tr><th>Infinitive</th><th>Past Simple</th><th>Past Participle</th></tr></thead><tbody>${rows}</tbody></table>
        <div style="margin-top:10px"><button class="btn" type="submit">Invia</button> <button type="button" class="btn" id="closeBtn">Chiudi</button></div></form>
      `;
      showModal(html);
      // timer
      let time=60; const tEl = document.getElementById('timer'); const interval = setInterval(()=>{ time--; if(tEl) tEl.textContent=time; if(time<=0){ clearInterval(interval); const res = document.getElementById('modal'); if(res) res.querySelector('#quizForm')?.remove(); const p = document.createElement('div'); p.textContent='Tempo scaduto.'; document.getElementById('modal').appendChild(p); setTimeout(closeModal,1200); } },1000);

      document.getElementById('closeBtn').addEventListener('click',()=>{ clearInterval(interval); closeModal(); });
      document.getElementById('quizForm').addEventListener('submit',e=>{
        e.preventDefault(); clearInterval(interval);
        const fd = new FormData(e.target); let correct=0;
        for(let i=0;i<verbList.length;i++){
          const ps = (fd.get('p'+i)||'').toString().trim().toLowerCase(); const pp = (fd.get('pp'+i)||'').toString().trim().toLowerCase();
          if(i===0){ if(['was','were'].includes(ps)) correct++; if(pp==='been') correct++; }
          else { if(verbList[i][1].includes(ps)) correct++; if(verbList[i][2]===pp) correct++; }
        }
        const total = verbList.length*2; const passed = correct===total;
        const resDiv = document.createElement('div');
        if(passed){ resDiv.innerHTML = `<div style="padding:8px;background:rgba(0,255,0,0.05);border-radius:6px">Successo! ${name} dice: "${clue}"</div>`; markClue(npc); }
        else { resDiv.innerHTML = `<div style="padding:8px;background:rgba(255,0,0,0.04);border-radius:6px">Fallito. Corrette: ${correct}/${total}</div>`; }
        document.getElementById('modal').appendChild(resDiv);
        setTimeout(closeModal,1400);
      });
    }

    function markClue(npc){ npc.userData.used=true; const cEl = document.getElementById('clues'); const d = document.createElement('div'); d.className='clue'; d.textContent = npc.userData.clue; cEl.appendChild(d); document.getElementById('clueCount').textContent = Object.values(npcs).filter(x=>x.userData.used).length; // show joker when all clues
      if(Object.values(npcs).filter(x=>x.userData.used).length===Object.keys(npcs).length){ spawnJoker(); }
    }

    function spawnJoker(){ joker.visible=true; // bring closer
      joker.position.set(0,0,-18);
      showModal('<h2>Allarme</h2><p>Hai raccolto tutti gli indizi. Ora vai a cercare Joker al centro della prigione e combattelo!</p><div style="margin-top:10px"><button class="btn" id="okBtn">Ok</button></div>'); document.getElementById('okBtn').addEventListener('click',closeModal);
    }

    // Melee attack: space reduces joker health when close
    function meleeAttack(){ const d = joker.position.distanceTo(player.position); if(joker.visible && d<2.2){ // hit
        joker.userData.health = Math.max(0, joker.userData.health - 12);
        updateHealthUI(); if(joker.userData.health<=0){ win(); }
      }
    }

    function updateHealthUI(){ const p = joker.userData.health/100; document.getElementById('healthFill').style.width = (p*100)+'%'; }

    function openFight(){ showModal('<h2>Joker</h2><p>Sei vicino a Joker. Usa SPAZIO per attaccare quando sei abbastanza vicino.</p><div style="margin-top:10px"><button class="btn" id="closeFight">Chiudi</button></div>'); document.getElementById('closeFight').addEventListener('click',closeModal); }

    function win(){ showModal('<h2>Vittoria!</h2><p>Hai sconfitto Joker. Arkham è (temporaneamente) salvo.</p>'); joker.visible=false; }

    function updateProximityHint(){ const near = getNearestNPCNearby(2.5); const hud = document.querySelector('#hud .panel'); if(near){ hud.querySelector('.hint').textContent = 'Vicino a: ' + near.userData.name + ' • premi E per interrogare'; } else { hud.querySelector('.hint').textContent = 'WASD muovi • Mouse guarda • E interagisci • SPAZIO attacca'; } }

    function getNearestNPCNearby(range=2.5){ let nearest=null; let dist=999; npcGroup.children.forEach(n=>{ const d = n.position.distanceTo(player.position); if(d<range && d<dist && !n.userData.used){ nearest=n; dist=d; } }); if(joker.visible && joker.position.distanceTo(player.position)<range) return joker; return nearest; }

    // Resize handler
    window.addEventListener('resize',()=>{ camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); });

    // Simple collision with walls: keep player within -58..58
    setInterval(()=>{ player.position.x = Math.max(-58,Math.min(58,player.position.x)); player.position.z = Math.max(-58,Math.min(10,player.position.z)); },100);

  </script>
</body>
</html>