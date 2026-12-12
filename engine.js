// War Table engine: shared with the War Table web app. Pure logic, no DOM.

const TIERS={physical:['Civilian','Trained','Veteran','Elite','Superhuman','Building-level','City-level','Continental'],social:['Nobody','Local player','Manager','Executive','Mogul','Megacorp','State power','Global hegemon']};
const STATK=['offense','defense','speed','endurance','skill','morale'];
const SOCK=['leverage','composure','cunning','resources','influence','resolve'];
const STATL={physical:['Offense','Defense','Speed','Endurance','Skill','Morale'],social:['Leverage','Composure','Cunning','Resources','Influence','Resolve']};
const FX={
aoe:['aoe','area','sweep','explosion','volley','cleave','propaganda','media blitz','smear campaign'],
ranged:['ranged','archery','gun','guns','projectile','sniper','remote'],
first:['first-strike','first strike','stealth','ambush','surprise','insider info','spy','intel','charge'],
evade:['mobility','evasion','teleport','apparition','shadow travel','substitution','agility','slippery','deniability'],
regen:['regen','regeneration','healing factor','spin','pr team'],
heal:['heal','healing','medic','support','crisis management'],
summon:['summon','clones','shadow clones','decoy','minions','familiar','spirit','network','allies','lobbyists','reinforcements'],
shield:['shield','barrier','ward','counter','parry','reflect','lawyers','legal team','deep pockets'],
control:['control','mind','stun','paralyze','genjutsu','illusion','disarm','bind','petrify','sleep','blackmail','bribe','injunction','charm'],
buff:['buff','rage','berserk','power-up','transformation','sage mode','requip','charisma','momentum','bloodrage'],
dot:['poison','bleed','burn','dot','curse','drain','rumor','leak'],
finisher:['finisher','ultimate','execute','scandal','exposé','expose','killing blow','short squeeze'],
tough:['tough','armor','armour','durable','iron will','reputation','tank'],
inspire:['leader','inspire','command','rally','figurehead','bless'],
fear:['fear','intimidate','terror','aura','threaten'],
flying:['flying','flight','aerial'],
siege:['siege','demolition','hostile takeover','antitrust'],
pierce:['pierce','armor-piercing','armour-piercing','true damage','anti-magic','loophole']};
const ACTIVE=new Set(['aoe','ranged','first','heal','summon','shield','control','buff','dot','finisher','generic','pierce','siege']);
const ELEM=['element','weak','resist','immune'];
const TAGMAP={};for(const k in FX)for(const t of FX[k])TAGMAP[t]=k;
function tagInfo(t){t=String(t).trim().toLowerCase();const m=t.match(/^(element|weak|resist|immune)\s*:\s*(.+)$/);if(m)return{cls:m[1],el:m[2].trim(),known:true};return{cls:TAGMAP[t]||'generic',known:!!TAGMAP[t]}}

