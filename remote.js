        const firebaseConfig = {
            apiKey: "AIzaSyCQeKymsSr9dtYmsrwBFTJ9pcG-Z2Ygbkk",
            authDomain: "orion-d2c23.firebaseapp.com",
            databaseURL: "https://orion-d2c23-default-rtdb.europe-west1.firebasedatabase.app",
            projectId: "orion-d2c23",
            storageBucket: "orion-d2c23.firebasestorage.app",
            messagingSenderId: "610687900213",
            appId: "1:610687900213:web:a9fa675501becc6715ef7c",
            measurementId: "G-KQ7K2VN03G"
        };
        
if(window.firebase){
firebase.initializeApp(firebaseConfig);
const db=firebase.database(),auth=firebase.auth(),state=$('#state'),codeBox=$('#paircode');
let ref,role,expiry;
function disconnect(){
 clearInterval(expiry);if(ref){ref.off();ref.child('command').off();ref.child('screen').off();if(role==='tv')ref.remove().catch(()=>{});}
 ref=null;role='';codeBox.replaceChildren();$('#buttons').hidden=true
}
function error(){state.textContent='Collegamento non disponibile. Controlla la rete e i permessi Firebase.'}
auth.onAuthStateChanged(u=>{
 disconnect();$('#account').title=u?'Profilo':'Accedi';$('#account').setAttribute('aria-label',$('#account').title);$('#account').classList.toggle('signed',!!u);$('#login').hidden=!!u;$('#pair').hidden=!u;
 state.textContent=u?'Accesso effettuato · '+(u.displayName||'Google'):'Accedi con lo stesso account Google su entrambi i dispositivi.'
});
$('#login').onclick=()=>auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(error);
$('#stop').onclick=()=>{disconnect();auth.signOut()};
const channel=code=>db.ref('aura_remotes/'+auth.currentUser.uid+'/cinema/'+code);
$('#screen').onclick=async()=>{
 disconnect();const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
 ref=channel(code);role='tv';const session=ref;
 try{
 await ref.onDisconnect().remove();await ref.set({created:firebase.database.ServerValue.TIMESTAMP});
 state.textContent='Inserisci questo codice sul telefono';codeBox.textContent=code;
 const update=()=>{if(ref===session)ref.child('screen').set({time:firebase.database.ServerValue.TIMESTAMP,title:liveBox.open?'Horizon Live':films[playing]?.[0]||view}).catch(error)};
 update();expiry=setInterval(update,5000);
 session.child('command').on('value',snap=>{
 const msg=snap.val();if(!msg||ref!==session||Math.abs(Date.now()-msg.time)>20000)return;
 if(msg.action==='pair'){state.textContent='Telecomando connesso';hide(control);return}
 command(msg.action);update()
 },error)
 }catch{disconnect();error()}
};
$('#phone').onclick=()=>{
 disconnect();codeBox.innerHTML='<input aria-label="Codice TV" inputmode="numeric" maxlength="6" placeholder="Codice TV"><button>Abbina</button>';
 codeBox.querySelector('button').onclick=async()=>{
 const code=codeBox.querySelector('input').value.trim();if(!/^\d{6}$/.test(code)){state.textContent='Inserisci sei cifre.';return}
 try{
 const room=channel(code),data=(await room.child('screen').once('value')).val();
 if(!data||Math.abs(data.time-Date.now())>20000){state.textContent='TV non disponibile. Verifica il codice.';return}
 role='phone';ref=room;await sendRemoteCmd('pair');codeBox.replaceChildren();$('#buttons').hidden=false;
 let last=0;
 room.child('screen').on('value',s=>{const x=s.val();last=x?.time||0;$('#now').textContent=x?.title||'';state.textContent=x?'● Connesso · Aura TV':'TV disconnessa'},error);
 expiry=setInterval(()=>{if(Math.abs(Date.now()-last)>20000){disconnect();state.textContent='TV disconnessa'}},5000)
 }catch{disconnect();error()}
 }
};
function sendRemoteCmd(action){return ref.child('command').set({action,time:firebase.database.ServerValue.TIMESTAMP})}
$('#buttons').onclick=e=>{const c=e.target.dataset.c;if(c&&ref&&role==='phone')sendRemoteCmd(c).catch(error)};
}else $('#login').disabled=true;
