// 640×480 무대. 좌표는 발밑 중앙, 크기는 그림 너비(px).
const figureScale=0.60; // 메인과 군중에 공통 적용하는 인물 배율
const parts=['북과 발걸음','장구와 손뼉','뜯는 현','돌림피리','아코디언','낮은현','응답하는 관악','선창'];
function actor(name,key,stem,frames,loopFrom=0) {
  return {name,key,stem,part:parts[stem-1],loopFrom,
    frames:frames.map(i=>'assets/characters/'+name+i+'.png'),width:174*figureScale};
}
window.SHOW = {
  stage:{width:640,height:480,scale:1,color:'#e8e0cd',background:'assets/backgrounds/배경.png',
    // 새 호출이 빈 자리를 차지한다. 여성국극은 가운데 앞자리를 사용한다.
    places:[[212,340],[432,337],[322,276],[212,245],[432,244],[212,181],[432,180]],
    leadPlace:[322,430], lanes:[212,322,432],
    // to는 집결 위치. at은 첫 응답 이후 입장 시각(초), via는 입장 중 거칠 점.
    // forward는 행진 줄로 돌아서기 전에 앞으로 걸을 거리(px).
    crowdPlaces:[
      {person:1, to:[156,419], at:0.35, fromX:157, forward:44},
      {person:2, to:[273,256], at:10.8, fromX:427, via:[248,117], forward:28},
      {person:3, to:[333,351], at:4.55, fromX:364, via:[395,215]},
      {person:4, to:[385,135], at:13.05, fromX:500, via:[495,132]},
      {person:5, to:[210,413], at:1.45, fromX:140, via:[120,272]},
      {person:6, to:[409,67], at:16, fromX:373, via:[422,34], forward:28},
      {person:7, to:[140,261], at:10.8, fromX:140, forward:28},
      {person:8, to:[359,252], at:11.7, fromX:485, via:[345,118]},
      {person:9, to:[177,298], at:4.15, fromX:168, via:[150,164], forward:28},
      {person:10, to:[322,198], at:13.25, fromX:332, via:[283,78]},
      {person:11, to:[322,51], at:16, fromX:301, via:[345,15]},
      {person:12, to:[374,422], at:0, fromX:374},
      {person:13, to:[388,198], at:13.65, fromX:419, via:[390,119]},
      {person:14, to:[451,107], at:15.35, fromX:419, forward:4},
      {person:15, to:[494,133], at:14.45, fromX:500, forward:24},
      {person:16, to:[235,282], at:4.75, fromX:302, via:[336,154], forward:48},
      {person:17, to:[237,77], at:16, fromX:193, via:[238,42]},
      {person:18, to:[277,331], at:3.1, fromX:278},
      {person:19, to:[263,416], at:0.85, fromX:260},
      {person:20, to:[193,85], at:16, fromX:147, forward:32},
      {person:21, to:[392,355], at:2.25, fromX:370, forward:24},
      {person:22, to:[506,307], at:4.5, fromX:500, forward:8},
      {person:23, to:[363,290], at:5.9, fromX:363, forward:28},
      {person:24, to:[498,222], at:6.15, fromX:500},
      {person:25, to:[477,372], at:3.45, fromX:480, forward:8},
      {person:26, to:[149,108], at:13.1, fromX:140, forward:24},
      {person:27, to:[261,152], at:13.95, fromX:224},
      {person:28, to:[516,423], at:0, fromX:500, forward:40},
      {person:29, to:[404,277], at:10.3, fromX:500, via:[330,153], forward:12},
      {person:30, to:[146,179], at:11.95, fromX:140},
      {person:31, to:[281,85], at:15.3, fromX:219, via:[270,53], forward:24},
      {person:32, to:[432,415], at:1.95, fromX:500, via:[520,276]},
      {person:33, to:[362,81], at:14.6, fromX:375, via:[351,41], forward:20},
      {person:34, to:[128,353], at:2.7, fromX:140, forward:32},
      {person:35, to:[491,51], at:15.6, fromX:500},
      {person:36, to:[321,138], at:14.6, fromX:281}
    ]},
  audio:{file:'',volume:.85,roundSeconds:80,bandHoldSeconds:5,leaderKey:'8',
    mix:{lead:.95,answers:[.65,.64,.50],band:.54,leadBand:.36,low:.32,guide:.12,child:.78}},
  motion:{walkSpeed:44,entrySpeed:52,stepMs:625,walkLift:1.5,introSeconds:1.9,soloZoom:1.85,childZoom:1.6,crowdScale:1.15},
  groundShadow:{color:'#39283e',opacity:.22},
  castShadow:{opacity:.24,x:5,y:-4},
  actors:[
    actor('남사당패','1',1,[1,2]),
    actor('여학교','2',2,[1,2]),
    actor('강향란','3',6,[1,2]),
    actor('화랑','4',4,[1,2]),
    {...actor('초동회','5',5,[1,2,3,4],2),castsShadow:false},
    actor('고은찬','6',3,[1,2]),
    actor('방한림','7',7,[1,2]),
    {...actor('여성국극','8',8,[1,2]),anchorX:.36} // 두 프레임의 몸통 중심
  ],
  credits:[
    {seconds:5, lines:["♬돌림 노래♬", "김윤서•김혜서•유선영•박다은"]},
    {seconds:7.5, lines:["너스로봇_타입T", "아다치 레이", "야미네 렌리", "카사네 테토", "BON"]},
    {seconds:10, lines:["576년경 신라 화랑", "조선후기 남사당패", "조선후기 방한림전", "1922년경 강향란"]},
    {seconds:12.5, lines:["1930년대 여학교의 S언니", "1948년 이후 여성국극", "1993년 12월 초동회", "2007년 커피프린스 1호점", "2008년~현재"]},
    {seconds:5, lines:["♪"]}
  ],
  lyrics:['우리 나아가는 이 길','때론 춥고 외로워도','바람 타고 날린 씨앗','다음 봄을 깨우리라'],
  extras:Array.from({length:36},(_,i)=>{
    const file='assets/extras/person-'+String(i+1).padStart(2,'0');
    return {name:i===10?'어린아이':'엑스트라 '+(i+1),child:i===10,crowd:true,
      frames:[file+'-1.png',file+'-2.png']};
  })
};