const A=(name,tags,power,uses)=>({name,tags,power,uses:uses||null});
const P=(name,kind,tier,st,abilities=[],traits=[],notes='')=>({name,kind,tier,mode:'physical',stats:Object.fromEntries(STATK.map((k,i)=>[k,st[i]])),abilities,traits,notes});
const PV={verbs:['slashes at','hacks at','drives a blade at','batters','lunges at'],rverbs:['looses at','shoots at'],kill:['cuts down','fells','slays'],inj:['stab wound','deep cut','cracked ribs','gash','heavy bruising'],parts:['left forearm','right shoulder','ribs','thigh','brow','flank','back']};
const PACKS={
medieval:{name:'Medieval',mode:'physical',...PV,note:'Grounded, realistic warfare: swords, bows, cavalry, sieges.',guide:['Peasant, untrained commoner','Levy, militia, man-at-arms','Veteran soldier, sergeant','Elite knight, champion duelist','Legendary hero (beyond realistic)',null,null,null],terrain:[{n:'Open field'},{n:'Forest',boost:['first'],nerf:['ranged']},{n:'Hills',def:2},{n:'River crossing',def:3},{n:'Castle walls',def:4,wall:1},{n:'Village streets',nerf:['ranged'],boost:['aoe']},{n:'Night raid',boost:['first'],nerf:['ranged']}],
 tpl:[P('Peasant Levy','unit',0,[4,3,4,4,2,3]),P('Men-at-Arms','unit',1,[5,6,4,5,5,5]),P('Longbowmen','unit',1,[5,3,5,4,6,5],[A('Volley',['Ranged','AoE'],4)]),P('Mounted Knights','unit',2,[7,7,6,6,6,7],[A('Lance Charge',['Charge'],6,1)],['Armor']),P('Sellsword Captain','character',2,[6,5,6,6,7,5],[A('Dirty Trick',['Stun'],4,2)]),P('Kingsguard Knight','character',3,[7,7,6,6,7,8],[A('Sworn Blade',['Finisher'],6,1)],['Armor']),P('Siege Crew','unit',1,[6,2,2,4,5,4],[A('Trebuchet',['Siege','Ranged','AoE'],6)])]},
fantasy:{name:'High Fantasy',mode:'physical',...PV,note:'Generic sword-and-sorcery: orcs, elves, mages, dragons.',guide:['Commoner','Soldier, goblin','Veteran warrior, orc champion','Battlemage, knight-champion, troll','Archmage, demigod hero','Greater demon, young dragon','Ancient dragon','Deity'],inj:['claw wound','deep cut','burn','cracked ribs','arcane scorch'],terrain:[{n:'Open plain'},{n:'Enchanted forest',boost:['first','control']},{n:'Mountain pass',def:3},{n:'Ruined city',boost:['aoe'],nerf:['ranged']},{n:'Fortress walls',def:4,wall:1},{n:'Ley-line nexus',boost:['aoe','heal','summon']}],
 tpl:[P('Goblin Horde','unit',0,[4,2,6,3,3,2]),P('Orc Warband','unit',1,[6,5,4,7,4,6],[A('Bloodrage',['Rage'],4,1)]),P('Elven Archers','unit',2,[6,4,7,4,8,6],[A('Longbows',['Ranged'],5),A('Hidden',['Stealth'],5,1)]),P('Battlemage','character',3,[7,4,5,4,8,6],[A('Fireball',['AoE','Ranged','Element:fire'],7,3),A('Arcane Ward',['Shield'],5,1)]),P('War Cleric','character',2,[4,5,4,6,6,8],[A('Mending Light',['Heal'],6,3)],['Inspire']),P('Trolls','unit',3,[8,5,3,9,3,5],[],['Regen','Tough','Weak:fire']),P('Ancient Dragon','character',6,[9,8,7,9,8,9],[A('Dragonfire',['AoE','Ranged','Element:fire'],9,4)],['Flying','Fear','Armor','Immune:fire'])]},
modern:{name:'Modern',mode:'physical',note:'Guns, vehicles and present-day forces; superheroes fit the higher tiers.',guide:['Civilian','Police officer, regular soldier','Veteran soldier, SWAT','Special forces operator','Peak human, tank-class threat','Superhero who throws buses','City-level superhero','Planet-level superhero'],verbs:['opens fire on','rushes','engages','pins down','fires on'],rverbs:['fires on','shoots at'],kill:['guns down','drops','takes out'],inj:['gunshot wound','shrapnel wound','broken arm','concussion','gunshot graze'],parts:['left arm','shoulder','side','leg','head','torso'],terrain:[{n:'Open ground'},{n:'Urban streets',boost:['aoe','first'],def:1},{n:'Dense jungle',boost:['first'],nerf:['ranged']},{n:'Fortified compound',def:4,wall:1},{n:'Night',boost:['first']},{n:'Desert',boost:['ranged']}],
 tpl:[P('Armed Civilians','unit',0,[4,2,4,4,2,3],[A('Handguns',['Ranged'],2)]),P('Police Officers','unit',1,[5,4,5,5,5,5],[A('Sidearms',['Ranged'],3)]),P('Infantry Squad','unit',1,[6,5,5,5,6,6],[A('Rifles',['Ranged'],4),A('Grenades',['AoE'],4,2)]),P('Special Forces','unit',2,[7,6,7,6,8,8],[A('Suppressed Rifles',['Ranged'],5),A('Breach',['First-strike'],6,1)]),P('Sniper','character',2,[7,3,5,4,9,7],[A('Long Shot',['Ranged','Finisher','First-strike'],7,3)],['Stealth']),P('Armored Vehicles','unit',3,[8,8,4,8,6,7],[A('Main Gun',['Ranged','AoE','Siege'],7)],['Armor']),P('Attack Gunship','character',4,[9,6,8,7,7,8],[A('Rotary Cannon',['Ranged','AoE'],8)],['Flying'])]},
corporate:{name:'Corporate & Courtly (social)',mode:'social',note:'Non-physical conflict: boardroom fights, court intrigue, campaigns. Stats become social stats.',guide:['Nobody','Small business owner, local figure','Manager, mid-level official','Executive, minister, landed noble','Billionaire, great lord','Megacorp, royal house','National government','Global hegemon'],verbs:['pressures','outmaneuvers','undercuts','discredits','corners'],rverbs:['briefs against','leaks against'],kill:['breaks','ruins','forces out'],inj:[],parts:[],terrain:[{n:'Boardroom',boost:['control'],nerf:['aoe']},{n:'Courtroom',def:2,boost:['shield','pierce']},{n:'Court of public opinion',boost:['aoe','dot']},{n:'The markets',boost:['finisher','siege']},{n:'Royal court',boost:['control','first']},{n:'Election campaign',boost:['aoe','summon']}],
 tpl:[P('Interns','unit',0,[2,3,3,2,2,3]),P('Middle Managers','unit',1,[4,4,4,4,4,4]),P('Legal Department','unit',2,[5,7,6,6,5,6],[A('Injunction',['Injunction'],5,2),A('Counsel',['Lawyers'],6,2)]),P('PR Firm','unit',2,[5,5,6,5,7,5],[A('Media Blitz',['Media Blitz'],6,2)],['Spin']),P('Investigative Journalist','character',2,[6,5,7,3,6,8],[A('Leak',['Leak'],6,2),A('Exposé',['Scandal'],8,1)],['Insider Info']),P('Activist Network','unit',1,[4,4,5,3,6,7],[A('Protests',['Propaganda'],4)]),P('Hedge Fund','character',4,[8,6,7,9,6,6],[A('Short Squeeze',['Short Squeeze'],7,1),A('War Chest',['Deep Pockets'],7,2)]),P('Megacorp Board','character',5,[8,7,6,10,7,7],[A('Hostile Takeover',['Hostile Takeover'],8,1),A('Lobbyists',['Lobbyists'],6,2)],['Reputation'])]},
wizarding:{name:'Wizarding World',mode:'physical',note:'Wand duels and magical battles. Set Stakes to "Until one yields" for a classic duel.',guide:['Muggle or Squib','Hogwarts student, years 1 to 4','Strong older student, average adult witch or wizard','Auror, Death Eater, skilled duelist','Legendary duelist (the Dumbledore and Voldemort class)',null,null,null],
 verbs:['hexes','fires a curse at','sends a jinx at','duels','blasts a spell at'],rverbs:['fires a curse at','sends a jinx at'],kill:['strikes down','fells','blasts down'],inj:['curse wound','deep gash','spell burn','broken wrist','stinging hex welts'],parts:PV.parts,
 terrain:[{n:'Dueling club platform'},{n:'Castle corridor',boost:['first'],nerf:['aoe']},{n:'Forbidden Forest',boost:['first','summon']},{n:'Ministry atrium',boost:['aoe']},{n:'Open moorland',boost:['ranged']},{n:'Graveyard at night',boost:['first','control']}],
 tpl:[P('Hogwarts Students','unit',1,[4,4,5,4,4,5],[A('Jinxes',['Stun'],3)]),P('Seventh-Year Duelist','character',2,[6,5,6,5,6,6],[A('Stunning Spell',['Stun'],5),A('Disarming Charm',['Disarm'],5,2),A('Shield Charm',['Shield'],5,2)]),P('Auror','character',3,[7,7,7,6,8,7],[A('Stunner',['Stun'],6),A('Binding Curse',['Bind'],6),A('Shield Charm',['Shield'],7,2),A('Patronus',['AoE','Element:patronus'],7,1)],['Apparition']),P('Dark Wizard','character',3,[8,5,6,5,7,6],[A('Blasting Curse',['AoE'],6),A('Cruciatus Curse',['Control'],7,2),A('Killing Curse',['Finisher','Pierce'],9,1)]),P('Death Eater Cell','unit',2,[6,4,5,5,6,5],[A('Curses',['Curse'],4)]),P('Dementors','unit',3,[5,6,5,7,4,9],[A('Soul Drain',['Drain'],6)],['Fear','Flying','Weak:patronus']),P('Inferi','unit',1,[5,3,3,8,2,10],[],['Tough','Weak:fire']),P('Giant','character',4,[9,5,3,10,3,6],[A('Club Sweep',['AoE'],6)],['Tough'])]},
quidditch:{name:'Quidditch (match)',mode:'sport',note:'A match, not a fight: 3 Chasers, 2 Beaters, 1 Keeper, 1 Seeker per team. Give profiles a role, or the app assigns the best fit.',guide:['Has never flown','House team player','Star school player','Professional league player','International star',null,null,null],
 verbs:[],rverbs:[],kill:[],inj:[],parts:[],
 terrain:[{n:'Clear day'},{n:'Rain and gale',q:{shot:-.6,sight:.7,blud:1.25}},{n:'Floodlit night match',q:{sight:.8}},{n:'World Cup stadium',q:{shot:.2}},{n:'Snow',q:{shot:-.3,sight:.85,blud:1.1}}],
 tpl:[P('School Chaser','character',1,[5,4,6,5,5,5]),P('School Beater','character',1,[6,4,5,6,4,5]),P('School Keeper','character',1,[3,6,5,5,5,5]),P('School Seeker','character',1,[3,4,7,4,6,5]),P('Pro Chaser','character',3,[7,6,8,6,8,7]),P('Pro Beater','character',3,[8,6,6,8,7,7]),P('Pro Keeper','character',3,[4,8,7,7,8,7]),P('Pro Seeker','character',3,[4,6,9,5,8,7],[A('Wronski Feint',['Finisher'],7,1)])]},
shinobi:{name:'Shinobi (Naruto-style)',mode:'physical',note:'Ninja combat with jutsu, clones and elemental releases. Ranks map onto tiers below.',guide:['Civilian','Academy student','Genin','Chunin, strong Genin','Jonin, ANBU','Kage-level','Jinchuriki at full power, legendary Sannin-plus','Tailed Beast, god-tier'],
 verbs:['strikes at','closes in on','launches a jutsu at','slams into','hurls kunai at'],rverbs:['hurls kunai at','fires a jutsu at'],kill:['cuts down','takes down','defeats'],inj:['stab wound','chakra burn','broken ribs','deep cut','chakra exhaustion'],parts:PV.parts,
 terrain:[{n:'Training ground'},{n:'Forest of Death',boost:['first'],nerf:['ranged']},{n:'River valley',el:{water:1.4}},{n:'Village rooftops',boost:['first']},{n:'Desert',el:{earth:1.3,wind:1.2}},{n:'Ruined battlefield',boost:['aoe']}],
 tpl:[P('Academy Students','unit',1,[4,4,5,4,4,5],[A('Shuriken',['Ranged'],3)]),P('Genin Squad','unit',2,[5,4,6,4,5,6],[A('Kunai',['Ranged'],4),A('Clone Jutsu',['Decoy'],3,1)]),P('Chunin','character',3,[6,6,7,5,7,6],[A('Fire Release',['AoE','Element:fire'],6,2),A('Kunai Barrage',['Ranged'],5)],['Substitution']),P('Jonin','character',4,[7,7,8,6,8,7],[A('Lightning Blade',['Finisher','Pierce','Element:lightning'],8,2),A('Shadow Clones',['Shadow Clones'],6,1),A('Genjutsu',['Genjutsu'],6,2)]),P('ANBU Squad','unit',4,[7,6,8,5,8,8],[A('Assassination',['First-strike'],7,1),A('Tanto',['Pierce'],5)]),P('Kage','character',5,[8,8,8,8,9,9],[A('Kekkei Genkai',['AoE','Element:earth'],8,3),A('Absolute Defense',['Shield'],8,2)],['Leader']),P('Tailed Beast','character',7,[10,8,7,10,6,9],[A('Tailed Beast Bomb',['AoE','Ranged','Pierce'],10,2)],['Regen','Fear','Tough'])]},
demigod:{name:'Demigods (Percy Jackson-style)',mode:'physical',note:'Demigods, monsters and gods. Elemental home ground matters: sea children are stronger by water.',guide:['Mortal','New camper','Experienced camper','Champion demigod, quest veteran','Prophecy-level hero, minor god','Major non-Olympian god, weakened Titan','Olympian, Titan at full strength','Primordial'],
 verbs:['slashes at','swings at','drives a blade at','charges','lunges at'],rverbs:['shoots at','hurls a spear at'],kill:['dusts','cuts down','fells'],inj:PV.inj,parts:PV.parts,
 terrain:[{n:'Camp Half-Blood'},{n:'Beach and open sea',el:{water:1.5}},{n:'Manhattan streets',boost:['aoe']},{n:'The Labyrinth',boost:['first'],nerf:['ranged']},{n:'The Underworld',boost:['summon','fear']},{n:'Volcanic forge',el:{fire:1.4}}],
 tpl:[P('Mortals','unit',0,[3,3,4,4,2,3]),P('Camp Half-Blood Campers','unit',1,[5,5,5,5,5,6],[A('Celestial Bronze',['Pierce'],3)]),P('Hellhounds','unit',2,[6,4,7,6,4,6],[],['Shadow Travel']),P('Child of the Sea God','character',3,[7,6,7,6,7,8],[A('Riptide',['Pierce'],6),A('Water Control',['AoE','Element:water'],7,3)],['Regen']),P('Cyclops','character',3,[8,5,3,8,3,5],[A('Boulder Throw',['Ranged','AoE'],6,2)],['Tough','Immune:fire']),P('Hydra','character',4,[7,6,4,9,4,7],[A('Many Heads',['AoE'],5)],['Regen','Weak:fire']),P('Minor God','character',5,[8,8,7,9,8,9],[A('Divine Wrath',['AoE','Pierce'],8,2)],['Regen','Fear'])]},
fairytail:{name:'Guild Mages (Fairy Tail-style)',mode:'physical',note:'Flashy guild magic. The Grand Magic Games arena pairs well with Sport stakes.',guide:['Civilian','Novice mage','Guild mage','Ace of a small guild','S-Class mage','Wizard Saint, guild master','Dragon, Black Wizard-class','World-ending threat'],
 verbs:['blasts','slams a spell into','strikes at','unleashes magic at','charges at'],rverbs:['blasts','fires a spell at'],kill:['takes down','defeats','knocks out'],inj:['magic burn','bruised ribs','deep cut','magic exhaustion','broken arm'],parts:PV.parts,
 terrain:[{n:'Guild hall brawl',nerf:['ranged']},{n:'Town streets',boost:['aoe']},{n:'Mountain pass',def:2},{n:'Volcano',el:{fire:1.4}},{n:'Grand Magic Games arena'},{n:'Lakeside',el:{water:1.4,ice:1.2}}],
 tpl:[P('Dark Guild Grunts','unit',1,[5,4,5,4,4,4],[A('Magic Bolts',['Ranged'],3)]),P('Guild Mages','unit',2,[5,5,5,5,5,7],[A('Assorted Magic',['Ranged'],4)]),P('Celestial Spirit Mage','character',3,[5,5,6,5,7,7],[A('Summon Spirit',['Summon'],6,3)]),P('Ice-Make Mage','character',4,[7,7,7,6,8,8],[A('Ice-Make: Lance',['Ranged','Element:ice'],7),A('Ice-Make: Shield',['Shield'],6,2)]),P('Fire Dragon Slayer','character',4,[8,6,7,8,6,9],[A("Dragon's Roar",['AoE','Ranged','Element:fire'],8,3),A('Dragon Force',['Power-up'],8,1)],['Immune:fire']),P('S-Class Mage','character',4,[8,7,7,7,8,8],[A('Requip',['Requip'],7,2),A('Blade Barrage',['AoE'],7,3)]),P('Wizard Saint','character',5,[8,8,8,8,9,9],[A('Signature Magic',['AoE','Pierce'],8,3)],['Leader']),P('Dragon','character',6,[10,9,7,10,7,9],[A('Roar',['AoE','Ranged'],10,3)],['Flying','Fear','Tough'])]}
};
for(const p of PACKS.corporate.tpl)p.mode='social';
for(const [i,r] of ['Chaser','Beater','Keeper','Seeker','Chaser','Beater','Keeper','Seeker'].entries())PACKS.quidditch.tpl[i].role=r;

