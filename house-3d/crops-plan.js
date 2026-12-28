// 畑の年間の予定。季節の表示と、暮らしモードの畑しごとは、この表だけを見る。毎年くり返す。
// side: 通路の西 W / 東 E、rows: 南から 0〜9 のうね、by: 種 か 苗、start: 種まき・植え付け、harvest: 収穫の始まりと終わり (月-日)
// keep: 株を残して採り続ける、stake: 支柱、late: 冬を越して春に育つ。残りは形と色 (crops.js の KIND)
export const PLAN=[
  {side:'W',rows:[0,1,2],name:'じゃがいも',kind:'bush',gap:.33,by:'種',start:'3-6',harvest:['6-12','6-26'],high:.5,dry:1,tuber:1,leaf:'#54803c'},
  {side:'W',rows:[0,1],name:'にんじん',kind:'root',gap:.14,by:'種',start:'7-31',harvest:['11-13','2-26'],color:'#e07a2c',fat:.55,leaf:'#4f8a3c'},
  {side:'W',rows:[2],name:'小松菜',kind:'leafy',gap:.16,by:'種',start:'9-18',harvest:['10-23','11-13'],up:1},
  {side:'W',rows:[3,4,5,6],name:'さつまいも',kind:'creep',gap:.32,by:'苗',start:'5-15',harvest:['10-2','10-31']},
  {side:'W',rows:[7,8],name:'枝豆',kind:'bush',gap:.3,by:'種',start:'6-19',harvest:['9-4','9-18'],high:.55,color:'#9cc257',fr:.018,ft:2.1},
  {side:'W',rows:[7,8],name:'玉ねぎ',late:1,kind:'blade',gap:.14,by:'苗',start:'11-13',harvest:['5-20','6-10'],high:.6,color:'#d8a65a',dry:1},
  {side:'W',rows:[9],name:'きゅうり',kind:'vine',gap:.45,by:'苗',start:'6-12',harvest:['7-10','8-29'],keep:1,stake:1,fr:.022,ft:4.5,color:'#3f7a34'},
  {side:'W',rows:[9],name:'スナップえんどう',late:1,kind:'vine',gap:.3,by:'種',start:'10-30',harvest:['4-29','5-28'],keep:1,stake:1,fr:.016,ft:2.6,color:'#9ccc5c'},
  {side:'E',rows:[0],name:'バジル',kind:'bush',gap:.3,by:'苗',start:'6-5',harvest:['7-10','9-25'],keep:1,high:.45,leaf:'#5c9a3c'},
  {side:'E',rows:[0],name:'いちご',late:1,kind:'creep',gap:.3,by:'苗',start:'10-23',harvest:['4-22','5-28'],keep:1,small:1,fr:.026,ft:1.25,color:'#d2281f',many:1},
  {side:'E',rows:[1],name:'なす',kind:'bush',gap:.6,by:'苗',start:'5-8',harvest:['6-26','10-9'],keep:1,stake:1,high:1.05,color:'#3b2450',fr:.032,ft:2.3},
  {side:'E',rows:[2],name:'ピーマン',kind:'bush',gap:.5,by:'苗',start:'5-8',harvest:['6-26','10-9'],keep:1,stake:1,high:.85,color:'#3f8a34',fr:.03,ft:1.5},
  {side:'E',rows:[3,4],name:'枝豆',kind:'bush',gap:.3,by:'種',start:'5-1',harvest:['7-17','7-31'],high:.55,color:'#9cc257',fr:.018,ft:2.1},
  {side:'E',rows:[3,4],name:'大根',kind:'root',gap:.3,by:'種',start:'8-28',harvest:['11-13','1-15']},
  {side:'E',rows:[5,6],name:'ミニトマト',kind:'vine',gap:.5,by:'苗',start:'5-5',harvest:['6-26','8-28'],keep:1,stake:1,fr:.024,color:'#d8371f',many:1},
  {side:'E',rows:[5,6],name:'小松菜',kind:'leafy',gap:.16,by:'種',start:'10-2',harvest:['11-20','2-26'],up:1},
  {side:'E',rows:[7,8,9],name:'とうもろこし',kind:'corn',gap:.3,by:'種',start:'4-29',harvest:['7-22','7-31']},
  {side:'E',rows:[7],name:'キャベツ',kind:'head',gap:.45,by:'苗',start:'9-4',harvest:['11-20','12-25']},
  {side:'E',rows:[8,9],name:'ブロッコリー',kind:'brocc',gap:.45,by:'苗',start:'9-4',harvest:['11-13','2-12']},
];
// 実のなる木。set: 実がつき始める日。時期は目安
export const TREES=[
  {name:'キウイ',set:'6-10',harvest:['11-1','11-10'],color:'#8a6a3c',green:'#8c9450'},
  {name:'ブルーベリー',set:'5-1',harvest:['6-20','8-31'],color:'#2f3f78'},
  {name:'栗',set:'7-10',harvest:['9-11','10-10'],color:'#a98a3a',green:'#a3b84e'},
  {name:'柿',set:'6-10',harvest:['10-11','11-20'],color:'#e0701f'},
  {name:'みかん',set:'6-1',harvest:['11-11','12-31'],color:'#eb9a1e'},
];
