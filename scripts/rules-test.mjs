/**
 * Tries firestore.rules in the Firestore emulator: who may read and write what. Needed after every change of the rules.
 *   npm i --no-save @firebase/rules-unit-testing@6
 *   java -jar cloud-firestore-emulator.jar --port 8085      (or: npx firebase-tools emulators:start --only firestore)
 *   node scripts/rules-test.mjs
 */
import {initializeTestEnvironment as I,assertFails as no,assertSucceeds as ok} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,getDocs,collection,arrayUnion,deleteDoc} from 'firebase/firestore';
import {readFileSync} from 'fs';
const e=await I({projectId:'demo-x',firestore:{host:'127.0.0.1',port:8085,rules:readFileSync('firestore.rules','utf8')}});
await e.withSecurityRulesDisabled(async c=>{const d=c.firestore();await setDoc(doc(d,'access/boss'),{admin:true});await setDoc(doc(d,'access/bad'),{admin:false,blocked:true});await setDoc(doc(d,'access/exadmin'),{admin:true,blocked:true});for(const u of ['an','bad','boss'])await setDoc(doc(d,'progress/'+u),{v:1});await setDoc(doc(d,'replies/an'),{items:['x']});await setDoc(doc(d,'users/an'),{days:['2027-01-01']})});
const F=u=>e.authenticatedContext(u).firestore(),an=F('an'),bad=F('bad'),boss=F('boss'),ex=F('exadmin'),anon=e.unauthenticatedContext().firestore();let n=0;
const t=async(name,w,p)=>{try{await w(p);n++}catch(x){console.log('WRONG',name,String(x).slice(0,160))}};
const day={days:arrayUnion('2027-01-02')};

await t('own progress',ok,getDoc(doc(an,'progress/an')));
await t('own progress w',ok,setDoc(doc(an,'progress/an'),{v:2}));
await t('other progress',no,getDoc(doc(an,'progress/boss')));
await t('admin other progress',no,getDoc(doc(boss,'progress/an')));
await t('admin list progress',no,getDocs(collection(boss,'progress')));
await t('blocked r',no,getDoc(doc(bad,'progress/bad')));
await t('blocked w',no,setDoc(doc(bad,'progress/bad'),{v:2}));
await t('blocked day',no,setDoc(doc(bad,'users/bad'),day,{merge:true}));
await t('blocked sees own access',ok,getDoc(doc(bad,'access/bad')));
await t('day',ok,setDoc(doc(an,'users/an'),day,{merge:true}));
await t('first day',ok,setDoc(doc(F('new'),'users/new'),day,{merge:true}));
await t('no access record',ok,getDoc(doc(F('new'),'access/new')));
await t('extra field',no,setDoc(doc(an,'users/an'),{days:[],name:'x'}));
await t('big',no,setDoc(doc(an,'users/an'),{days:['x'.repeat(50000)]}));
await t('not text',no,setDoc(doc(an,'users/an'),{days:'x'}));
await t('other day',no,setDoc(doc(an,'users/boss'),day));
await t('list users',no,getDocs(collection(an,'users')));
await t('admin lists',ok,getDocs(collection(boss,'users')));
await t('admin lists access',ok,getDocs(collection(boss,'access')));
await t('blocked admin',no,getDocs(collection(ex,'users')));
await t('anon',no,getDocs(collection(anon,'users')));
await t('anon p',no,getDoc(doc(anon,'progress/an')));
await t('make self admin',no,setDoc(doc(an,'access/an'),{admin:true,blocked:false}));
await t('unblock self',no,setDoc(doc(bad,'access/bad'),{admin:false,blocked:false}));
await t('read other access',no,getDoc(doc(an,'access/boss')));
await t('list access',no,getDocs(collection(an,'access')));
await t('admin blocks',ok,setDoc(doc(boss,'access/an2'),{admin:false,blocked:true}));
await t('admin self',no,setDoc(doc(boss,'access/boss'),{admin:false,blocked:false}));
await t('admin del',no,deleteDoc(doc(boss,'access/bad')));
await t('bad type',no,setDoc(doc(boss,'access/an2'),{admin:'yes',blocked:true}));
await t('fb',ok,setDoc(doc(an,'feedback/an'),{items:['hi']}));
await t('fb other',no,getDoc(doc(an,'feedback/boss')));
await t('fb blocked',no,setDoc(doc(bad,'feedback/bad'),{items:['hi']}));
await t('fb admin',ok,getDocs(collection(boss,'feedback')));
await t('reply',ok,setDoc(doc(boss,'replies/an'),{items:['y']}));
await t('reply own',ok,getDoc(doc(an,'replies/an')));
await t('reply fake',no,setDoc(doc(an,'replies/an'),{items:['y']}));
await t('reply other',no,getDoc(doc(an,'replies/boss')));
console.log(n,'of 38 right');await e.cleanup();process.exit(n === 38 ? 0 : 1)
