import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../src/domino.js';
const player=(id,hand=[])=>({id,tok:'session-'+id,name:id.toUpperCase(),av:'🐼',hand,wins:0,pts:0});
const game=(hands,chain=[{id:8,a:1,b:1,by:'a'}],turn=0,stock=[])=>{
  const players=hands.map(([id,tiles])=>player(id,tiles));
  return {code:'TEST',phase:'play',host:players[0].id,players,g:{chain,ends:{left:chain[0].a,right:chain.at(-1).b},stock,order:players.map(p=>p.id),turn,passes:0,drawn:null},winner:null,score:0,seq:0,evId:0,ev:[]};
};

test('double-six set contains 28 unique dominoes',()=>{
  const set=D.makeSet();assert.equal(set.length,28);assert.equal(new Set(set.map(x=>x.id)).size,28);
  assert.equal(set[0].id,0);assert.deepEqual(set.at(-1),{id:48,a:6,b:6});
});

test('start deals seven tiles and opens with highest available double',()=>{
  const s=D.create('ABCD');s.players=[player('a'),player('b'),player('c')];
  assert.equal(D.start(s),null);assert.equal(s.phase,'play');assert.equal(s.g.chain.length,1);
  assert.equal(s.players.reduce((n,p)=>n+p.hand.length,0)+s.g.chain.length+s.g.stock.length,28);
  assert.equal(s.players.every(p=>p.hand.length===6||p.hand.length===7),true);
  assert.equal(s.g.order.length,3);
});

test('right-side move orients a tile to match the existing end',()=>{
  const s=game([['a',[{id:3,a:0,b:3},{id:25,a:3,b:4}]],['b',[]]],[{id:24,a:3,b:3,by:'b'}]);
  assert.equal(D.play(s,'a',3,'right'),null);
  assert.deepEqual(s.g.chain.at(-1).a,3);assert.equal(s.g.chain.at(-1).b,0);assert.equal(s.g.ends.right,0);
  assert.equal(s.g.turn,1);
});

test('left-side move updates left endpoint',()=>{
  const s=game([['a',[{id:10,a:1,b:3}]],['b',[]]], [{id:8,a:1,b:1,by:'b'}]);
  assert.equal(D.play(s,'a',10,'left'),null);assert.equal(s.g.ends.left,3);
  assert.deepEqual(s.g.chain[0].a,3);assert.equal(s.g.chain[0].b,1);
});

test('invalid move and wrong player are rejected',()=>{
  const s=game([['a',[{id:3,a:0,b:3}]],['b',[]]]);
  assert.match(D.play(s,'b',3,'right'),/navbatingiz/);
  assert.match(D.play(s,'a',3,'left'),/qo‘yib bo‘lmaydi/);
  assert.equal(s.players[0].hand.length,1);
});

test('player may draw only when no legal move exists',()=>{
  const s=game([['a',[{id:21,a:3,b:0}]],['b',[]]], [{id:8,a:1,b:1,by:'b'}],0,[{id:2,a:0,b:2}]);
  assert.equal(D.legal(s,'a').length,0);assert.equal(D.draw(s,'a'),null);assert.equal(s.players[0].hand.length,2);assert.equal(s.g.stock.length,0);
});

test('blocked round finishes after every player passes',()=>{
  const s=game([['a',[{id:21,a:3,b:0}]],['b',[{id:35,a:5,b:0}]]],[{id:8,a:1,b:1,by:'x'}],0,[]);
  s.g.order=['a','b'];s.g.turn=0;s.g.ends={left:1,right:1};
  assert.equal(D.pass(s,'a'),null);assert.equal(s.phase,'play');assert.equal(D.pass(s,'b'),null);assert.equal(s.phase,'over');
  assert.ok(s.winner==='a'||s.winner==='b');
});

test('view does not expose another player hand',()=>{
  const s=game([['a',[{id:3,a:0,b:3}]],['b',[{id:10,a:1,b:3}]]]);
  const v=D.view(s,'a',new Set(['a']));assert.equal(v.hand.length,1);assert.equal(v.players[1].hand,undefined);assert.equal(v.players[1].pips,null);
});

test('winner score and opponent pips are shown only after round ends',()=>{
  const s=game([['a',[{id:3,a:0,b:3}]],['b',[{id:10,a:1,b:3}]]],[{id:24,a:3,b:3,by:'b'}]);
  assert.equal(D.play(s,'a',3,'right'),null);assert.equal(s.phase,'over');
  const v=D.view(s,'a',new Set(['a']));assert.equal(v.players[1].pips,4);assert.equal(v.winner,'a');assert.equal(v.score,4);
});


test('fuzz: 250 tasodifiy domino davrasi tugaydi va 28 dona to‘liq saqlanadi',()=>{
  for(let round=0;round<250;round++){
    const s=D.create('FUZZ');
    const count=2+Math.floor(Math.random()*3);
    s.players=Array.from({length:count},(_,i)=>player('p'+i));
    assert.equal(D.start(s),null);
    let steps=0;
    while(s.phase==='play'&&steps++<5000){
      const pid=D.currentId(s),moves=D.legal(s,pid);
      if(moves.length){
        const move=moves[Math.floor(Math.random()*moves.length)];
        const side=move.sides[Math.floor(Math.random()*move.sides.length)];
        assert.equal(D.play(s,pid,move.id,side),null);
      }else if(s.g.stock.length){assert.equal(D.draw(s,pid),null);}
      else assert.equal(D.pass(s,pid),null);
      const total=s.players.reduce((n,p)=>n+p.hand.length,0)+s.g.stock.length+s.g.chain.length;
      assert.equal(total,28,`round ${round}, step ${steps}`);
    }
    assert.equal(s.phase,'over',`round ${round} did not finish`);
  }
});