function rngFrom(seed){seed=String(seed);let h=1779033703^seed.length;for(let i=0;i<seed.length;i++){h=Math.imul(h^seed.charCodeAt(i),3432918353);h=h<<13|h>>>19}let a=h>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const lg=x=>1/(1+Math.exp(-x));
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const ord=n=>n+(['th','st','nd','rd'][(n%100-20)%10]||['th','st','nd','rd'][n%100]||'th');
function dedupe(a,b,N){const na=new Set(a.map(c=>c.name));if(!b.some(c=>na.has(c.name)))return;for(const [l,S] of [[a,'A'],[b,'B']])for(const c of l){c.name=`${c.name} (${N[S]})`;if(c.hero)c.disp=c.name;else c.disp=`one of ${N[S]}'s ${c.base}`}}
const fmt=n=>Math.round(n).toLocaleString('en-US');
const pk=(a,R)=>a[Math.floor(R()*a.length)];
const fav=(side,ctx)=>side==='A'?ctx.fA:1/ctx.fA;
function termMult(cls,ctx){let m=1;for(const k of cls){if((ctx.terr.boost||[]).includes(k))m*=1.35;if((ctx.terr.nerf||[]).includes(k))m*=.7}return m}

function mkC(p,side,label){
 const pass=new Set(),pp={},el={weak:[],resist:[],immune:[]};let rng=false;
 const addP=(i,pw)=>{if(ELEM.includes(i.cls)&&i.cls!=='element'){el[i.cls].push(i.el);return}if(i.cls==='element')return;pass.add(i.cls);pp[i.cls]=Math.max(pp[i.cls]||0,pw);if(i.cls==='ranged')rng=true};
 (p.traits||[]).forEach(t=>addP(tagInfo(t),5));
 const ab=[];
 for(const a of p.abilities||[]){const tg=(a.tags||[]).map(tagInfo);const pw=+a.power||5;const cls=new Set();let e=null;
  for(const i of tg){if(i.cls==='element')e=i.el;else if(ACTIVE.has(i.cls)){cls.add(i.cls);if(i.cls==='ranged')rng=true}else addP(i,pw)}
  if(!cls.size&&e)cls.add('generic');
  if(cls.size)ab.push({name:a.name,power:pw,left:a.uses>0?+a.uses:Infinity,cls,el:e,used:0})}
 const s=p.stats,t=+p.tier||0,tough=pass.has("tough")?1.3:1;
 const maxHp=(10+s.endurance*3)*2**t*tough;
 const hero=p.kind==='character';
 return{name:label,base:p.name,disp:hero?label:`one of the ${p.name}`,side,p,t,s,maxHp,hp:maxHp,ab,pass,pp,el,rng,alive:true,fled:false,stun:0,dots:[],shield:0,buff:0,summon:false,hero,kills:0,fate:null}
}
function mkSummon(o,ab,i){const p={name:`${o.base}'s ${ab.name}`,kind:'unit',tier:Math.max(0,o.t-1),stats:{...o.s},abilities:[],traits:[]};const c=mkC(p,o.side,`${ab.name} ${i+1}`);c.maxHp*=.4;c.hp=c.maxHp;c.summon=true;c.owner=o;c.disp=`one of ${o.name}'s ${ab.name}`;return c}
function hitP(a,d,ctx,bonus=0){
 let att=a.s.offense+a.s.skill*.8+a.t*1.5+(a.buff?2:0)+bonus+(a.hp<a.maxHp*.3?a.s.morale*.25:0);
 let def=d.s.defense+d.s.speed*.5+d.s.skill*.5+d.t*1.5+(d.pass.has('evade')?2:0)+(ctx.defender===d.side?(ctx.terr.def||0):0)+(d.pass.has('first')&&ctx.round<=2?1.5:0);
 if(d.pass.has('flying')&&!a.pass.has('flying')&&!a.rng)def+=2;
 return Math.min(.97,Math.max(.03,lg((att-def)/(4+ctx.chaos*3))*fav(a.side,ctx)));
}
function dmgOf(a,d,o,ctx){
 const base=(4+a.s.offense*1.2+(o.power||0)*1.8)*2**a.t*(o.mult||1)*(a.buff?1.3:1);
 let dm=o.pierce?1:10/(10+d.s.defense*(d.pass.has("tough")?1.2:1));
 if(ctx.defender===d.side&&ctx.terr.wall&&!o.siege)dm*=.6;
 let em=1;if(o.el){if(d.el.immune.includes(o.el))em=0;else if(d.el.resist.includes(o.el))em=.5;else if(d.el.weak.includes(o.el))em=1.6;if(ctx.terr.el&&ctx.terr.el[o.el])em*=ctx.terr.el[o.el]}
 return base*dm*em*fav(a.side,ctx)*(o.tm||1);
}
function strike(a,d,o,ctx){
 const R=ctx.R;
 if(R()>hitP(a,d,ctx,o.bonus||0))return{hit:false};
 let x=dmgOf(a,d,o,ctx)*(1+(R()*2-1)*(.25+ctx.chaos*.45));
 const crit=R()<.04+ctx.chaos*.1+(a.s.skill-5)*.006;if(crit)x*=2;
 if(d.shield>0){const b=Math.min(d.shield,x);d.shield-=b;x-=b}
 d.hp-=x;let down=false;
 if(d.hp<=0){d.hp=0;d.alive=false;down=true;a.kills++;d.fate=ctx.stakes==='death'?((crit||R()<.3)?'killed':'incapacitated'):'beaten'}
 return{hit:true,dmg:x,crit,down};
}
function ev(ctx,imp,text){ctx.ev.push({r:ctx.round,imp,text,i:ctx.ev.length})}
function chooseT(list,R){let tot=0;const w=list.map(f=>{const x=(1+f.t)*(f.summon?1.6:1)*(f.hp/f.maxHp<.3?1.3:1);tot+=x;return x});let r=R()*tot;for(let i=0;i<list.length;i++){r-=w[i];if(r<=0)return list[i]}return list[list.length-1]}

function act(c,foes,friends,ctx){
 if(!c.alive||c.fled)return;
 const R=ctx.R,V=ctx.verbose||c.hero,soc=ctx.soc,pk2=ctx.pack;
 if(c.stun>0){c.stun--;if(V)ev(ctx,c.hero?3:1,`${cap(c.disp)} ${soc?'is boxed in and loses the initiative':'is reeling and loses the initiative'}.`);return}
 const live=foes.filter(f=>f.alive&&!f.fled);if(!live.length)return;
 const hpf=c.hp/c.maxHp;let pick=null,best=1.1;
 for(const a of c.ab){if(a.left<=0)continue;const k=a.cls;let w=0;
  if(k.has('heal'))w+=friends.some(f=>f.alive&&!f.fled&&!f.summon&&f.hp/f.maxHp<.55)?3:0;
  if(k.has('shield'))w+=c.shield<=0&&hpf<.75?2.5:0;
  if(k.has('summon'))w+=friends.some(f=>f.owner===c&&f.alive)?0:(ctx.round<=2?3:2);
  if(k.has('finisher'))w+=(hpf<.4?2.5:0)+(live.some(f=>f.hero&&f.hp/f.maxHp<.45)?2.5:0)+(live.length===1&&live[0].hp/live[0].maxHp<.6?1.5:0);
  if(k.has('aoe'))w+=live.length>=3?3:live.length===2?1:.3;
  if(k.has('control'))w+=live.some(f=>f.t>=c.t&&!f.stun)?2:.4;
  if(k.has('buff'))w+=c.buff?0:2;
  if(k.has('dot'))w+=1.2;
  if(k.has('first'))w+=ctx.round===1?4:.3;
  if(k.has('ranged'))w+=ctx.round===1?2:1;
  if(k.has('generic')||k.has('pierce')||k.has('siege'))w+=1.4;
  if(a.left!==Infinity)w*=.85;
  w*=.5+R();if(w>best){best=w;pick=a}}
 const k=pick?pick.cls:new Set();
 const nm=pick?`${cap(c.disp)} uses ${pick.name}`:'';
 if(pick){pick.left--;pick.used++;const P=pick.power,tm=termMult(k,ctx),fst=pick.used===1;
  if(k.has('heal')){const h=friends.filter(f=>f.alive&&!f.fled&&!f.summon).sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp)[0]||c;h.hp=Math.min(h.maxHp,h.hp+h.maxHp*(.1+P*.03)*tm);if(V)ev(ctx,c.hero?4:2,`${nm}${h===c?'':` on ${h.disp}`}, restoring ${soc?'their standing':'strength'}.`)}
  if(k.has('shield')){c.shield+=c.maxHp*(.1+P*.04)*tm;if(V)ev(ctx,c.hero?3:1,`${nm}, ${soc?'walling off their position':'raising a defense'}.`)}
  if(k.has('buff')){c.buff=1;if(V)ev(ctx,c.hero?(fst?5:3):1,`${nm} and ${soc?'their momentum surges':'their power surges'}.`)}
  if(k.has('summon')){const n=Math.max(1,Math.round(P/2.5*tm));for(let i=0;i<n;i++)friends.push(mkSummon(c,pick,i));if(V)ev(ctx,c.hero?5:2,`${nm}, bringing ${n} ${soc?(n>1?'allies':'ally'):(n>1?'extra fighters':'extra fighter')} into play.`)}
  if(!['aoe','ranged','first','control','dot','finisher','generic','pierce','siege'].some(x=>k.has(x)))return;
 }
 const o={power:pick?pick.power:0,mult:1,bonus:0,el:pick?pick.el:null,pierce:k.has('pierce'),siege:k.has('siege'),tm:pick?termMult(k,ctx):1};
 if(k.has('finisher'))o.mult+=1.5;if(k.has('first'))o.bonus+=ctx.round===1?3:1;if(k.has('ranged'))o.bonus+=1;
 const t0=chooseT(live,R);let n,pool;
 if(k.has('aoe')){const avg=live.reduce((s,f)=>s+f.t,0)/live.length;n=Math.min(live.length,Math.round((1+Math.floor(pick.power/2))*1.6**Math.max(0,c.t-avg-1)));o.mult*=.8;pool=live.filter(f=>f!==t0)}
 else{n=Math.min(6,1+Math.max(0,c.t-t0.t-1));pool=live}
 let hits=0,crit=false;const downs=[],stun=[],hurt=[];
 for(let i=0;i<n;i++){
  let d;if(i===0)d=t0;else if(k.has('aoe')){if(!pool.length)break;d=pool.splice(Math.floor(R()*pool.length),1)[0]}else{const pl=pool.filter(f=>f.alive&&!f.fled);if(!pl.length)break;d=chooseT(pl,R)}
  if(!d.alive||d.fled)continue;
  const r=strike(c,d,o,ctx);if(!r.hit)continue;hits++;if(r.crit)crit=true;
  if(k.has('control')&&d.alive&&R()<.35+pick.power*.05-d.s.morale*.03){d.stun=pick.power>=8?2:1;stun.push(d)}
  if(k.has('dot')&&d.alive)d.dots.push({d:r.dmg*.3,r:3,src:c});
  if(r.down){downs.push(d);ctx.rd[d.side]++}else if(d.hero)hurt.push([d,r.dmg/d.maxHp]);
 }
 const namedDown=downs.filter(d=>d.hero);
 const nd=()=>{for(const d of namedDown)ev(ctx,9,d.fate==='beaten'?`${cap(c.disp)} defeats ${d.name}.`:soc||d.fate==='killed'?`${cap(c.disp)} ${pk(pk2.kill,R)} ${d.name}${soc?'':' (killed)'}.`:`${cap(c.disp)} brings down ${d.name} (alive, out of the fight).`)};
 if(!(V||t0.hero))return nd();
 if(!hits&&!pick&&!ctx.verbose)return nd();
 const verb=pk(c.rng||k.has('ranged')?pk2.rverbs:pk2.verbs,R);
 let txt=pick?`${nm}`+(k.has('aoe')?`, catching ${n} ${soc?(n>1?'targets':'target'):(n>1?'foes':'foe')}`:` against ${t0.disp}`):`${cap(c.disp)} ${verb} ${t0.disp}`;
 if(!hits)txt+=soc?', but it fails to land':', but misses';
 else{
  const g=downs.length-namedDown.length;
  if(g)txt+=`, ${soc?'knocking out':'dropping'} ${g}${k.has('aoe')||g>1?'':''}`;
  if(hurt.length&&!k.has('aoe')){const f=hurt[0][1];txt+=f>.35?(soc?' — a damaging hit':' — a heavy wound'):f>.15?(soc?' — it lands':' — it draws blood'):(soc?' — a glancing jab':' — a glancing blow')}
  if(crit)txt+=soc?' (a devastating move)':' (a brutal, telling blow)';
  if(stun.length)txt+=`; ${stun.map(s=>s.disp).join(', ')} ${soc?'thrown off balance':'staggered'}`;
 }
 let imp=c.hero?2:1;if(pick&&pick.used===1)imp=5;if(k.has('finisher'))imp=Math.max(imp,6);if(downs.length>=3)imp=Math.max(imp,5);if(crit&&t0.hero)imp=Math.max(imp,5);if(t0.hero&&!c.hero&&hits)imp=Math.max(imp,3);
 if(namedDown.length&&!downs.some(d=>!d.hero)&&!crit&&!pick)return nd();
 ev(ctx,imp,txt+'.');nd();
}

