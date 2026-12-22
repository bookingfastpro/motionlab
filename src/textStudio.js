// Styles de texte « studio » : mots mélangés, tuiles, courbes, fonds et décors dessinés.
const W='#ffffff',K='#17151f',C='#fff3dc';
const base={strokeW:0,weight:800,color:W,size:96};
const row=(cat,name,text,anim,style)=>({name,cat,text,style:{...base,...(anim?{textAnim:'motion-'+anim}:{}),...(style.tile?{shadow:false}:{}),...style}});
const bg=(bgShape,bgColor,color,decoColor=W,x={})=>({shadow:false,bg:true,bgShape,bgColor,bgOpacity:1,color,decoColor,...x});
const mix=(mixFont,mixColor,x={})=>({mixWord:'last',mixFont,mixColor,mixWeight:400,...x});
const grad=(grad,x={})=>({fill:'gradient',grad,color:grad[0],...x});
const POP=['#ff5a6e','#ffc23e','#35c98f','#4b8dff','#a26bff'],CANDY=['#ff7eb6','#ffd166','#7bdff2','#b2f7a5'],EARTH=['#e07a5f','#f2cc8f','#81b29a','#f4f1de'],INK=['#ff4d3d','#ffffff','#ffd400'];

export const studioTemplates=[
  // ----- Motion design
  ...[
    ['Bloc révélateur','NOUVEAU\nPROJET','block',{font:'Unbounded',decoColor:'#ff5c3d',size:88}],
    ['Double bloc','LANCEMENT\nOFFICIEL','duo',{font:'Archivo Black',decoColor:'#4b8dff',palette:['#ffd23e'],size:88}],
    ['Bloc vertical','STUDIO','blockup',{font:'Syne',decoColor:'#c8ff3d',color:'#c8ff3d',size:130}],
    ['Tranches','DÉCOUPE','slices',{font:'Anton',size:150,color:'#ffe14d'}],
    ['Pile de contours','ENCORE','stack',{font:'Archivo Black',size:110,color:'#ff6b4a'}],
    ['Traînée','VITESSE','trail',{font:'Russo One',size:112,italic:true,color:'#53e6ff'}],
    ['Deux moitiés','COUPÉ NET','halves',{font:'Bebas Neue',size:150}],
    ['Coupe parasite','ERREUR 404','cutup',{font:'Space Mono',size:92,rgbSplit:28,color:'#f2fff7'}],
    ['Lamelles','OUVERTURE','strips',{font:'Unbounded',size:78,...grad(['#ffe2b8','#ff7a59'])}],
    ['Double exposition','ÉCHO','ripple',{font:'Syne',size:160,color:'#d9ccff'}],
    ['Panneau d’aéroport','DÉPART 08:45','flap',{font:'Barlow Condensed',size:92,tile:'flip',tileColor:'#23222c',color:'#ffd84a',letterSpacing:.16}],
    ['Impact','BOUM','impact',{font:'Anton',size:190,color:'#ff3d4f',extrude:8,extrudeColor:'#5c0715'}],
    ['Reflet premium','PREMIUM','shine',{font:'Cinzel',size:112,color:'#d9a441'}],
    ['Couleurs qui défilent','EN DIRECT','rainbow',{font:'Unbounded',size:92}],
  ].map(r=>row('Motion design',...r)),
  // ----- Mots mélangés
  ...[
    ['Édito rouge','le grand\nvoyage','wmask',{font:'Playfair Display',weight:700,...mix('Great Vibes','#ff6a5c',{mixSize:1.45})}],
    ['Contraste','JUSTE\nmagique','wdrop',{font:'Anton',size:140,...mix('Yellowtail','#ffd23e',{mixSize:1.05})}],
    ['Signature','merci\nbeaucoup','swap',{font:'Outfit',weight:300,...mix('Allura','#ffc9de',{mixSize:1.7})}],
    ['Contour final','PLUS\nFORT','slam',{font:'Archivo Black',size:135,...mix(null,'#c8ff3d',{mixHollow:true,strokeW:3,stroke:'#c8ff3d',mixWeight:800})}],
    ['Un mot sur deux','on y va tous ensemble','sides',{font:'Bricolage Grotesque',size:98,...mix('Instrument Serif','#ff9d5c',{mixWord:'odd',mixItalic:true,mixSize:1.16})}],
    ['Premier mot géant','trois\njours à Lisbonne','wstretch',{font:'DM Sans',weight:500,size:66,...mix('Abril Fatface','#8fd3ff',{mixWord:'first',mixSize:2.6})}],
    ['Magazine chic','Automne\nHiver','unfold',{font:'Bodoni Moda',size:118,weight:700,...mix('Bodoni Moda','#e7c391',{mixItalic:true,mixSize:1.1})}],
    ['Craie et bloc','LE SECRET\ndu chef','hinge',{font:'Bebas Neue',size:140,mixWord:'last',...mix('Permanent Marker','#7ff0b2',{mixSize:.8})}],
    ['Techno douce','demain\ncommence','gather',{font:'Space Grotesk',weight:500,...mix('Instrument Serif','#b8a2ff',{mixItalic:true,mixSize:1.25})}],
    ['Cinéma indé','un été\nsans fin','wflip',{font:'Fraunces',weight:600,color:C,...mix('Homemade Apple','#ffb45c',{mixSize:.95})}],
  ].map(r=>row('Mots mélangés',...r)),
  // ----- Lettres découpées
  ...[
    ['Anonyme','surprise','rain',{font:'Special Elite',size:92,tile:'paper',multi:true,palette:['#f6ecd2','#ff6a5c','#ffd24d','#8ad1ff'],color:K,jiggle:65,letterSpacing:.34}],
    ['Cubes d’enfant','BRAVO','tumble',{font:'Fredoka',size:112,tile:'round',multi:true,palette:POP,letterSpacing:.4}],
    ['Pastilles','HELLO','inflate',{font:'Outfit',size:96,tile:'circle',multi:true,palette:CANDY,color:K,letterSpacing:.6}],
    ['Clavier','ESC','chop',{font:'DM Sans',weight:600,size:120,tile:'key',tileColor:'#f0eee9',color:'#2a2933',letterSpacing:.52}],
    ['Score','12 : 08','flap',{font:'Oswald',size:140,tile:'flip',tileColor:'#1d1c24',letterSpacing:.2}],
    ['Carrés nets','STUDIO','flipx',{font:'Archivo Black',size:92,tile:'square',tileColor:'#ff5c3d',letterSpacing:.36}],
    ['Un sur deux','GRAPHIQUE','shuttle',{font:'Syne',size:80,tile:'square',multi:true,palette:['#f4f1de','#ffd23e'],color:K,letterSpacing:.34}],
    ['Bonbons','miam miam','jello',{font:'Baloo 2',size:112,multi:true,palette:CANDY,stroke:W,strokeW:7,stroke2:'#7a2d64',stroke2W:7}],
    ['Lettres dansantes','LA FÊTE','sway',{font:'Luckiest Guy',size:124,multi:true,palette:POP,jiggle:40,hardShadow:6,hardShadowColor:'#20162e'}],
    ['Collage terre','NATURE','helix',{font:'Alfa Slab One',size:92,tile:'paper',multi:true,palette:EARTH,color:'#2e2b26',jiggle:30,letterSpacing:.36}],
  ].map(r=>row('Lettres découpées',...r)),
  // ----- Fonds dessinés
  ...[
    ['Bulle de BD','Oh non !','inflate',{font:'Bangers',size:120,...bg('bubble',W,K,K)}],
    ['Éclat promo','-50%','slam',{font:'Archivo Black',size:140,...bg('burst','#ffd400','#d8112f','#d8112f')}],
    ['Ruban adhésif','TOUT NOUVEAU\nTOUT BEAU','swap',{font:'Archivo Black',size:74,lineHeight:1.35,...bg('tape','#ffe14d',K)}],
    ['Coup de pinceau','créatif','drawer',{font:'Kaushan Script',weight:400,size:124,...bg('brush','#ff4d6d',W)}],
    ['Ticket','ENTRÉE LIBRE','wmask',{font:'Bebas Neue',size:112,...bg('ticket','#f7e3b5','#8a2f1d','#c9854f')}],
    ['Carte décalée','C’est parti','drawer',{font:'Bricolage Grotesque',size:96,...bg('card','#c9f26b',K,K)}],
    ['Fenêtre','bonjour.exe','drawer',{font:'JetBrains Mono',weight:700,size:78,...bg('window','#1f2333','#8ef0c0','#3a4060')}],
    ['Diagonale sport','PREMIÈRE\nMI-TEMPS','skate',{font:'Barlow Condensed',size:98,italic:true,lineHeight:1.12,...bg('slant','#e4002b',W)}],
    ['Cartouche or','MAISON','gather',{font:'Cinzel',size:92,letterSpacing:.12,...bg('outline','#14121c','#f0cd85','#d9a441')}],
    ['Étiquette de prix','19,90 €','wspin',{font:'Outfit',size:112,...bg('tag','#35c98f',W,'#0d3b29')}],
    ['Écusson cousu','fait main','wflip',{font:'Pacifico',weight:400,size:92,...bg('stitch','#c4553b',C,C)}],
    ['Tache douce','bonne idée','rain',{font:'Fredoka',weight:600,size:100,...bg('blob','#ffd6e6','#a12a6c')}],
  ].map(r=>row('Fonds dessinés',...r)),
  // ----- Courbes et décors
  ...[
    ['Arc-en-ciel','VACANCES','rain',{font:'Bowlby One',size:88,arc:95,multi:true,palette:POP,stroke:W,strokeW:6}],
    ['Écusson','DEPUIS 1987','flipx',{font:'Rokkitt',size:92,arc:110,color:'#f6dba6',letterSpacing:.06}],
    ['Sourire','tout va bien','gather',{font:'Chewy',size:100,arc:-80,color:'#ffe14d',hardShadow:6,hardShadowColor:'#a0341f'}],
    ['Entouré','ici !','wspin',{font:'Caveat',weight:700,size:140,deco:'circled',decoColor:'#ff5a4d'}],
    ['Rayons','IDÉE','inflate',{font:'Lilita One',size:130,deco:'rays',color:'#ffe14d',decoColor:W}],
    ['Étincelles','magique','swirl',{font:'Lobster',weight:400,size:124,deco:'sparkle',color:'#ffd9f0',decoColor:'#ffe48a'}],
    ['Couronné','LE ROI','chop',{font:'Alfa Slab One',size:120,deco:'crown',decoColor:'#ffc93d'}],
    ['Regarde ça','regarde','wind',{font:'Gloria Hallelujah',weight:400,size:104,deco:'arrowed',decoColor:'#7ff0b2'}],
    ['Lauriers','LAURÉAT\n2026','wmask',{font:'Cinzel',size:80,deco:'laurel',color:'#f4d48c',decoColor:'#f4d48c'}],
    ['Zigzag','ÉLECTRIQUE','shuttle',{font:'Syne',size:92,deco:'zigzag',decoColor:'#c8ff3d'}],
    ['Double filet','ACTE I','drawer',{font:'Bodoni Moda',size:124,deco:'double',decoColor:'#e7c391',letterSpacing:.1}],
    ['Trait de pinceau','avec style','sides',{font:'Kaushan Script',weight:400,size:112,deco:'swoosh',decoColor:'#ff5c8a'}],
    ['Repères','CADRÉ','flipx',{font:'Chakra Petch',weight:700,size:104,deco:'ticks',decoColor:'#5fffd0',letterSpacing:.08}],
    ['Énergie','WAOUH','jello',{font:'Rammetto One',weight:400,size:104,deco:'slashes',color:'#ff8a3d',decoColor:'#ffe14d'}],
    ['À suivre','la suite','floaty',{font:'Comfortaa',weight:700,size:104,deco:'dots',decoColor:'#8fd3ff'}],
  ].map(r=>row('Courbes et décors',...r)),
  // ----- Relief et matières
  ...[
    ['Échos','BOUCLE','wstretch',{font:'Archivo Black',size:100,echo:2,color:'#ff6b4a'}],
    ['Échos fins','INFINI','drawer',{font:'Unbounded',size:88,echo:3,color:'#b8a2ff'}],
    ['Bandes rétro','GROOVE','jello',{font:'Shrikhand',weight:400,size:136,...grad(['#ffe3a3','#ffb347','#f26b3a','#b8324a'],{gradHard:true})}],
    ['Coucher de soleil','MIAMI','trail',{font:'Monoton',weight:400,size:132,...grad(['#ffe14d','#ff5fae','#7a5cff'])}],
    ['Chrome','CHROME','shine',{font:'Michroma',weight:800,size:92,color:'#8fa0b8',extrude:5,extrudeColor:'#1c2536'}],
    ['Lingot','OR PUR','impact',{font:'Abril Fatface',weight:400,size:128,...grad(['#fff7cf','#e7ae3f','#fff0b0','#a66a14']),extrude:9,extrudeColor:'#5a3208'}],
    ['Bloc pop','POP !','rain',{font:'Titan One',weight:400,size:160,color:'#ffe14d',stroke:K,strokeW:9,extrude:14,extrudeColor:'#ff3f7f'}],
    ['Glace','GLACÉ','chop',{font:'Rubik',size:128,...grad(['#ffffff','#a8ecff','#4aa8ff']),stroke:'#0b3a78',strokeW:7,extrude:7,extrudeColor:'#0b3a78'}],
    ['Drapeau trois couleurs','ALLEZ !','sides',{font:'Anton',size:160,...grad(['#4b78ff','#ffffff','#ff4d5a'],{gradDir:'h',gradHard:true})}],
    ['Arcade','NIVEAU 2','boil',{font:'Press Start 2P',weight:400,size:66,color:'#7dff9a',hardShadow:7,hardShadowColor:'#ff3d9a'}],
    ['Néon double','OUVERT','inflate',{font:'Tourney',size:128,color:'#fff0fb',glow:85,glowColor:'#ff3fae',deco:'frame',decoColor:'#53e6ff'}],
    ['Mousse','tout doux','breathe',{font:'Bagel Fat One',weight:400,size:120,color:'#ffd6e6',hardShadow:7,hardShadowColor:'#d9679c'}],
  ].map(r=>row('Relief et matières',...r)),
  // ----- Réseaux
  ...[
    ['Accroche','ATTENDS\nLA FIN','slam',{font:'Montserrat',weight:900,size:108,stroke:K,strokeW:10,...mix('Montserrat','#ffe14d',{mixWeight:900}),mixWord:'last'}],
    ['Avis cash','AVIS HONNÊTE','block',{font:'Poppins',size:88,...bg('box',W,K,'#ff3b6b')}],
    ['Point de vue','POV : lundi matin','drawer',{font:'Inter',weight:700,size:70,...bg('box',K,W,W,{bgOpacity:.82})}],
    ['Étape par étape','ÉTAPE 1','flipx',{font:'Lexend',weight:700,size:104,...bg('pill','#4b5dff',W)}],
    ['Avant après','AVANT / APRÈS','halves',{font:'League Spartan',size:98,...grad(['#ff9d5c','#5cc8ff'],{gradDir:'h',gradHard:true})}],
    ['Fait maison','recette facile','boil',{font:'Patrick Hand',weight:400,size:112,...bg('tape','#fff3dc','#4a3423')}],
    ['Compte à rebours','J-3','impact',{font:'Anton',size:210,color:'#ff5c3d',echo:1}],
    ['Merci abonnés','10 000 MERCIS','colorstep',{font:'Bowlby One',weight:400,size:80,palette:POP,stroke:W,strokeW:6}],
    ['Lien en bio','LIEN EN BIO','hop',{font:'Figtree',weight:900,size:88,...bg('bubble','#ff3b6b',W,W)}],
    ['Vlog','jour 4','sway',{font:'Caveat',weight:400,size:130,deco:'swoosh',decoColor:'#ffd23e'}],
  ].map(r=>row('Réseaux',...r)),
  // ----- Sous-titres
  ...[
    ['Ruban','on commence maintenant','karaoke',{font:'Archivo Black',size:62,...bg('tape','#ffe14d',K),highlight:'#d8112f'}],
    ['Diagonale','accélère encore un peu','karaoke',{font:'Barlow Condensed',size:74,italic:true,...bg('slant','#1a1a26',W),highlight:'#c8ff3d'}],
    ['Pinceau','regarde bien ce geste','karaoke',{font:'Kaushan Script',weight:400,size:70,...bg('brush','#2b2140',W),highlight:'#ffc23e'}],
    ['Bulle BD','mais pas du tout','phrase',{font:'Bangers',weight:400,size:76,...bg('bubble',W,K,K)}],
    ['Un mot percutant','voilà la vraie question','mot',{font:'Anton',size:140,color:'#ffe14d',stroke:K,strokeW:9,extrude:8,extrudeColor:'#d8112f'}],
    ['Un mot en tuiles','un deux trois partez','mot',{font:'Outfit',size:92,tile:'round',multi:true,palette:POP,letterSpacing:.4}],
    ['Un mot souligné','la suite est folle','mot',{font:'Bricolage Grotesque',size:120,deco:'swoosh',decoColor:'#ff5c8a'}],
    ['Capsule lilas','je te raconte tout','karaoke',{font:'Figtree',size:62,...bg('pill','#e6dcff','#3a2a66'),highlight:W,highlightMode:'box',highlightBg:'#7a4dff'}],
    ['Machine','note pour plus tard','karaoke',{font:'JetBrains Mono',weight:700,size:54,...bg('window','#1f2333','#c9d2ee','#3a4060'),highlight:'#8ef0c0'}],
    ['Double contour','plus fort que ça','karaoke',{font:'Montserrat',weight:900,size:74,stroke:K,strokeW:7,stroke2:'#ff3b6b',stroke2W:8,highlight:'#ffe14d',highlightMode:'scale'}],
    ['Bandes nettes','quelle ambiance ce soir','phrase',{font:'Titan One',weight:400,size:80,...grad(['#ffe3a3','#ff9d3d','#ff4d6d'],{gradHard:true}),stroke:'#2a1026',strokeW:8}],
    ['Cousu main','avec beaucoup d’amour','phrase',{font:'Patrick Hand',weight:400,size:74,...bg('stitch','#fff3dc','#8a4a2f','#c4553b')}],
  ].map(([name,text,mode,style])=>({name,cat:'Sous-titres',text,caption:true,style:{...base,upper:false,mode,...style}})),
];