const activeC=l=>l.filter(c=>c.alive&&!c.fled&&!c.summon);
const powC=c=>c.alive&&!c.fled&&!c.summon?c.hp*(4+c.s.offense*1.2)*2**c.t:0;

function runSkirmish(sides,ctx){
 const R=ctx.R,init={A:0,B:0},n0={A:activeC(sides.A).length,B:activeC(sides.B).length};
 for(const S of['A','B'])init[S]=sides[S].reduce((s,c)=>s+powC(c),0);
 const maxR=ctx.scale==='duel'?30:40,lead=[];let winner=null,r,over=false;
 for(r=1;r<=maxR&&!over;r++){
  ctx.round=r;ctx.rd={A:0,B:0};
  const order=[...sides.A,...sides.B].filter(c=>c.alive&&!c.fled).map(c=>({c,k:c.s.speed+R()*4+(r===1&&(c.rng||c.pass.has('first')||c.ab.some(a=>a.cls.has('first'))||c.ab.some(a=>a.cls.has('ranged')))?6:0)})).sort((x,y)=>y.k-x.k).map(x=>x.c);
  for(const c of order.slice())if(c.s.speed>5&&R()<(c.s.speed-5)*.07)order.push(c);
  for(const c of order){const F=c.side==='A'?'B':'A';act(c,sides[F],sides[c.side],ctx);if(!activeC(sides.A).length||!activeC(sides.B).length){over=true;break}}
  for(const c of[...sides.A,...sides.B]){if(!c.alive)continue;
   for(const d of c.dots){if(d.r<=0)continue;d.r--;c.hp-=d.d;if(c.hp<=0){c.hp=0;c.alive=false;c.fate=ctx.stakes==='death'?(R()<.3?'killed':'incapacitated'):'beaten';ctx.rd[c.side]++;if(c.hero)ev(ctx,9,`${cap(c.name)} ${ctx.soc?'finally collapses under the mounting damage':'succumbs to their wounds'}.`);break}}
   if(c.alive&&c.pass.has('regen'))c.hp=Math.min(c.maxHp,c.hp+c.maxHp*.025*(c.pp.regen||5)/5)}
  for(const S of['A','B']){const F=S==='A'?'B':'A',act0=activeC(sides[S]);if(!act0.length)continue;
   const lf=1-act0.length/n0[S];
   const fear=activeC(sides[F]).some(c=>c.pass.has('fear'))?1.4:1,insp=act0.some(c=>c.pass.has('inspire'))?.5:1;
   let fl=0;
   if(lf>=.3)for(const c of act0)if(!c.hero&&R()<(lf-.2)*.5*(1-c.s.morale/12)*fear*insp*(.6+ctx.chaos*.8)){c.fled=true;fl++}
   if(fl){const left=activeC(sides[S]).length;ev(ctx,left?4:7,left?`${fl} of ${ctx.names[S]}'s ${ctx.soc?'backers lose their nerve and walk away':'fighters break and flee'}.`:`${ctx.names[S]}'s remaining ${ctx.soc?'backers abandon the fight':'fighters break and run'}.`)}
   const yt=ctx.stakes==='death'?.15:ctx.stakes==='yield'?.3:.35;
   for(const c of activeC(sides[S]))if(c.hero&&c.hp/c.maxHp<yt&&R()<(ctx.stakes==='death'?(.35-c.s.morale*.03)*(.6+ctx.chaos):ctx.stakes==='yield'?.6-c.s.morale*.03:.85)){c.fled=true;ev(ctx,8,`${cap(c.name)} ${ctx.soc?'concedes and backs out of the fight':ctx.stakes==='death'?'yields and withdraws, too badly hurt to go on':'yields; the duel is over for them'}.`)}
  }
  if(!ctx.verbose)for(const S of['A','B'])if(ctx.rd[S]>=2)ev(ctx,1,`${ctx.names[S]} ${ctx.soc?'lose':'lose'} ${ctx.rd[S]} ${ctx.soc?'people':'fighters'} this round.`);
  const fA=sides.A.reduce((s,c)=>s+powC(c),0)/init.A,fB=sides.B.reduce((s,c)=>s+powC(c),0)/init.B;lead.push({r,l:fA>=fB?'A':'B',fA,fB});
  if(!activeC(sides.A).length||!activeC(sides.B).length)over=true;
 }
 const aA=activeC(sides.A).length,aB=activeC(sides.B).length;
 if(aA&&!aB)winner='A';else if(aB&&!aA)winner='B';
 const last=lead[lead.length-1]||{fA:1,fB:1};
 return{winner,rounds:r-1,frac:{A:last.fA,B:last.fB},lead,timeout:!!(aA&&aB)};
}

function runBattle(G,ctx){
 const R=ctx.R,PH=['Opening volleys','First clash','Main engagement','Grinding melee','The press','Breaking point'];
 const uS=b=>b.count*b.rep.maxHp*(4+b.rep.s.offense*1.2)*2**b.rep.t;
 const str=S=>G[S].blocks.filter(b=>!b.routed).reduce((s,b)=>s+uS(b),0)+G[S].heroes.reduce((s,h)=>s+powC(h),0);
 const aB=S=>G[S].blocks.filter(b=>!b.routed&&b.count>0),aH=S=>G[S].heroes.filter(h=>h.alive&&!h.fled);
 const init={A:str('A'),B:str('B')},lead=[];let winner=null,ph,done=false;
 const vr=()=>1+(R()*2-1)*(.2+ctx.chaos*.4);
 for(ph=1;ph<=15&&!done;ph++){
  ctx.round=ph;ctx.rd={A:0,B:0};const pn=PH[ph-1]||`Phase ${ph}`;const loss=new Map(),hDown={A:0,B:0};
  for(const S of['A','B']){const F=S==='A'?'B':'A',tb=aB(F),th=aH(F);if(!tb.length&&!th.length)continue;
   const wsum=tb.reduce((s,b)=>s+b.count,0)+th.reduce((s,h)=>s+3*2**h.t,0);
   for(const u of aB(S)){
    let it=.1;if(ph===1)it=u.rng?.16:u.first?.12:.04;it*=vr();
    const o={power:u.ap,mult:u.aoe?1+u.aoe/4:1,el:u.el,pierce:u.pierce,siege:u.siege,tm:u.tm};
    for(const b of tb){const sh=b.count/wsum;const dm=dmgOf(u.rep,b.rep,o,ctx);let k=u.count*sh*hitP(u.rep,b.rep,ctx,u.rng&&ph===1?1:0)*Math.min(dm/b.rep.maxHp,1.5)*it*5;if(b.heal)k*=.85;loss.set(b,(loss.get(b)||0)+k)}
    for(const h of th){if(!h.alive)continue;const sh=3*2**h.t/wsum;const att=Math.min(u.count*sh*it*20,30*(ph===1&&!u.rng?.3:1));let x=att*hitP(u.rep,h,ctx)*dmgOf(u.rep,h,o,ctx);
     if(h.shield>0){const b=Math.min(h.shield,x);h.shield-=b;x-=b}h.hp-=x;
     if(h.hp<=0){h.hp=0;h.alive=false;h.fate=ctx.stakes==='death'?(R()<.5?'killed':'incapacitated'):'beaten';if(!h.summon){hDown[F]++;ev(ctx,9,ctx.soc?`${cap(h.name)} is overwhelmed by the ${u.name} and broken.`:`${cap(h.name)} is dragged down by the ${u.name}${h.fate==='killed'?' and slain':h.fate==='beaten'?' and knocked out of the fight':' and left for dead (alive)'}.`)}}}
   }
  }
  for(const S of['A','B']){const F=S==='A'?'B':'A';
   for(const h of aH(S)){if(!h.alive||h.fled)continue;
    const fh=aH(F).filter(x=>!x.summon),fb=aB(F);
    for(const ab of h.ab)if(ab.left>0&&ab.used===0&&!h.summon&&(ab.cls.has('buff')||ab.cls.has('shield')||ab.cls.has('summon'))&&R()<.6){ab.left--;ab.used++;
     if(ab.cls.has('buff'))h.buff=1;if(ab.cls.has('shield'))h.shield+=h.maxHp*(.1+ab.power*.04);
     if(ab.cls.has('summon')){const n=Math.max(1,Math.round(ab.power/2.5));for(let i=0;i<n;i++)G[S].heroes.push(mkSummon(h,ab,i))}
     ev(ctx,4,`${cap(h.name)} uses ${ab.name}.`)}
    const healA=h.ab.find(a=>a.left>0&&a.cls.has('heal'));if(healA&&h.hp/h.maxHp<.5&&!h.summon){healA.left--;healA.used++;h.hp=Math.min(h.maxHp,h.hp+h.maxHp*(.1+healA.power*.03));ev(ctx,4,`${cap(h.name)} uses ${healA.name} to recover.`)}
    if(fh.length&&!h.summon&&(R()<.5||!fb.length)){const opp=fh[Math.floor(R()*fh.length)];
     if(h.duel!==opp){h.duel=opp;opp.duel=h;ev(ctx,6,`${cap(h.name)} ${ctx.soc?'goes head-to-head with':'clashes with'} ${opp.name} amid the ${ctx.soc?'fray':'battle'}.`)}
     for(let i=0;i<3&&h.alive&&opp.alive;i++){act(h,[opp],G[S].heroes,ctx);if(opp.alive&&!opp.fled)act(opp,[h],G[F].heroes,ctx)}
     if(!opp.alive)hDown[F]++;if(!h.alive)hDown[S]++;
    }else if(fb.length){
     let tot=fb.reduce((s,b)=>s+b.count,0),r=R()*tot,b=fb[0];for(const x of fb){r-=x.count;if(r<=0){b=x;break}}
     let a=null;for(const x of h.ab)if(x.left>0&&['aoe','generic','finisher','ranged','pierce','dot','first'].some(c=>x.cls.has(c))&&(!a||x.power>a.power||x.cls.has('aoe')))a=x;
     const use=a&&(a.left===Infinity||R()<.45);
     const o={power:use?a.power:0,mult:1,el:use?a.el:null,pierce:use&&a.cls.has('pierce'),tm:use?termMult(a.cls,ctx):1};
     let tg=1;if(use){a.left--;a.used++;if(a.cls.has('aoe')){tg=(1+Math.floor(a.power/2))*1.6**Math.max(0,h.t-b.rep.t-1);o.mult*=.8}}
     const n=Math.min(8,1+Math.max(0,h.t-b.rep.t-1));
     let k=5*n*hitP(h,b.rep,ctx)*tg*Math.min(1,dmgOf(h,b.rep,o,ctx)/b.rep.maxHp)*vr();
     k=Math.max(0,Math.min(k,b.count-(loss.get(b)||0)));loss.set(b,(loss.get(b)||0)+k);h.kills+=k;
     if(k>=1&&(!h.summon||k>=20))ev(ctx,k>=50?6:k>=10?4:3,`${cap(h.name)}${use?` unleashes ${a.name} and`:''} ${ctx.soc?'tears into':'carves through'} the ${b.name}, ${ctx.soc?'knocking out':'cutting down'} ~${fmt(k)}.`);
    }
   }
  }
  const pl={A:0,B:0};
  for(const S of['A','B'])for(const b of G[S].blocks){if(b.routed){b.pl=0;continue}const l=Math.min(b.count,Math.round(loss.get(b)||0));b.count-=l;b.killed+=l;b.pl=l;pl[S]+=l}
  ev(ctx,2,`${pn}: ${ctx.names.A} lose ${fmt(pl.A)}, ${ctx.names.B} lose ${fmt(pl.B)}.`);
  for(const S of['A','B']){const F=S==='A'?'B':'A';
   const fearH=aH(F).filter(h=>h.pass.has('fear'));const fear=fearH.reduce((s,h)=>s+.03*(h.pp.fear||5)/5,0);
   const insp=aH(S).some(h=>h.pass.has('inspire'))?.03:0;
   for(const b of G[S].blocks){if(b.routed)continue;
    if(b.count<=0){b.routed=true;b.destroyed=true;ev(ctx,6,`The ${b.name} ${ctx.soc?'are wiped out entirely':'are destroyed to the last'}.`);continue}
    const p=b.pl/(b.count+b.pl);b.mor=Math.min(1,b.mor-p*2.2-fear-hDown[S]*.12+insp);
    const lf=b.killed/b.init;const pB=Math.max(0,(lf-.12)*1.1+(.55-b.mor))*(1-b.rep.s.morale/14)*(.6+ctx.chaos*.8);
    if(R()<pB*.6){b.routed=true;const pur=aB(F).length?Math.round(b.count*(.08+R()*.12)):0;b.count-=pur;b.killed+=pur;b.fled=b.count;
     ev(ctx,7,ctx.soc?`The ${b.name} fold — ${fmt(b.fled)} defect or walk away${pur?`, ${fmt(pur)} more lost in the scramble`:''}.`:`The ${b.name} break and flee${pur?`, losing ${fmt(pur)} more in the pursuit`:''}.`)}
   }
   const men=G[S].blocks.reduce((s,b)=>s+b.init,0),gone=G[S].blocks.filter(b=>b.routed).reduce((s,b)=>s+b.init,0);
   if(men&&gone/men>.5)for(const b of aB(S))b.mor-=.15;
   for(const h of aH(S)){if(h.summon)continue;
    const alone=!aB(S).length&&G[S].blocks.length;
    if((h.hp/h.maxHp<.25&&R()<.5)||(alone&&str(S)<str(F)*.6&&R()<.6)){h.fled=true;ev(ctx,7,`${cap(h.name)} ${ctx.soc?'pulls out of the fight':'withdraws from the field'}${h.hp/h.maxHp<.4?(ctx.soc?', badly damaged':', badly hurt'):''}.`)}}
   if(!aB(S).length&&!aH(S).filter(h=>!h.summon).length)for(const h of aH(S))h.fled=true;
  }
  const fA=str('A')/init.A,fB=str('B')/init.B;lead.push({r:ph,l:fA>=fB?'A':'B',fA,fB});
  const dA=!aB('A').length&&!aH('A').length,dB=!aB('B').length&&!aH('B').length;
  if(dA||dB){done=true;winner=dA&&dB?null:dA?'B':'A';if(dA&&dB)ctx.both=1}
 }
 const last=lead[lead.length-1];
 return{winner,rounds:ph-1,frac:{A:last.fA,B:last.fB},lead,timeout:!done};
}

function condition(c,ctx){
 const R=ctx.R,f=c.hp/c.maxHp,soc=ctx.soc,pkk=ctx.pack;let s;
 if(!c.alive)s=c.fate==='beaten'?(soc?'beaten':'defeated, knocked out of the fight'):soc?(c.fate==='killed'?'ruined, out of the game for good':'broken and forced out, could recover later'):(c.fate==='killed'?'killed':'down, incapacitated but alive');
 else{s=f>.85?(soc?'unshaken':'unscathed'):f>.6?(soc?'rattled':'bruised and battered'):f>.3?(soc?'damaged, position weakened':'badly wounded'):(soc?'badly damaged, barely holding on':'critically wounded');if(c.fled)s+=soc?', withdrew from the conflict':', withdrew from the fight'}
 if(!soc&&pkk.inj.length&&(f<.85||!c.alive))s+=` (${pkk.inj[Math.min(pkk.inj.length-1,Math.floor((c.alive?f:.25*R())*pkk.inj.length*1.1))]}, ${pk(pkk.parts,R)})`;
 if(!soc&&c.alive&&ctx.res.rounds>=8&&f<.7)s+=', exhausted';
 const u=c.ab.filter(a=>a.used).map(a=>`${a.name}${a.used>1?' ×'+a.used:''}`);
 const bits=[s];if(u.length)bits.push('used '+u.join(', '));
 if(c.kills>=1)bits.push(`${ctx.scale==='battle'?'~':''}${fmt(c.kills)} ${soc?(c.kills>=1.5?'opponents':'opponent')+' knocked out':c.kills>=1.5?'enemies felled':'enemy felled'}`);
 return bits.join('; ');
}

const ROLES=['Chaser','Beater','Keeper','Seeker'],NEED={Chaser:3,Beater:2,Keeper:1,Seeker:1};
const FIT={Chaser:s=>s.offense+s.skill+s.speed,Beater:s=>s.offense*1.5+s.endurance+s.skill*.5,Keeper:s=>s.defense*1.5+s.skill+s.speed*.5,Seeker:s=>s.speed*1.5+s.skill*1.2};
function buildTeam(list,side,ctx,notes){
 const pl=[];for(const {p,n} of list)for(let i=0;i<n;i++)pl.push({c:mkC(p,side,n>1?`${p.name} ${i+1}`:p.name),role:ROLES.find(r=>r.toLowerCase()===String(p.role||'').toLowerCase())});
 const cnt={Chaser:0,Beater:0,Keeper:0,Seeker:0},team=[];
 for(const x of pl)if(x.role&&cnt[x.role]<NEED[x.role]){cnt[x.role]++;x.on=1;team.push(x)}
 for(const r of ROLES)while(cnt[r]<NEED[r]){const cs=pl.filter(x=>!x.on);if(!cs.length)break;cs.sort((a,b)=>FIT[r](b.c.s)*2**b.c.t-FIT[r](a.c.s)*2**a.c.t);const x=cs[0];if(x.role)notes.push(`${x.c.name} moved from ${x.role} to ${r} to fill the lineup.`);x.role=r;x.on=1;cnt[r]++;team.push(x)}
 for(const r of ROLES)while(cnt[r]<NEED[r]){const p={name:'Reserve',kind:'character',mode:'physical',tier:1,stats:Object.fromEntries(STATK.map(k=>[k,4])),abilities:[],traits:[]};team.push({c:mkC(p,side,`${ctx.names[side]} reserve ${r}`),role:r});cnt[r]++;notes.push(`${ctx.names[side]} had no ${r}, so a reserve filled in.`)}
 const bench=pl.filter(x=>!x.on).length;if(bench)notes.push(`${ctx.names[side]}: ${bench} extra player${bench>1?'s':''} on the bench.`);
 const rc={};for(const x of team)if(!x.c.p.id&&/^(School|Pro) /.test(x.c.p.name)){rc[x.role]=(rc[x.role]||0)+1;x.c.name=x.c.disp=`${ctx.names[side]} ${x.role}${NEED[x.role]>1?' '+rc[x.role]:''}`}
 return team.map(x=>Object.assign(x.c,{role:x.role,dazed:0,goals:0,saves:0,hitsGiven:0}));
}
function runQuidditch(T,ctx){
 const R=ctx.R,q=ctx.terr.q||{},sc={A:0,B:0},lead=[],N=ctx.names;let caught=null,m,poss=R()<.5?'A':'B',lastG=null,streak=0,leader=null;
 const on=(S,r)=>T[S].filter(c=>c.role===r&&c.alive&&c.dazed<=0);
 const vr=()=>1+(R()*2-1)*(.15+ctx.chaos*.35);
 const lv=c=>2**c.t*(1+Math.min(.4,c.ab.reduce((s,a)=>s+a.power,0)/60))*(c.buff?1.15:1);
 const score=()=>`${N.A} ${sc.A}, ${N.B} ${sc.B}`;
 for(m=1;m<=240&&!caught;m++){ctx.round=m;
  for(const S of['A','B'])for(const c of T[S])if(c.dazed>0){c.dazed--;if(!c.dazed&&c.alive)ev(ctx,2,`${cap(c.name)} is back in the game.`)}
  const cp=S=>on(S,'Chaser').reduce((s,c)=>s+(c.s.speed+c.s.skill+c.s.offense*.5)*lv(c),0)*fav(S,ctx)+.01;
  if(R()<.5){const a=cp('A'),b=cp('B');poss=R()<a/(a+b)?'A':'B'}
  const F=poss==='A'?'B':'A',ch=on(poss,'Chaser');
  if(ch.length&&R()<.48*vr()){
   ch.sort((a,b)=>(b.s.offense+b.s.skill)*lv(b)-(a.s.offense+a.s.skill)*lv(a));const sh=R()<.55?ch[0]:pk(ch,R);
   const kp=on(F,'Keeper')[0];let p=.9;
   if(kp){const att=sh.s.offense+sh.s.skill*.8+sh.t*1.5,def=kp.s.defense+kp.s.skill*.8+kp.s.speed*.3+kp.t*1.5;p=lg((att-def)/(4+ctx.chaos*3)+(q.shot||0)-.1)}
   p=Math.min(.95,Math.max(.05,p*fav(poss,ctx)));
   if(R()<p){sc[poss]+=10;sh.goals++;streak=lastG===poss?streak+1:1;lastG=poss;
    ev(ctx,streak>=3?5:3,`${cap(sh.name)} scores for ${N[poss]}${kp?` past ${kp.name}`:' into an unguarded hoop'}${streak>=3?`, their ${ord(streak)} goal in a row`:''}. ${score()}.`);
    const l=sc.A>sc.B?'A':sc.B>sc.A?'B':null;if(l&&leader&&l!==leader)ev(ctx,5,`${N[l]} take the lead.`);if(l)leader=l}
   else if(kp){kp.saves++;if(R()<.3)ev(ctx,2,`${cap(kp.name)} blocks a shot from ${sh.name}.`)}
   poss=F}
  for(const S of['A','B']){const G=S==='A'?'B':'A';
   for(const b of on(S,'Beater')){if(R()>.1*(q.blud||1)*vr())continue;
    const tg=T[G].filter(c=>c.alive&&c.dazed<=0);if(!tg.length)continue;
    let tot=0;const w=tg.map(c=>{const x=c.role==='Seeker'?1.6:c.role==='Keeper'?.6:1;tot+=x;return x});let r=R()*tot,t=tg[0];for(let i=0;i<tg.length;i++){r-=w[i];if(r<=0){t=tg[i];break}}
    const att=b.s.offense+b.s.skill*.8+b.t*1.5,def=t.s.defense+t.s.speed*.5+t.s.skill*.3+t.t*1.5;
    const p=Math.max(.03,lg((att-def)/(4+ctx.chaos*3)-.4)*fav(S,ctx)-on(G,'Beater').length*.12);
    if(R()<p){b.hitsGiven++;const sev=(b.s.offense*2**b.t)/(t.s.endurance*2**t.t)*(R()*1.5+.25);
     if(sev>1.6&&R()<.5+ctx.chaos*.3){t.alive=false;t.fate='out';t.outAt=m;ev(ctx,7,`${cap(b.name)} sends a Bludger into ${t.name}, knocking them off their broom. ${N[G]} are down a ${t.role}.`)}
     else{t.dazed=1+Math.floor(R()*4);ev(ctx,t.role==='Seeker'?5:3,`A Bludger from ${b.name} clips ${t.name}, taking them out of play for a few minutes.`)}}
   }}
  if(R()<(.014+m*.0005)*(q.sight||1)){
   const sk={A:on('A','Seeker')[0],B:on('B','Seeker')[0]},pr=['A','B'].filter(S=>sk[S]);
   if(pr.length){
    ev(ctx,5,pr.length===2?`The Snitch is sighted; ${sk.A.name} and ${sk.B.name} dive after it.`:`The Snitch is sighted and ${sk[pr[0]].name} chases it alone.`);
    const pw=S=>sk[S]?(sk[S].s.speed*1.3+sk[S].s.skill)*lv(sk[S])*fav(S,ctx):0,tot=pw('A')+pw('B');
    if(R()<.4+ctx.chaos*.1){const w=R()*tot<pw('A')?'A':'B',o=w==='A'?'B':'A',c=sk[w];
     if(sc[w]+150<sc[o])ev(ctx,6,`${cap(c.name)} could catch the Snitch but lets it go: ${N[w]} are too far behind for it to win the match.`);
     else{caught=w;c.caught=m;sc[w]+=150;ev(ctx,10,`${cap(c.name)} catches the Golden Snitch for ${N[w]}! Final score: ${score()}.`)}}
    else{const f=pr.map(S=>sk[S]).find(c=>c.ab.some(a=>a.cls.has('finisher')&&a.left>0));const o=f&&sk[f.side==='A'?'B':'A'];
     if(f&&o&&R()<.5){const a=f.ab.find(a=>a.cls.has('finisher')&&a.left>0);a.left--;a.used++;
      if(R()<.4+(f.s.skill-o.s.skill)*.05){o.dazed=3+Math.floor(R()*5);ev(ctx,7,`${cap(f.name)} pulls a ${a.name}; ${o.name} follows them into the dive and crashes into the ground.`)}else ev(ctx,5,`${cap(f.name)} tries a ${a.name}, but ${o.name} pulls up in time.`)}
     else ev(ctx,4,'The Snitch slips away again.')}
   }}
  lead.push({r:m,l:sc.A>=sc.B?'A':'B',fA:sc.A,fB:sc.B});
 }
 const winner=sc.A>sc.B?'A':sc.B>sc.A?'B':null,mx=Math.max(sc.A,sc.B,1);
 return{winner,rounds:m-1,sc,caught,frac:{A:sc.A/mx,B:sc.B/mx},lead,timeout:!caught};
}
function pickBeats(ctx,res,rl){
 const E=ctx.ev,W=res.winner;let tr=null;
 if(W){let lastBad=-1;res.lead.forEach((x,i)=>{if(x.l!==W)lastBad=i});if(lastBad>=0&&lastBad<res.lead.length-1)tr=res.lead[lastBad+1].r}
 const ch=new Map();
 const open=E.find(e=>e.r===1&&e.imp>=3)||E.find(e=>e.imp>=3)||E[0];if(open)ch.set(open.i,'Opening');
 if(tr){const c=E.filter(e=>e.r===tr).sort((a,b)=>b.imp-a.imp)[0];if(c)ch.set(c.i,'Turning point')}
 for(const e of [...E].filter(e=>e.imp>=4).sort((a,b)=>b.imp-a.imp||a.i-b.i)){if(ch.size>=7)break;if(!ch.has(e.i))ch.set(e.i,'')}
 const fin=[...E].reverse().find(e=>e.imp>=4);if(fin&&ch.size<8&&!ch.has(fin.i))ch.set(fin.i,'');
 const ids=[...ch.keys()].sort((a,b)=>a-b);if(ids.length>1&&!ch.get(ids[ids.length-1]))ch.set(ids[ids.length-1],'Finish');
 return ids.map((id,n)=>{const e=E[id],lab=ch.get(id);return`${n+1}. ${lab?lab+' ('+rl.toLowerCase()+' '+e.r+'): ':`${rl} ${e.r}: `}${e.text}`});
}
function reportSport(ctx,res,X){
 const N=ctx.names,sc=res.sc,W=res.winner,title=X.setup.title||`${N.A} vs ${N.B}`;
 const sk=['A','B'].map(S=>X.T[S].find(c=>c.caught)).find(Boolean);
 const outcome=W?`${N[W]} win ${Math.max(sc.A,sc.B)} to ${Math.min(sc.A,sc.B)}${res.caught?(res.caught===W?'':', despite losing the Snitch'):', match called with no Snitch catch'}`:`Drawn at ${sc.A} each`;
 const pl=[];for(const S of['A','B']){const t=X.T[S];
  const sco=t.filter(c=>c.goals).sort((a,b)=>b.goals-a.goals).map(c=>`${c.name} ${c.goals}`).join(', ');
  pl.push(`- ${N[S]} (${sc[S]}): goals ${sco||'none'}${t.filter(c=>c.role==='Keeper').map(c=>`; Keeper ${c.name} ${c.saves} saves`).join('')}${t.filter(c=>c.hitsGiven).map(c=>`; ${c.name} landed ${c.hitsGiven} Bludger hit${c.hitsGiven>1?'s':''}`).join('')}`);
  for(const c of t.filter(c=>!c.alive))pl.push(`  ${c.name} (${c.role}) knocked off their broom in minute ${c.outAt}`)}
 const paste=[`[MATCH RESULT: ${title}]`,`Quidditch · Conditions: ${ctx.terr.n} · ${N.A} vs ${N.B}`,`Final score: ${N.A} ${sc.A}, ${N.B} ${sc.B}`,`Outcome: ${outcome}`,sk?`Snitch: caught by ${sk.name} for ${N[sk.side]} in minute ${sk.caught}`:'Snitch: not caught',`Match length: ${res.rounds} minutes`,'Key moments:',...pickBeats(ctx,res,'Minute'),'Players:',...pl,'Narrate this match using these moments. Keep the score, the Snitch catch and any injuries consistent; invent the commentary, plays and details.'].join('\n');
 const log=ctx.ev.map(e=>`M${e.r} · ${e.text}`).join('\n');
 return{title,outcome:W?`${N[W]} win ${sc[W]}–${sc[W==='A'?'B':'A']}`:`Draw, ${sc.A}–${sc.B}`,winner:W,frac:res.frac,paste,log,notes:X.notes,scaleL:'Quidditch match',rounds:res.rounds,names:N,barLabel:'Score',barVals:{A:sc.A,B:sc.B}};
}

function simulate(setup,resolve){
 const pack=PACKS[setup.pack]||PACKS.medieval,terr=pack.terrain[setup.terrain]||pack.terrain[0];
 const ctx={stakes:setup.stakes||'death',R:rngFrom(setup.seed||'seed'),chaos:(+setup.chaos||0)/100,fA:Math.exp((+setup.fate||0)/100*.35),terr,defender:setup.defender||'',soc:pack.mode==='social',pack,ev:[],round:0,names:{A:setup.sides.A.name||'Side A',B:setup.sides.B.name||'Side B'}};
 const ents={A:[],B:[]},tot={A:0,B:0},notes=[];
 for(const S of['A','B'])for(const e of setup.sides[S].entries){const p=resolve(e.ref);if(!p)continue;const n=Math.max(1,Math.floor(+e.count||1));ents[S].push({p,n});tot[S]+=n;if(p.mode!==pack.mode&&pack.mode!=='sport')notes.push(`${p.name} is a ${p.mode} profile used in a ${pack.mode} conflict; its stats are used as-is.`)}
 if(!tot.A||!tot.B)throw new Error('Both sides need at least one participant.');
 if(pack.mode==='sport'){ctx.scale='match';const T={A:buildTeam(ents.A,'A',ctx,notes),B:buildTeam(ents.B,'B',ctx,notes)};dedupe(T.A,T.B,ctx.names);const res=runQuidditch(T,ctx);ctx.res=res;return reportSport(ctx,res,{T,setup,notes})}
 const scale=tot.A+tot.B<=6?'duel':tot.A+tot.B<=300?'skirmish':'battle';
 ctx.scale=scale;ctx.verbose=scale==='duel';
 let res,G=null,sides=null;
 if(scale!=='battle'){sides={A:[],B:[]};for(const S of['A','B'])for(const {p,n} of ents[S])for(let i=0;i<n;i++)sides[S].push(mkC(p,S,n>1?`${p.name} ${i+1}`:p.name));dedupe(sides.A,sides.B,ctx.names);res=runSkirmish(sides,ctx)}
 else{G={A:{blocks:[],heroes:[]},B:{blocks:[],heroes:[]}};
  for(const S of['A','B'])for(const {p,n} of ents[S]){
   if(p.kind==='character'&&n<=12){for(let i=0;i<n;i++)G[S].heroes.push(mkC(p,S,n>1?`${p.name} ${i+1}`:p.name))}
   else{const rep=mkC(p,S,p.name);const atk=rep.ab.filter(a=>['aoe','generic','finisher','ranged','pierce','dot','first','siege'].some(c=>a.cls.has(c)));const cls=new Set(atk.flatMap(a=>[...a.cls]));
    G[S].blocks.push({name:p.name,p,rep,count:n,init:n,killed:0,fled:0,routed:false,mor:1,ap:atk.reduce((m,a)=>Math.max(m,a.power),0),aoe:(atk.find(a=>a.cls.has('aoe'))||{}).power||0,rng:rep.rng,first:cls.has('first')||rep.pass.has('first'),el:(atk.find(a=>a.el)||{}).el||null,pierce:cls.has('pierce'),siege:cls.has('siege'),tm:termMult(cls,ctx),heal:rep.pass.has('regen')||rep.ab.some(a=>a.cls.has('heal'))})}}
  dedupe(G.A.heroes,G.B.heroes,ctx.names);res=runBattle(G,ctx)}
 ctx.res=res;
 return report(ctx,res,{sides,G,tot,scale,setup,notes});
}

function report(ctx,res,X){
 const N=ctx.names,soc=ctx.soc,W=res.winner,L=W==='A'?'B':'A';
 const unit=X.scale==='battle'?(soc?'stages':'phases'):(soc?'exchanges':'rounds');
 let margin='',outcome;
 if(W){const f=res.frac[W];margin=f>.75?'decisive':f>.45?'clear':f>.2?'hard-won':'pyrrhic';outcome=`${N[W]} ${soc?'prevails':'victorious'}: ${margin} ${soc?'win':'victory'} after ${res.rounds} ${unit}`}
 else if(res.timeout){const l=res.frac.A>=res.frac.B?'A':'B';outcome=`Inconclusive: ${N[l]} holds the advantage when ${soc?'the conflict stalls':'the fighting stops'} after ${res.rounds} ${unit}`}
 else if(ctx.both){const l=res.frac.A>=res.frac.B?'A':'B';outcome=soc?`Both sides collapse after ${res.rounds} ${unit}; ${N[l]} comes out slightly ahead`:`Both armies break and quit the field after ${res.rounds} ${unit}; ${N[l]} comes out slightly ahead`}
 else outcome=soc?'Mutual ruin: no one left standing':'Mutual destruction: no one left standing';
 const E=ctx.ev;
 const rl=X.scale==='battle'?(soc?'Stage':'Phase'):(soc?'Exchange':'Round');
 const beats=pickBeats(ctx,res,rl);
 // combatants & losses
 const cl=[],ls=[];
 if(X.sides){for(const S of['A','B']){const L2=X.sides[S].filter(c=>!c.summon);
   for(const c of L2.filter(c=>c.hero))cl.push(`- ${c.name}${c.name===N[S]?'':` (${N[S]})`}: ${condition(c,ctx)}`);
   const groups={};for(const c of L2.filter(c=>!c.hero)){const g=groups[c.base]||(groups[c.base]={n:0,d:0,f:0});g.n++;if(!c.alive)g.d++;else if(c.fled)g.f++}
   const down=L2.filter(c=>!c.alive).length,fled=L2.filter(c=>c.alive&&c.fled).length;
   let line=`${N[S]}: ${down} of ${L2.length} ${soc?'knocked out':'down'}${fled?`, ${fled} ${soc?'walked away':ctx.stakes==='death'?'fled':'yielded or withdrew'}`:''}`;
   const gs=Object.entries(groups).map(([k,g])=>`${k} ${g.d} ${soc?'out':'down'}${g.f?`/${g.f} fled`:''} of ${g.n}`);if(gs.length&&L2.length>1)line+=` (${gs.join('; ')})`;ls.push(line)}}
 else{for(const S of['A','B']){for(const h of X.G[S].heroes.filter(h=>!h.summon))cl.push(`- ${h.name}${h.name===N[S]?'':` (${N[S]})`}: ${condition(h,ctx)}`);
   for(const b of X.G[S].blocks)ls.push(`${N[S]}, ${b.name}: ${b.destroyed?'destroyed':b.routed?`routed, ${fmt(b.fled)} ${soc?'defected':'fled'}`:`${fmt(b.count)} of ${fmt(b.init)} still ${soc?'in the fight':'standing'}`}; ${fmt(b.killed)} ${soc?'lost':'casualties'}`)}}
 const scaleL={duel:soc?'Duel (one-on-one or small)':'Duel',skirmish:'Skirmish',battle:soc?'Large-scale conflict':'Battle'}[X.scale];
 const terrTxt=ctx.terr.n+(ctx.defender?` (${N[ctx.defender]} holding the ground)`:'');
 const title=X.setup.title||`${N.A} vs ${N.B}`;
 const paste=[`[CONFLICT RESULT: ${title}]`,`Setting: ${ctx.pack.name} · ${soc?'Arena':'Terrain'}: ${terrTxt} · Scale: ${scaleL} (${fmt(X.tot.A)} vs ${fmt(X.tot.B)})`,`Sides: ${N.A} vs ${N.B}`,`Outcome: ${outcome}`,'Key beats:',...beats,...(cl.length?[soc?'Key players:':'Named combatants:',...cl]:[]),soc?'Losses:':'Losses:',...ls.map(l=>'- '+l),soc?'Narrate this conflict using these beats. Keep the outcome, damage and losses consistent; invent the specific dialogue, schemes and details.':'Narrate this fight using these beats. Keep the outcome, injuries and losses consistent; invent the specific moves and details.'].join('\n');
 const log=E.map(e=>`${rl[0]}${e.r} · ${e.text}`).join('\n');
 return{title,outcome,winner:W,frac:res.frac,paste,log,notes:X.notes,scaleL,rounds:res.rounds,names:N};
}

const TIERX=[.35,1,2.5,8,21,45,95,200];
const STW=[1.105,1.125,1.09,1.06,1.06,1.015];
function rating(p){if(!p)return 0;let r=TIERX[p.tier]??1;STATK.forEach((k,i)=>r*=STW[i]**((+p.stats[k]||5)-5));
 const tags=[...(p.traits||[]),...(p.abilities||[]).flatMap(a=>a.tags||[])].map(t=>tagInfo(t).cls);
 if(tags.includes('tough'))r*=1.3;if(tags.includes('regen'))r*=1.15;if(tags.includes('evade'))r*=1.1;if(tags.includes('flying'))r*=1.1;
 let ab=0;for(const a of p.abilities||[]){const cls=(a.tags||[]).map(t=>tagInfo(t).cls);if(!cls.some(c=>ACTIVE.has(c)||c==='element'))continue;ab+=(+a.power||5)*(a.uses?Math.min(1,.35+a.uses*.2):1)*(cls.includes('aoe')?1.6:1)}
 return r*Math.min(2,1+ab/120)}
const rfmt=r=>r<1?r.toFixed(1):r<10?(Math.round(r*10)/10).toString():fmt(r<100?r:Math.round(r/5)*5);

const uid=()=>Math.random().toString(36).slice(2,10);
function tierIdx(v,mode,warn,nm){if(typeof v==='number'||/^\d+$/.test(String(v).trim()))return Math.max(0,Math.min(7,Math.round(+v)));const s=String(v||'').trim().toLowerCase();for(const m of[mode==='social'?'social':'physical',mode==='social'?'physical':'social']){const i=TIERS[m].findIndex(t=>t.toLowerCase()===s);if(i>=0)return i}for(const m of['physical','social']){const i=TIERS[m].findIndex(t=>s.length>=4&&t.toLowerCase().startsWith(s.slice(0,4)));if(i>=0)return i}for(const k in PACKS){const i=PACKS[k].guide.findIndex(g=>g&&s.length>=4&&g.toLowerCase().includes(s));if(i>=0)return i}warn.push(`${nm}: unknown tier "${v}", set to 1.`);return 1}
const cl=(v,d)=>{v=+v;return Number.isFinite(v)?Math.max(1,Math.min(10,Math.round(v))):d};
function normP(o,warn){
 if(!o||typeof o!=='object'){warn.push('Skipped an entry that is not an object.');return null}
 const name=String(o.name||'').trim();if(!name){warn.push('Skipped an entry with no name.');return null}
 const mode=/soc|corp|court|polit/i.test(o.mode||'')?'social':'physical';
 const st=o.stats||{},stats={};STATK.forEach((k,i)=>stats[k]=cl(st[k]??st[SOCK[i]]??st[STATL.physical[i]]??st[STATL.social[i]],5));
 const tagList=t=>(Array.isArray(t)?t:String(t||'').split(',')).map(x=>String(x).trim()).filter(Boolean);
 const unk=new Set();const chk=t=>{if(!tagInfo(t).known)unk.add(t)};
 const abilities=(Array.isArray(o.abilities)?o.abilities:[]).filter(a=>a&&a.name).map(a=>{const tags=tagList(a.tags);tags.forEach(chk);const u=parseInt(a.uses);return{name:String(a.name).trim(),tags,power:cl(a.power,5),uses:u>0?u:null}});
 const traits=tagList(o.traits);traits.forEach(chk);
 if(unk.size)warn.push(`${name}: unrecognized tag${unk.size>1?'s':''} ${[...unk].map(t=>`"${t}"`).join(', ')} (treated as a general attack bonus).`);
 const role=ROLES.find(r=>r.toLowerCase()===String(o.role||'').trim().toLowerCase())||'';
 return{id:uid(),name,kind:/unit|army|troop|squad|group|horde|mob/i.test(o.kind||'')?'unit':'character',mode,tier:tierIdx(o.tier??1,mode,warn,name),stats,abilities,traits,role,notes:String(o.notes||'')};
}
function exportP(p){const keys=p.mode==='social'?SOCK:STATK;const o={name:p.name,kind:p.kind,mode:p.mode,tier:TIERS[p.mode][p.tier],stats:Object.fromEntries(STATK.map((k,i)=>[keys[i],p.stats[k]])),abilities:p.abilities.map(a=>{const x={name:a.name,tags:a.tags,power:a.power};if(a.uses)x.uses=a.uses;return x}),traits:p.traits};if(p.role)o.role=p.role;o.notes=p.notes;return o}

const tierName=p=>TIERS[p.mode]?.[p.tier]||'?';

/** The profile format and vocabulary, shared by the AI setup prompt and the "Copy AI prompt" button. */
function profileSpec(){
 const guides=Object.values(PACKS).filter(p=>p.mode!=='social').map(p=>`${p.name}: ${p.guide.map((g,i)=>g?`${i} ${g}`:null).filter(Boolean).join('; ')}`).join('\n');
 return `PROFILE FORMAT
{
  "name": "string",
  "kind": "character" | "unit",        // character = a named individual; unit = rank-and-file troops (count is set separately)
  "mode": "physical" | "social",       // social = non-physical conflict (corporate, political, courtly)
  "tier": <number 0-7>,
  "stats": { six stats, each 1-10 },
  "abilities": [ { "name": "string", "tags": ["Tag", ...], "power": 1-10, "uses": number (omit for unlimited) } ],
  "traits": ["Tag", ...],              // passive tags, always on
  "role": "Chaser" | "Beater" | "Keeper" | "Seeker",   // ONLY for Quidditch players; omit otherwise
  "notes": "short personality or fighting-style note"
}

TIERS (0-7; each step up is roughly 2.5-3x stronger)
Physical names: ${TIERS.physical.map((t,i)=>`${i} ${t}`).join(', ')}
Social names: ${TIERS.social.map((t,i)=>`${i} ${t}`).join(', ')}
Setting anchors (use these to place characters):
${guides}
Social: ${PACKS.corporate.guide.map((g,i)=>`${i} ${g}`).join('; ')}

STATS (relative to others of the SAME tier: 1 weakest, 3 below average, 5 typical, 7 standout, 10 the best there is)
Physical keys: offense (striking power/accuracy), defense (hard to hit, damage reduction), speed (initiative, dodging, extra actions), endurance (health/stamina), skill (technique, crits), morale (nerve, resists fear/control)
Social keys: leverage, composure, cunning, resources, influence, resolve
Quidditch reading: offense = scoring or Bludger-hitting power, defense = keeping and dodging, speed = flying speed, endurance = taking hits, skill = handling and accuracy

ABILITY POWER: 5 hits about twice as hard as a basic attack, 10 about three times. Give signature or exhausting moves limited uses.

TAGS the engine understands (use these exact words where possible)
Attacks: AoE, Ranged, First-strike, Stealth, Finisher, Pierce, Siege, Poison/Bleed/Burn/Curse/Drain (damage over time), Stun/Control/Disarm/Bind/Genjutsu (lose turns)
Support: Heal, Shield/Barrier/Counter, Buff/Power-up/Transformation/Sage Mode/Requip, Summon/Clones/Shadow Clones/Spirit/Decoy
Passive (good as traits): Armor/Tough, Regen, Mobility/Evasion/Apparition/Substitution/Shadow Travel, Flying, Fear, Inspire/Leader
Elements: Element:fire on an attack; Weak:fire, Resist:fire, Immune:fire as traits (any element name works: water, lightning, ice, earth, wind, patronus...)
Social equivalents: Propaganda/Media Blitz (AoE), Insider Info/Spy (First-strike), Scandal/Exposé (Finisher), Blackmail/Bribe (Control), Leak/Rumor (damage over time), Lawyers/Deep Pockets (Shield), Spin/PR Team (Regen), Network/Lobbyists (Summon), Charisma (Buff), Reputation (Tough), Hostile Takeover (Siege), Loophole (Pierce)
Unrecognized tags still work as a general attack bonus.

GUIDELINES
- Abstract each power into 1-3 tags plus a power rating.
- 2-5 abilities for a named character, 0-2 for a unit.
- Keep the tier honest to the source material using the setting anchors.`;
}

export {TIERS,STATK,SOCK,STATL,FX,PACKS,ROLES,tagInfo,simulate,rating,rfmt,fmt,normP,exportP,tierName,profileSpec,uid,TIERX};
